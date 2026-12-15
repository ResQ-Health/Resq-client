import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

function createMockRes() {
  const res: any = {
    statusCode: 200,
    body: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('Backend authController handoff handlers', () => {
  let authController: any;
  let AuthHandoffToken: any;
  let User: any;
  let Provider: any;
  let redisClient: any;
  let jwt: any;

  let handoffDocs: Array<Record<string, any>>;
  let redisStore: Record<string, string>;
  let usersById: Record<string, Record<string, any>>;
  let providersByUserId: Record<string, Record<string, any>>;

  beforeEach(() => {
    vi.resetModules();
    process.env.JWT_SECRET = 'test-jwt-secret-key';

    handoffDocs = [];
    redisStore = {};
    usersById = {
      'user-patient-1': {
        id: 'user-patient-1',
        full_name: 'Jane Patient',
        email: 'jane@resqhealth.africa',
        phone_number: '+2348012345678',
        user_type: 'Patient',
        is_admin: false,
        email_verified: true,
        phone_verified: true,
        created_at: new Date('2026-01-01T00:00:00.000Z'),
        profile_picture: { url: '/icons/patient-avatar.png' },
        personal_details: {
          first_name: 'Jane',
          last_name: 'Patient',
          date_of_birth: '1995-05-10',
          gender: 'Female',
        },
        contact_details: {
          email_address: 'jane@resqhealth.africa',
          phone_number: '+2348012345678',
        },
        location_details: {
          address: '10 Admiralty Way',
          city: 'Lekki',
          state: 'Lagos',
        },
        metadata: {
          emergency_contact: {
            first_name: 'John',
            last_name: 'Doe',
            phone_number: '+2348099999999',
            relationship_to_you: 'Spouse',
          },
          next_of_kin: {
            first_name: 'John',
            last_name: 'Doe',
            phone_number: '+2348099999999',
            relationship_to_you: 'Spouse',
          },
        },
      },
      'user-provider-1': {
        id: 'user-provider-1',
        full_name: 'Apex Diagnostics',
        email: 'clinic@apexdiag.ng',
        phone_number: '+2348022223333',
        user_type: 'DiagnosticProvider',
        is_admin: false,
        email_verified: true,
        phone_verified: true,
        created_at: new Date('2026-01-01T00:00:00.000Z'),
        profile_picture: { url: '' },
      },
    };
    providersByUserId = {
      'user-provider-1': {
        id: 'prov-1',
        user_id: 'user-provider-1',
        provider_name: 'Apex Diagnostics',
        work_email: 'clinic@apexdiag.ng',
        work_phone: '+2348022223333',
        services: ['MRI', 'Lab'],
        profile_complete: true,
      },
    };

    const handoffModelPath = require.resolve('../../../server/src/models/AuthHandoffToken');
    const userModelPath = require.resolve('../../../server/src/models/User');
    const providerModelPath = require.resolve('../../../server/src/models/Provider');
    const redisConfigPath = require.resolve('../../../server/src/config/redis');
    const controllerPath = require.resolve('../../../server/src/controllers/authController');

    require.cache[handoffModelPath] = {
      id: handoffModelPath,
      filename: handoffModelPath,
      loaded: true,
      exports: {
        create: vi.fn(async (doc: Record<string, any>) => {
          const saved = { ...doc, _id: `doc-${handoffDocs.length + 1}` };
          handoffDocs.push(saved);
          return saved;
        }),
        findOneAndUpdate: vi.fn(async (filter: any, update: any) => {
          const now = filter?.expires_at?.$gt instanceof Date ? filter.expires_at.$gt : new Date();
          const idx = handoffDocs.findIndex(
            (d) =>
              d.code === filter.code &&
              d.used === filter.used &&
              d.expires_at instanceof Date &&
              d.expires_at > now
          );
          if (idx === -1) return null;
          const original = { ...handoffDocs[idx] };
          handoffDocs[idx] = {
            ...handoffDocs[idx],
            ...(update.$set || {}),
          };
          return original;
        }),
      },
    };

    require.cache[userModelPath] = {
      id: userModelPath,
      filename: userModelPath,
      loaded: true,
      exports: {
        findOne: vi.fn((query: any) => ({
          select: () => ({
            lean: async () => {
              if (query?.id && usersById[query.id]) {
                return { ...usersById[query.id] };
              }
              return null;
            },
          }),
        })),
      },
    };

    require.cache[providerModelPath] = {
      id: providerModelPath,
      filename: providerModelPath,
      loaded: true,
      exports: {
        findOne: vi.fn(async (query: any) => {
          if (query?.user_id && providersByUserId[query.user_id]) {
            return { ...providersByUserId[query.user_id] };
          }
          return null;
        }),
      },
    };

    require.cache[redisConfigPath] = {
      id: redisConfigPath,
      filename: redisConfigPath,
      loaded: true,
      exports: {
        redisClient: {
          isReady: true,
          set: vi.fn(async (key: string, value: string) => {
            redisStore[key] = value;
            return 'OK';
          }),
          get: vi.fn(async (key: string) => redisStore[key] ?? null),
          getDel: vi.fn(async (key: string) => {
            const val = redisStore[key] ?? null;
            delete redisStore[key];
            return val;
          }),
          del: vi.fn(async (key: string) => {
            delete redisStore[key];
            return 1;
          }),
        },
        connectRedis: vi.fn(async () => null),
      },
    };

    delete require.cache[controllerPath];
    authController = require(controllerPath);
    AuthHandoffToken = require(handoffModelPath);
    User = require(userModelPath);
    Provider = require(providerModelPath);
    redisClient = require(redisConfigPath).redisClient;
    jwt = require('jsonwebtoken');
  });

  describe('createHandoffToken', () => {
    it('creates a short-lived single-use handoff code and sanitizes external redirect_to', async () => {
      const req: any = {
        user: { id: 'user-patient-1', user_type: 'Patient' },
        body: {
          target_role: 'patient',
          redirect_to: 'https://evil.resqhealth.africa.invalid/phish',
        },
      };
      const res = createMockRes();

      await authController.createHandoffToken(req, res);

      expect(res.statusCode).toBe(201);
      expect(res.body?.success).toBe(true);
      expect(typeof res.body?.data?.code).toBe('string');
      expect(res.body.data.code.length).toBeGreaterThan(10);
      expect(res.body.data.target_role).toBe('patient');
      expect(res.body.data.redirect_to).toBe('');
      expect(res.body.data.expires_in).toBe(120);
      expect(AuthHandoffToken.create).toHaveBeenCalledTimes(1);
      expect(redisClient.set).toHaveBeenCalledTimes(1);
    });

    it('preserves valid relative redirect_to paths and defaults role from provider user_type', async () => {
      const req: any = {
        user: { id: 'user-provider-1', user_type: 'DiagnosticProvider' },
        body: {
          redirect_to: '/provider/calendar',
        },
      };
      const res = createMockRes();

      await authController.createHandoffToken(req, res);

      expect(res.statusCode).toBe(201);
      expect(res.body?.data?.target_role).toBe('provider');
      expect(res.body?.data?.redirect_to).toBe('/provider/calendar');
    });

    it('sanitizes protocol-relative // redirect_to paths to empty string', async () => {
      const req: any = {
        user: { id: 'user-patient-1', user_type: 'Patient' },
        body: {
          target_role: 'patient',
          redirect_to: '//evil.example/phish',
        },
      };
      const res = createMockRes();

      await authController.createHandoffToken(req, res);

      expect(res.statusCode).toBe(201);
      expect(res.body?.success).toBe(true);
      expect(res.body?.data?.redirect_to).toBe('');
      expect(handoffDocs[0]?.redirect_to).toBe('');
      expect(JSON.parse(redisStore[`auth:handoff:${res.body.data.code}`]).redirect_to).toBe('');
    });

    it('returns 401 when req.user is missing', async () => {
      const req: any = { user: null, body: {} };
      const res = createMockRes();

      await authController.createHandoffToken(req, res);

      expect(res.statusCode).toBe(401);
      expect(res.body?.success).toBe(false);
    });
  });

  describe('exchangeHandoffToken', () => {
    it('returns 400 when code is missing', async () => {
      const req: any = { body: {} };
      const res = createMockRes();

      await authController.exchangeHandoffToken(req, res);

      expect(res.statusCode).toBe(400);
      expect(res.body?.success).toBe(false);
    });

    it('exchanges a valid handoff code once and rejects replay with 401', async () => {
      const createReq: any = {
        user: { id: 'user-patient-1', user_type: 'Patient' },
        body: { target_role: 'patient', redirect_to: '/booking-history' },
      };
      const createRes = createMockRes();
      await authController.createHandoffToken(createReq, createRes);
      const code = createRes.body.data.code;

      const exchangeReq: any = { body: { code } };
      const exchangeRes = createMockRes();
      await authController.exchangeHandoffToken(exchangeReq, exchangeRes);

      expect(exchangeRes.statusCode).toBe(200);
      expect(exchangeRes.body?.success).toBe(true);
      expect(exchangeRes.body?.data?.id).toBe('user-patient-1');
      expect(exchangeRes.body?.data?.redirect_to).toBe('/booking-history');
      expect(typeof exchangeRes.body?.data?.token).toBe('string');

      const decoded = jwt.verify(exchangeRes.body.data.token, process.env.JWT_SECRET) as any;
      expect(decoded.userId).toBe('user-patient-1');

      const replayRes = createMockRes();
      await authController.exchangeHandoffToken({ body: { code } }, replayRes);

      expect(replayRes.statusCode).toBe(401);
      expect(replayRes.body?.success).toBe(false);
    });

    it('includes provider profile and profile_complete status when exchanging a provider session', async () => {
      const createReq: any = {
        user: { id: 'user-provider-1', user_type: 'DiagnosticProvider' },
        body: { target_role: 'provider' },
      };
      const createRes = createMockRes();
      await authController.createHandoffToken(createReq, createRes);

      const exchangeRes = createMockRes();
      await authController.exchangeHandoffToken(
        { body: { code: createRes.body.data.code } },
        exchangeRes
      );

      expect(exchangeRes.statusCode).toBe(200);
      expect(exchangeRes.body?.data?.user_type).toBe('DiagnosticProvider');
      expect(exchangeRes.body?.data?.is_onboarding_complete).toBe(true);
      expect(exchangeRes.body?.data?.provider?.provider_name).toBe('Apex Diagnostics');
      expect(Provider.findOne).toHaveBeenCalledWith({ user_id: 'user-provider-1' });
      expect(User.findOne).toHaveBeenCalled();
    });

    it('rejects expired handoff tokens with 401', async () => {
      handoffDocs.push({
        code: 'expired-code-123',
        user_id: 'user-patient-1',
        target_role: 'patient',
        redirect_to: '',
        used: false,
        expires_at: new Date(Date.now() - 10_000),
      });

      const res = createMockRes();
      await authController.exchangeHandoffToken({ body: { code: 'expired-code-123' } }, res);

      expect(res.statusCode).toBe(401);
      expect(res.body?.success).toBe(false);
    });

    it('rejects an expired Redis-only payload with 401 when no active MongoDB token exists', async () => {
      const expiredCode = 'redis-expired-code-123';
      redisStore[`auth:handoff:${expiredCode}`] = JSON.stringify({
        code: expiredCode,
        user_id: 'user-patient-1',
        target_role: 'patient',
        redirect_to: '/booking-history',
        expires_at: new Date(Date.now() - 10_000).toISOString(),
      });
      handoffDocs.push({
        code: expiredCode,
        user_id: 'user-patient-1',
        target_role: 'patient',
        redirect_to: '/booking-history',
        used: false,
        expires_at: new Date(Date.now() - 10_000),
      });

      const res = createMockRes();
      await authController.exchangeHandoffToken({ body: { code: expiredCode } }, res);

      expect(res.statusCode).toBe(401);
      expect(res.body?.success).toBe(false);
    });

    it('returns 404 when the handoff token user no longer exists', async () => {
      const createReq: any = {
        user: { id: 'ghost-user-404', user_type: 'Patient' },
        body: { target_role: 'patient', redirect_to: '/booking-history' },
      };
      const createRes = createMockRes();
      await authController.createHandoffToken(createReq, createRes);

      const exchangeRes = createMockRes();
      await authController.exchangeHandoffToken(
        { body: { code: createRes.body.data.code } },
        exchangeRes
      );

      expect(exchangeRes.statusCode).toBe(404);
      expect(exchangeRes.body?.success).toBe(false);
      expect(exchangeRes.body?.message).toBe('User not found.');
    });
  });
});
