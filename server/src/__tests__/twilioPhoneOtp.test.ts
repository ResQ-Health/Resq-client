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

describe('Portal phone OTP with Twilio Verify v2', () => {
  let handoffAuthController: any;
  let ClientAuthOtp: any;
  let User: any;
  let twilioLib: any;
  let verificationsCreateMock: any;
  let verificationChecksCreateMock: any;

  let otpDocs: Array<Record<string, any>>;
  let users: Array<Record<string, any>>;

  beforeEach(() => {
    vi.resetModules();
    process.env.JWT_SECRET = 'test-jwt-secret-key';
    process.env.TWILIO_ACCOUNT_SID = 'AC00000000000000000000000000000000';
    process.env.TWILIO_AUTH_TOKEN = 'test-twilio-auth-token';
    process.env.TWILIO_VERIFY_SERVICE_SID = 'VA00000000000000000000000000000000';

    otpDocs = [];
    users = [
      {
        id: 'patient-phone-1',
        full_name: 'Ada Patient',
        email: 'ada@resqhealth.africa',
        phone_number: '+2349073597660',
        user_type: 'Patient',
        email_verified: true,
        phone_verified: false,
        save: vi.fn(async function () {
          return this;
        }),
      },
    ];

    verificationsCreateMock = vi.fn(async () => ({ status: 'pending' }));
    verificationChecksCreateMock = vi.fn(async () => ({ status: 'approved' }));

    twilioLib = require('twilio');
    const twilioPath = require.resolve('twilio');
    require.cache[twilioPath].exports = vi.fn(() => ({
      verify: {
        v2: {
          services: vi.fn(() => ({
            verifications: { create: verificationsCreateMock },
            verificationChecks: { create: verificationChecksCreateMock },
          })),
        },
      },
    }));

    ClientAuthOtp = require('../models/ClientAuthOtp');
    User = require('../models/User');

    ClientAuthOtp.findOne = vi.fn(async (query: any) => {
      return (
        otpDocs.find(
          (doc) =>
            doc.destination === query.destination &&
            doc.purpose === query.purpose &&
            doc.role === query.role
        ) || null
      );
    });
    ClientAuthOtp.findOneAndUpdate = vi.fn(async (query: any, update: any) => {
      let doc = otpDocs.find(
        (d) =>
          d.destination === query.destination &&
          d.purpose === query.purpose &&
          d.role === query.role
      );
      if (!doc) {
        doc = {
          _id: `otp-${otpDocs.length + 1}`,
          destination: query.destination,
          purpose: query.purpose,
          role: query.role,
          attempts: 0,
          resends: 0,
          lockCount: 0,
          save: vi.fn(async () => doc),
        };
        otpDocs.push(doc);
      }
      Object.assign(doc, update.$set);
      return doc;
    });
    ClientAuthOtp.deleteOne = vi.fn(async (query: any) => {
      otpDocs = otpDocs.filter((d) => d._id !== query._id);
    });

    User.findOne = vi.fn((query: any) => {
      const match = query?.$or
        ? users.find((u) =>
            query.$or.some((clause: any) =>
              Object.entries(clause).every(([k, v]) =>
                k === 'contact_details.phone_number' ? false : u[k] === v
              )
            )
          ) || null
        : null;
      return {
        select: vi.fn(async () => match),
        then: (resolve: any, reject: any) => Promise.resolve(match).then(resolve, reject),
      };
    });

    const Provider = require('../models/Provider');
    Provider.findOne = vi.fn(() => ({
      lean: vi.fn(async () => null),
      then: (resolve: any, reject: any) => Promise.resolve(null).then(resolve, reject),
    }));

    handoffAuthController = require('../controllers/handoffAuthController');
  });

  it('dispatches phone OTP via Twilio Verify SMS and records twilio_verify marker', async () => {
    const req: any = {
      body: {
        channel: 'phone',
        destination: '+2349073597660',
        purpose: 'auth',
        role: 'Patient',
      },
    };
    const res = createMockRes();

    await handoffAuthController.sendPortalOtp(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.destination).toBe('+2349073597660');
    expect(verificationsCreateMock).toHaveBeenCalledWith({
      to: '+2349073597660',
      channel: 'sms',
    });
    expect(otpDocs[0]?.codeHash).toBe('twilio_verify');
  });

  it('verifies phone OTP against Twilio Verify and logs in existing user', async () => {
    await handoffAuthController.sendPortalOtp(
      { body: { channel: 'phone', destination: '+2349073597660', purpose: 'auth', role: 'Patient' } },
      createMockRes()
    );

    const res = createMockRes();
    await handoffAuthController.verifyPortalOtp(
      {
        body: {
          channel: 'phone',
          destination: '+2349073597660',
          code: '123456',
          purpose: 'auth',
          role: 'Patient',
        },
      },
      res
    );

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.needsSetup).toBe(false);
    expect(res.body.token).toBeTruthy();
    expect(users[0].phone_verified).toBe(true);
    expect(verificationChecksCreateMock).toHaveBeenCalledWith({
      to: '+2349073597660',
      code: '123456',
    });
  });

  it('tracks wrong attempts when Twilio Verify returns pending status', async () => {
    await handoffAuthController.sendPortalOtp(
      { body: { channel: 'phone', destination: '+2349073597660', purpose: 'auth', role: 'Patient' } },
      createMockRes()
    );

    verificationChecksCreateMock.mockResolvedValueOnce({ status: 'pending' });
    const res = createMockRes();
    await handoffAuthController.verifyPortalOtp(
      {
        body: {
          channel: 'phone',
          destination: '+2349073597660',
          code: '000000',
          purpose: 'auth',
          role: 'Patient',
        },
      },
      res
    );

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toBe('wrong');
    expect(res.body.left).toBe(4);
  });

  it('returns 503 cleanly when Twilio credentials are not configured', async () => {
    delete process.env.TWILIO_AUTH_TOKEN;

    const res = createMockRes();
    await handoffAuthController.sendPortalOtp(
      { body: { channel: 'phone', destination: '+2349073597660', purpose: 'auth', role: 'Patient' } },
      res
    );

    expect(res.statusCode).toBe(503);
    expect(res.body.success).toBe(false);
    expect(verificationsCreateMock).not.toHaveBeenCalled();
  });
});
