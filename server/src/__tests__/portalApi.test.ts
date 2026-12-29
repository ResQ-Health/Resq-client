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

describe('Portal v1 API controller & mapper', () => {
  let portalMapper: any;
  let portalController: any;
  let Provider: any;
  let Service: any;
  let Appointment: any;
  let Review: any;
  let User: any;
  let PatientSupportCase: any;

  beforeEach(() => {
    vi.resetModules();
    portalMapper = require('../utils/portalMapper');
    Provider = require('../models/Provider');
    Service = require('../models/Service');
    Appointment = require('../models/Appointment');
    Review = require('../models/Review');
    User = require('../models/User');
    PatientSupportCase = require('../models/PatientSupportCase');

    Provider.find = vi.fn(() => ({
      sort: vi.fn(() => ({
        lean: vi.fn(async () => [
          {
            id: 'prov-1',
            user_id: 'u-prov-1',
            provider_name: 'Clinix Healthcare',
            work_email: 'hello@clinix.test',
            work_phone: '+2348000000001',
            address: { street: '12 Adeola Odeku', city: 'Victoria Island', state: 'Lagos', country: 'Nigeria' },
            working_hours: [{ day: 'Monday', isAvailable: true, startTime: '08:00 AM', endTime: '05:00 PM' }],
            auto_confirm_appointments: true,
            ratings: { average: 4.8, count: 1 },
            profile_complete: true,
          },
        ]),
      })),
      select: vi.fn(() => ({
        lean: vi.fn(async () => [
          { address: { city: 'Victoria Island', state: 'Lagos' } },
        ]),
      })),
    }));

    Service.find = vi.fn(() => ({
      select: vi.fn(() => ({
        lean: vi.fn(async () => [
          {
            id: 'svc-xray-chest',
            provider_id: 'prov-1',
            category: 'scans',
            service_type: 'radiology',
            modality: 'X-Ray',
            name: 'Chest X-Ray',
            body_part: 'Chest',
            price: 12000,
            duration: 15,
            is_available: true,
          },
        ]),
      })),
    }));

    Review.find = vi.fn(() => ({
      sort: vi.fn(() => ({
        lean: vi.fn(async () => []),
      })),
    }));

    Appointment.find = vi.fn((q: any) => {
      const chain: any = {
        select: vi.fn(() => ({ lean: vi.fn(async () => []) })),
        sort: vi.fn(() => ({
          lean: vi.fn(async () => []),
          limit: vi.fn(() => ({ lean: vi.fn(async () => []) })),
        })),
      };
      void q;
      return chain;
    });

    User.findOne = vi.fn(() => ({
      select: vi.fn(() => ({
        lean: vi.fn(async () => ({
          id: 'S0E_Qgk2Fp',
          full_name: 'Ibrahim Osaherume',
          email: 'osaherumeibrahim98@gmail.com',
          phone_number: '',
          email_verified: true,
          metadata: { account_changes: [{ at: '2026-12-29T00:00:00.000Z', what: 'email' }] },
        })),
      })),
      lean: vi.fn(async () => ({
        id: 'S0E_Qgk2Fp',
        full_name: 'Ibrahim Osaherume',
        email: 'osaherumeibrahim98@gmail.com',
        phone_number: '',
        email_verified: true,
      })),
    }));

    PatientSupportCase.find = vi.fn(() => ({
      sort: vi.fn(() => ({
        lean: vi.fn(async () => []),
        limit: vi.fn(() => ({ lean: vi.fn(async () => []) })),
      })),
    }));

    portalController = require('../controllers/portalController');
  });

  it('returns canonical policy and catalog payloads', async () => {
    const resPolicy = createMockRes();
    portalController.getPolicy({}, resPolicy);
    expect(resPolicy.statusCode).toBe(200);
    expect(resPolicy.body.policy.transactionFee.percent).toBe(1.5);

    const resCatalog = createMockRes();
    await portalController.getCatalog({}, resCatalog);
    expect(resCatalog.statusCode).toBe(200);
    expect(resCatalog.body.catalog.scanTypes).toContain('X-Ray');
    expect(resCatalog.body.catalog.areas).toContain('Victoria Island');
  });

  it('filters centres cleanly for scanType=X-Ray&bodyParts=Chest without leaking bank details', async () => {
    const req: any = { query: { scanType: 'X-Ray', bodyParts: 'Chest', sort: 'recommended', limit: '30' } };
    const res = createMockRes();
    await portalController.listCentres(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.centres[0].providerId).toBe('prov-1');
    expect(res.body.centres[0].services[0].scanType).toBe('X-Ray');
    expect(res.body.centres[0].services[0].bodyPart).toBe('Chest');
    expect(res.body.centres[0].bank_details).toBeUndefined();
  });

  it('returns bookings, payments, notices, support, sessions, and changes for email-only user', async () => {
    const req: any = { user: { id: 'S0E_Qgk2Fp' }, headers: { 'x-device': 'Chrome on a Mac' } };

    const bookingsRes = createMockRes();
    await portalController.listBookings(req, bookingsRes);
    expect(bookingsRes.body).toEqual({ success: true, bookings: [] });

    const paymentsRes = createMockRes();
    await portalController.listPayments(req, paymentsRes);
    expect(paymentsRes.body).toEqual({ success: true, items: [] });

    const noticesRes = createMockRes();
    await portalController.listNotices(req, noticesRes);
    expect(noticesRes.body).toEqual({ success: true, notices: [], unread: 0 });

    const supportRes = createMockRes();
    await portalController.listSupportCases(req, supportRes);
    expect(supportRes.body).toEqual({ success: true, cases: [] });

    const sessionsRes = createMockRes();
    await portalController.getSessions(req, sessionsRes);
    expect(sessionsRes.body.sessions[0].current).toBe(true);
    expect(sessionsRes.body.sessions[0].device).toBe('Chrome on a Mac');

    const changesRes = createMockRes();
    await portalController.getAccountChanges(req, changesRes);
    expect(changesRes.body.changes).toHaveLength(1);
  });

  it('maps email-only user cleanly in buildPortalAccount', () => {
    const acct = portalMapper.buildPortalAccount({
      id: 'S0E_Qgk2Fp',
      full_name: 'Ibrahim Osaherume',
      email: 'osaherumeibrahim98@gmail.com',
      phone_number: '',
      email_verified: true,
    });
    expect(acct.firstName).toBe('Ibrahim');
    expect(acct.lastName).toBe('Osaherume');
    expect(acct.phone).toBe('');
    expect(acct.email).toBe('osaherumeibrahim98@gmail.com');
    expect(acct.hasPassword).toBe(false);
  });
});
