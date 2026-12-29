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

describe('auth protect middleware phone verification rules', () => {
  let protect: any;
  let jwt: any;
  let User: any;
  let redisConfig: any;

  beforeEach(() => {
    vi.resetModules();
    process.env.JWT_SECRET = 'test-jwt-secret-key';

    jwt = require('jsonwebtoken');
    User = require('../models/User');
    redisConfig = require('../config/redis');
    redisConfig.redisClient = { isReady: false };

    User.findOne = vi.fn(() => ({
      select: vi.fn(() => ({
        lean: vi.fn(async () => ({
          id: 'S0E_Qgk2Fp',
          full_name: 'Ibrahim Osaherume',
          email: 'osaherumeibrahim98@gmail.com',
          phone_number: '',
          user_type: 'Patient',
          email_verified: true,
          phone_verified: false,
        })),
      })),
    }));

    ({ protect } = require('../middleware/auth'));
  });

  it('allows GET /api/v1/auth/me for email-verified users without a verified phone', async () => {
    const token = jwt.sign({ userId: 'S0E_Qgk2Fp' }, process.env.JWT_SECRET);
    const req: any = {
      headers: { authorization: `Bearer ${token}` },
      baseUrl: '/api/v1/auth',
      path: '/me',
    };
    const res = createMockRes();
    const next = vi.fn();

    await protect(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.statusCode).toBe(200);
    expect(req.user?.id).toBe('S0E_Qgk2Fp');
  });

  it('allows GET /api/v1/notices, /support, and /payments for email-verified users without a verified phone', async () => {
    const token = jwt.sign({ userId: 'S0E_Qgk2Fp' }, process.env.JWT_SECRET);
    for (const [baseUrl, path] of [
      ['/api/v1', '/notices'],
      ['/api/v1', '/support'],
      ['/api/v1/payments', '/'],
    ]) {
      const req: any = {
        headers: { authorization: `Bearer ${token}` },
        baseUrl,
        path,
      };
      const res = createMockRes();
      const next = vi.fn();
      await protect(req, res, next);
      expect(next).toHaveBeenCalledTimes(1);
      expect(res.statusCode).toBe(200);
    }
  });

  it('still blocks non-exempt routes when phone_verified is false', async () => {
    const token = jwt.sign({ userId: 'S0E_Qgk2Fp' }, process.env.JWT_SECRET);
    const req: any = {
      headers: { authorization: `Bearer ${token}` },
      baseUrl: '/api/v1/appointments',
      path: '/',
    };
    const res = createMockRes();
    const next = vi.fn();

    await protect(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(403);
    expect(res.body?.code).toBe('PHONE_VERIFICATION_REQUIRED');
  });
});
