const crypto = require('crypto');
const { nanoid } = require('nanoid');
const User = require('../models/User');
const Provider = require('../models/Provider');
const Service = require('../models/Service');
const Appointment = require('../models/Appointment');
const Review = require('../models/Review');
const ClientAuthOtp = require('../models/ClientAuthOtp');
const PatientSupportCase = require('../models/PatientSupportCase');
const PatientConsult = require('../models/PatientConsult');
const { redisClient } = require('../config/redis');
const { sendOTPEmail } = require('../config/email');
const {
    sendTwilioPhoneOtp,
    checkTwilioPhoneOtp,
    isTwilioVerifyConfigured,
} = require('../config/twilio');
const { normalizePhoneNumber, phoneNumberInUse } = require('../utils/phoneNumber');
const {
    POLICY,
    PARTS,
    SAFETY_QUESTIONS,
    SYNONYMS,
    SCAN_PHOTOS,
    lagosYmd,
    addDays,
    resolveCoords,
    slotsFromHours,
    matchVisit,
    mapProviderToCentre,
    understandSearchQuery,
    buildPortalAccount,
    mapAppointmentToBooking,
    findPlacesQuery,
} = require('../utils/portalMapper');

const sha256 = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');

async function clearUserCache(userId) {
    try {
        if (redisClient && redisClient.isReady) {
            await redisClient.del(`user:${userId}`);
        }
    } catch {
        // Ignore cache failures
    }
}

async function appendAccountChange(user, what, detail) {
    user.metadata = user.metadata || {};
    const existing = Array.isArray(user.metadata.account_changes) ? user.metadata.account_changes : [];
    const next = [{ at: new Date().toISOString(), what, ...(detail ? { detail } : {}) }, ...existing].slice(0, 25);
    user.metadata.account_changes = next;
    user.markModified('metadata');
}

async function loadAllCentresMapped({ currentUserId = null, fromCoords = null, onlyIds = [] } = {}) {
    const providerFilter = { profile_complete: true };
    if (onlyIds.length) {
        providerFilter.id = { $in: onlyIds };
    }

    const providers = await Provider.find(
        providerFilter,
        'id user_id provider_name work_email work_phone services address working_hours profile_complete about banner_image_url logo_image_url gallery_image_urls social_links accreditations policy auto_confirm_appointments request_to_book ratings created_at updated_at'
    )
        .sort({ provider_name: 1 })
        .lean();

    if (!providers.length) return [];

    const providerIds = providers.map((p) => p.id);
    const providerUserIds = providers.map((p) => p.user_id).filter(Boolean);

    const [allServices, allReviews, activeBookings] = await Promise.all([
        Service.find({
            $or: [
                { provider_id: { $in: providerIds } },
                { provider_id: { $in: providerUserIds } },
            ],
        }).select('-__v').lean(),
        Review.find({ provider_id: { $in: providerIds } }).sort({ created_at: -1 }).lean(),
        Appointment.find({
            provider_id: { $in: providerIds },
            appointment_date: { $gte: new Date(`${lagosYmd()}T00:00:00+01:00`) },
            status: { $nin: ['cancelled', 'rejected'] },
            is_deleted: { $ne: true },
        }).select('provider_id appointment_date start_time status').lean(),
    ]);

    const reviewerIds = [...new Set(allReviews.map((r) => r.patient_id).filter(Boolean))];
    const reviewers = reviewerIds.length
        ? await User.find({ id: { $in: reviewerIds } }).select('id full_name').lean()
        : [];
    const reviewerMap = new Map(reviewers.map((u) => [u.id, u.full_name]));

    return providers.map((p) => {
        const svcList = allServices.filter((s) => s.provider_id === p.id || s.provider_id === p.user_id);
        const revList = allReviews
            .filter((r) => r.provider_id === p.id)
            .map((r) => ({ ...r, patient_name: reviewerMap.get(r.patient_id) || 'ResQ Patient' }));
        const booked = activeBookings.filter((b) => b.provider_id === p.id);
        return mapProviderToCentre(p, svcList, revList, {
            currentUserId,
            fromCoords,
            bookedAppointments: booked,
        });
    });
}

// GET /api/v1/policy
const getPolicy = (req, res) => {
    res.json({ success: true, policy: POLICY });
};

// GET /api/v1/catalog
const getCatalog = async (req, res) => {
    try {
        const [providers, services] = await Promise.all([
            Provider.find({ profile_complete: true }).select('address').lean(),
            Service.find({ is_available: true }).select('category service_type modality name body_part').lean(),
        ]);

        const areaSet = new Set();
        for (const p of providers) {
            const area = p.address?.city || p.address?.state;
            if (area && String(area).trim()) areaSet.add(String(area).trim());
        }

        const scanTypes = Object.keys(PARTS);
        const partsByType = { ...PARTS };
        // Merge any custom DB body parts smoothly without dropping standard choices
        if (services.length) {
            for (const svc of services) {
                if (svc.body_part && String(svc.body_part).trim()) {
                    const part = String(svc.body_part).trim();
                    if (!Object.values(partsByType).some((list) => list.includes(part))) {
                        partsByType['Lab test'] = [...new Set([...partsByType['Lab test'], part])];
                    }
                }
            }
        }

        res.json({
            success: true,
            catalog: {
                scanTypes,
                bodyParts: [...new Set(Object.values(partsByType).flat())],
                partsByType,
                synonyms: SYNONYMS,
                contrastTypes: ['CT Scan', 'MRI Scan'],
                areas: [...areaSet],
                safety: SAFETY_QUESTIONS,
                photos: SCAN_PHOTOS,
            },
        });
    } catch (error) {
        console.error('[Portal Catalog] Error:', error);
        res.status(500).json({ success: false, message: 'Unable to load catalog.' });
    }
};

// GET /api/v1/places
const searchPlaces = async (req, res) => {
    try {
        const q = String(req.query.q || '').trim();
        const lat = Number(req.query.lat);
        const lng = Number(req.query.lng);
        const nearCoords = Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : null;
        const providers = await Provider.find({ profile_complete: true }).select('address').lean();
        const extraAreas = providers.flatMap((p) => [p.address?.city, p.address?.state]).filter(Boolean);
        const places = findPlacesQuery(q, nearCoords, extraAreas);
        res.json({ success: true, places });
    } catch (error) {
        console.error('[Portal Places] Error:', error);
        res.status(500).json({ success: false, message: 'Unable to search places.' });
    }
};

// GET /api/v1/places/reverse
const reversePlace = (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return res.json({ success: true, place: null });
    }
    const candidates = findPlacesQuery('nigeria', [lat, lng]).concat(findPlacesQuery('lagos', [lat, lng]));
    const nearest = candidates[0] || { id: 'pl-lagos-ng', name: 'Lagos', detail: 'Nigeria', lat, lng };
    return res.json({ success: true, place: nearest });
};

// GET /api/v1/centres
const listCentres = async (req, res) => {
    try {
        const ids = String(req.query.ids || '').split(',').map((s) => s.trim()).filter(Boolean);
        const lat = Number(req.query.lat);
        const lng = Number(req.query.lng);
        const nearArea = String(req.query.nearArea || '').trim();
        const fromCoords = Number.isFinite(lat) && Number.isFinite(lng)
            ? [lat, lng]
            : (nearArea ? resolveCoords(nearArea) : null);

        const allCentres = await loadAllCentresMapped({
            currentUserId: req.user?.id || null,
            fromCoords,
            onlyIds: ids,
        });

        const said = understandSearchQuery(req.query.q || '', allCentres);
        const scanType = String(req.query.scanType || said.scanType || '').trim();
        const bodyParts = String(req.query.bodyParts || '').split(',').map((s) => s.trim()).filter(Boolean);
        if (!bodyParts.length && said.bodyPart) bodyParts.push(said.bodyPart);
        const area = String(req.query.area || '').trim().toLowerCase();
        const contrast = req.query.contrast || said.contrast || null;
        const text = said.rest || '';
        const instantOnly = req.query.instant === '1';
        const minRating = Number(req.query.minRating || 0) || 0;
        const minPrice = Number(req.query.minPrice || 0) || 0;
        const maxPrice = Number(req.query.maxPrice || 0) || Infinity;
        const open = String(req.query.open || '').trim();
        const today = lagosYmd();

        const areas = [...new Set(allCentres.map((c) => c.address.area).filter(Boolean))];

        const matched = allCentres
            .filter((c) => !scanType || c.services.some((s) => s.scanType === scanType))
            .filter((c) => !text || c.name.toLowerCase().includes(text) || c.address.area.toLowerCase().includes(text) || c.services.some((s) => s.name.toLowerCase().includes(text)))
            .filter((c) => !area || [c.address.area, c.address.city, c.address.state].some((x) => x.toLowerCase().includes(area) || area.includes(x.toLowerCase())))
            .filter((c) => !instantOnly || c.instantBooking)
            .filter((c) => !minRating || (c.rating?.average || 0) >= minRating)
            .map((c) => {
                if (scanType && bodyParts.length) {
                    const m = matchVisit(c.services, { scanType, bodyParts, contrast });
                    if (!m) return null;
                    const used = [...new Map(m.lines.map((l) => [l.service.serviceId, l.service])).values()];
                    return { ...c, services: used, _total: m.total };
                }
                const filteredServices = scanType ? c.services.filter((s) => s.scanType === scanType) : c.services;
                const prices = filteredServices.map((s) => s.price).filter((p) => Number.isFinite(p));
                return { ...c, services: filteredServices, _total: prices.length ? Math.min(...prices) : 0 };
            })
            .filter(Boolean)
            .filter((c) => c._total >= minPrice && c._total <= maxPrice)
            .filter((c) => {
                if (!open) return true;
                if (!c.nextSlot) return false;
                if (open === 'today') return c.nextSlot.date === today;
                if (open === 'tomorrow') return c.nextSlot.date <= addDays(today, 1);
                return c.nextSlot.date <= addDays(today, 6);
            });

        const sortKey = String(req.query.sort || 'recommended');
        const sorted = [...matched].sort((a, b) => {
            if (sortKey === 'price') return a._total - b._total;
            if (sortKey === 'rating') return (b.rating?.average || 0) - (a.rating?.average || 0);
            if (sortKey === 'nearest') return (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999);
            if (sortKey === 'soonest') {
                const sa = a.nextSlot ? `${a.nextSlot.date} ${a.nextSlot.time}` : '9999';
                const sb = b.nextSlot ? `${b.nextSlot.date} ${b.nextSlot.time}` : '9999';
                return sa.localeCompare(sb);
            }
            return (b.rating?.average || 0) - (a.rating?.average || 0) || a._total - b._total;
        });

        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 30));
        const offset = (page - 1) * limit;
        const paged = sorted.slice(offset, offset + limit).map(({ _total, ...rest }) => rest);

        res.json({
            success: true,
            centres: paged,
            total: sorted.length,
            page,
            hasMore: offset + limit < sorted.length,
            areas,
            ...(said.scanType || said.bodyPart || said.centreName || said.code
                ? {
                      understood: {
                          scanType: said.scanType || null,
                          bodyParts: said.bodyPart ? [said.bodyPart] : [],
                          contrast: said.contrast || null,
                          code: said.code || null,
                          centreName: said.centreName || null,
                      },
                  }
                : {}),
        });
    } catch (error) {
        console.error('[Portal Centres] Error:', error);
        res.status(500).json({ success: false, message: 'Unable to load diagnostic centres.' });
    }
};

// GET /api/v1/centres/:id
const getCentreById = async (req, res) => {
    try {
        const list = await loadAllCentresMapped({
            currentUserId: req.user?.id || null,
            onlyIds: [req.params.id],
        });
        const centre = list[0];
        if (!centre) {
            return res.status(404).json({ success: false, message: 'Diagnostic centre not found.' });
        }
        return res.json({ success: true, centre });
    } catch (error) {
        console.error('[Portal Centre Detail] Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load centre details.' });
    }
};

// GET /api/v1/centres/:id/slots
const getCentreSlots = async (req, res) => {
    try {
        const provider = await Provider.findOne({ id: req.params.id, profile_complete: true }).select('id working_hours').lean();
        if (!provider) {
            return res.status(404).json({ success: false, message: 'Diagnostic centre not found.' });
        }

        const serviceIds = String(req.query.serviceIds || '').split(',').map((s) => s.trim()).filter(Boolean);
        const services = serviceIds.length
            ? await Service.find({ id: { $in: serviceIds } }).select('duration').lean()
            : [];
        const totalDuration = services.reduce((sum, s) => sum + (Number(s.duration) || 30), 0) || 30;

        const from = String(req.query.from || lagosYmd());
        const daysCount = Math.min(Number(req.query.days) || 14, POLICY.bookAheadDays);
        const booked = await Appointment.find({
            provider_id: provider.id,
            appointment_date: { $gte: new Date(`${from}T00:00:00+01:00`) },
            status: { $nin: ['cancelled', 'rejected'] },
            is_deleted: { $ne: true },
        }).select('appointment_date start_time status').lean();

        const mappedCentres = mapProviderToCentre(provider, [], [], { skipNextSlot: true });
        const days = slotsFromHours(mappedCentres.hours, totalDuration, from, daysCount, booked);
        return res.json({ success: true, days });
    } catch (error) {
        console.error('[Portal Slots] Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load available times.' });
    }
};

// POST /api/v1/centres/:id/reviews/:reviewId/helpful
const toggleReviewHelpful = async (req, res) => {
    try {
        const review = await Review.findOne({ id: req.params.reviewId, provider_id: req.params.id });
        if (!review) {
            return res.status(404).json({ success: false, message: 'Review not found.' });
        }
        const likes = Array.isArray(review.likes) ? [...review.likes] : [];
        const idx = likes.indexOf(req.user.id);
        if (idx >= 0) likes.splice(idx, 1);
        else likes.push(req.user.id);
        review.likes = likes;
        await review.save();

        const authorUser = await User.findOne({ id: review.patient_id }).select('full_name').lean();
        return res.json({
            success: true,
            review: {
                id: review.id,
                author: authorUser?.full_name || 'ResQ Patient',
                rating: review.rating,
                text: review.comment || '',
                at: new Date(review.created_at).toISOString(),
                helpful: likes.length,
                helpfulByMe: idx < 0,
                mine: review.patient_id === req.user.id,
            },
        });
    } catch (error) {
        console.error('[Portal Review Helpful] Error:', error);
        return res.status(500).json({ success: false, message: 'Could not update review.' });
    }
};

// GET /api/v1/bookings
const listBookings = async (req, res) => {
    try {
        const guestToken = String(req.headers['x-guest-token'] || '').trim();
        let appointments = [];
        let patientUser = null;

        if (req.user?.id) {
            patientUser = await User.findOne({ id: req.user.id }).lean();
            const filters = [{ patient_id: req.user.id }];
            if (patientUser?.email) {
                const escaped = String(patientUser.email).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                filters.push({ 'formData.patientEmail': new RegExp(`^${escaped}$`, 'i') });
            }
            appointments = await Appointment.find({ $or: filters, is_deleted: { $ne: true } })
                .sort({ created_at: -1 })
                .lean();
        } else if (guestToken) {
            appointments = await Appointment.find({
                'formData.identificationNumber': guestToken,
                is_deleted: { $ne: true },
            }).sort({ created_at: -1 }).lean();
        } else {
            return res.status(401).json({ success: false, message: 'Please sign in.' });
        }

        const providerIds = [...new Set(appointments.map((a) => a.provider_id).filter(Boolean))];
        const serviceIds = [...new Set(appointments.map((a) => a.service_id).filter(Boolean))];
        const [providers, services] = await Promise.all([
            providerIds.length ? Provider.find({ id: { $in: providerIds } }).lean() : [],
            serviceIds.length ? Service.find({ id: { $in: serviceIds } }).lean() : [],
        ]);
        const providerMap = new Map(providers.map((p) => [p.id, p]));
        const serviceMap = new Map(services.map((s) => [s.id, s]));

        const bookings = appointments.map((a) =>
            mapAppointmentToBooking(a, providerMap.get(a.provider_id), serviceMap.get(a.service_id), patientUser)
        );
        return res.json({ success: true, bookings });
    } catch (error) {
        console.error('[Portal Bookings List] Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load bookings.' });
    }
};

// GET /api/v1/bookings/:id
const getBookingById = async (req, res) => {
    try {
        const guestToken = String(req.headers['x-guest-token'] || '').trim();
        const appt = await Appointment.findOne({ id: req.params.id, is_deleted: { $ne: true } }).lean();
        if (!appt) {
            return res.status(404).json({ success: false, message: 'Booking not found.' });
        }
        const ownsAsUser = req.user?.id && appt.patient_id === req.user.id;
        const ownsAsGuest = guestToken && appt.formData?.identificationNumber === guestToken;
        if (!ownsAsUser && !ownsAsGuest) {
            return res.status(403).json({ success: false, message: 'You cannot open this booking.' });
        }

        const [provider, service, patientUser] = await Promise.all([
            Provider.findOne({ id: appt.provider_id }).lean(),
            appt.service_id ? Service.findOne({ id: appt.service_id }).lean() : null,
            req.user?.id ? User.findOne({ id: req.user.id }).lean() : null,
        ]);

        return res.json({
            success: true,
            booking: mapAppointmentToBooking(appt, provider, service, patientUser),
        });
    } catch (error) {
        console.error('[Portal Booking Detail] Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load booking.' });
    }
};

// POST /api/v1/bookings
const createBooking = async (req, res) => {
    try {
        const { centreId, serviceIds, scan, slot, person, forSomeoneElse, note, idempotencyKey } = req.body || {};
        if (!centreId || !slot?.date || !slot?.time || !person?.firstName || !person?.lastName) {
            return res.status(400).json({ success: false, message: 'Centre, date, time, and patient name are required.' });
        }

        if (idempotencyKey) {
            const existing = await Appointment.findOne({ 'formData.identificationNumber': String(idempotencyKey), is_deleted: { $ne: true } }).lean();
            if (existing) {
                const [p, s, u] = await Promise.all([
                    Provider.findOne({ id: existing.provider_id }).lean(),
                    existing.service_id ? Service.findOne({ id: existing.service_id }).lean() : null,
                    req.user?.id ? User.findOne({ id: req.user.id }).lean() : null,
                ]);
                return res.status(200).json({
                    success: true,
                    booking: mapAppointmentToBooking(existing, p, s, u),
                    ...(req.user ? {} : { guestToken: String(idempotencyKey) }),
                });
            }
        }

        const provider = await Provider.findOne({ id: centreId, profile_complete: true }).lean();
        if (!provider) {
            return res.status(404).json({ success: false, message: 'Diagnostic centre not found.' });
        }

        const svcId = Array.isArray(serviceIds) && serviceIds[0] ? String(serviceIds[0]) : null;
        const service = svcId ? await Service.findOne({ id: svcId }).lean() : null;
        const price = Number(service?.price || 0);
        const instant = provider.auto_confirm_appointments !== false;
        const apptId = nanoid(10);
        const reference = idempotencyKey ? String(idempotencyKey) : `RSQ-${apptId.toUpperCase()}`;

        const appt = await Appointment.create({
            id: apptId,
            patient_id: req.user?.id || 'guest',
            provider_id: provider.id,
            service_id: service?.id || svcId || undefined,
            appointment_date: new Date(`${slot.date}T00:00:00+01:00`),
            start_time: String(slot.time),
            end_time: String(slot.time),
            status: instant ? 'confirmed' : 'pending',
            notes: note ? String(note) : undefined,
            formData: {
                forWhom: forSomeoneElse ? 'Other' : 'Self',
                visitedBefore: false,
                identificationNumber: reference,
                serviceName: service?.name || `${scan?.scanType || 'Diagnostic Scan'}`,
                scanType: scan?.scanType || '',
                bodyPart: Array.isArray(scan?.bodyParts) ? scan.bodyParts.join(', ') : '',
                facilityName: provider.provider_name,
                facilityPrice: price,
                price,
                amount: price,
                comments: note ? String(note) : '',
                patientName: `${person.firstName} ${person.lastName}`.trim(),
                patientEmail: person.email || req.user?.email || '',
                patientPhone: person.phone || req.user?.phone_number || '',
                patientGender: person.sex || '',
                patientDOB: person.dob || '',
            },
            tracking: [
                {
                    status: instant ? 'accepted' : 'requested',
                    label: instant ? 'Accepted' : 'Requested',
                    timestamp: new Date(),
                    updatedBy: instant ? 'provider' : 'system',
                },
            ],
        });

        const patientUser = req.user?.id ? await User.findOne({ id: req.user.id }).lean() : null;
        return res.status(201).json({
            success: true,
            booking: mapAppointmentToBooking(appt.toObject(), provider, service, patientUser),
            ...(req.user ? {} : { guestToken: reference }),
        });
    } catch (error) {
        console.error('[Portal Create Booking] Error:', error);
        return res.status(500).json({ success: false, message: 'Could not create booking.' });
    }
};

// POST /api/v1/bookings/:id/cancel
const cancelBooking = async (req, res) => {
    try {
        const appt = await Appointment.findOne({ id: req.params.id, patient_id: req.user.id, is_deleted: { $ne: true } });
        if (!appt) return res.status(404).json({ success: false, message: 'Booking not found.' });
        appt.status = 'cancelled';
        appt.tracking.push({
            status: 'cancelled_by_person',
            label: 'Cancelled by patient',
            timestamp: new Date(),
            updatedBy: 'system',
            note: req.body?.reason ? String(req.body.reason) : undefined,
        });
        await appt.save();

        const [provider, service, patientUser] = await Promise.all([
            Provider.findOne({ id: appt.provider_id }).lean(),
            appt.service_id ? Service.findOne({ id: appt.service_id }).lean() : null,
            User.findOne({ id: req.user.id }).lean(),
        ]);
        return res.json({ success: true, booking: mapAppointmentToBooking(appt.toObject(), provider, service, patientUser) });
    } catch (error) {
        console.error('[Portal Cancel Booking] Error:', error);
        return res.status(500).json({ success: false, message: 'Could not cancel booking.' });
    }
};

// GET /api/v1/payments
const listPayments = async (req, res) => {
    try {
        const appointments = await Appointment.find({
            patient_id: req.user.id,
            is_deleted: { $ne: true },
            $or: [
                { 'payment.status': { $in: ['completed', 'failed'] } },
                { 'payment.paystackReference': { $exists: true, $ne: '' } },
            ],
        }).sort({ 'payment.paidAt': -1, created_at: -1 }).lean();

        const items = appointments.map((a) => ({
            bookingId: String(a.id),
            reference: String(a.payment?.paystackReference || a.formData?.identificationNumber || a.id),
            title: String(a.formData?.serviceName || a.formData?.scanType || 'Diagnostic Scan'),
            kind: 'payment',
            amount: Number(a.payment?.amount || a.formData?.facilityPrice || a.formData?.price || 0),
            at: new Date(a.payment?.paidAt || a.updated_at || a.created_at || Date.now()).toISOString(),
            status: a.payment?.status === 'completed' ? 'paid' : a.payment?.status === 'failed' ? 'failed' : 'checking',
            source: a.payment?.method || 'Paystack',
        }));
        return res.json({ success: true, items });
    } catch (error) {
        console.error('[Portal Payments List] Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load payments.' });
    }
};

// GET /api/v1/notices
const listNotices = async (req, res) => {
    try {
        const [user, appointments, supportCases] = await Promise.all([
            User.findOne({ id: req.user.id }).select('metadata').lean(),
            Appointment.find({ patient_id: req.user.id, is_deleted: { $ne: true } })
                .sort({ updated_at: -1 })
                .limit(30)
                .lean(),
            PatientSupportCase.find({ patient_id: req.user.id }).sort({ updated_at: -1 }).limit(20).lean(),
        ]);

        const readMeta = user?.metadata?.notice_read || { ids: [], allAt: null };
        const readIds = new Set(Array.isArray(readMeta.ids) ? readMeta.ids : []);
        const allAt = readMeta.allAt || null;

        const notices = [];
        for (const a of appointments) {
            const title = String(a.formData?.serviceName || a.formData?.scanType || 'Booking');
            const centre = String(a.formData?.facilityName || 'Diagnostic centre');
            const at = new Date(a.updated_at || a.created_at || Date.now()).toISOString();
            if (a.payment?.status === 'completed') {
                const id = `${a.id}:paid`;
                notices.push({
                    id,
                    at: new Date(a.payment.paidAt || at).toISOString(),
                    kind: 'payment',
                    title: 'Payment received',
                    body: `${title} at ${centre} is confirmed.`,
                    href: `/bookings/${a.id}`,
                    read: readIds.has(id) || Boolean(allAt && at <= allAt),
                });
            }
            if (a.status === 'report-ready' || a.status === 'report-delivered') {
                const id = `${a.id}:report`;
                notices.push({
                    id,
                    at,
                    kind: 'result',
                    title: 'Your results are ready',
                    body: `${title} from ${centre}.`,
                    href: `/results/${a.id}`,
                    read: readIds.has(id) || Boolean(allAt && at <= allAt),
                });
            }
        }
        for (const sc of supportCases) {
            const replies = (sc.messages || []).filter((m) => m.from === 'resq');
            for (const m of replies) {
                const id = `${sc.id}:${m.id}`;
                notices.push({
                    id,
                    at: m.at,
                    kind: 'support',
                    title: 'ResQ support replied',
                    body: `${sc.reference} · ${sc.title}`,
                    href: `/support/${sc.id}`,
                    read: readIds.has(id) || Boolean(allAt && m.at <= allAt),
                });
            }
        }

        notices.sort((a, b) => String(b.at).localeCompare(String(a.at)));
        const unread = notices.filter((n) => !n.read).length;
        return res.json({ success: true, notices, unread });
    } catch (error) {
        console.error('[Portal Notices] Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load updates.' });
    }
};

// POST /api/v1/notices/read
const markNoticesRead = async (req, res) => {
    try {
        const user = await User.findOne({ id: req.user.id });
        if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
        user.metadata = user.metadata || {};
        const prev = user.metadata.notice_read || { ids: [], allAt: null };
        const ids = new Set(Array.isArray(prev.ids) ? prev.ids : []);
        if (Array.isArray(req.body?.ids)) {
            req.body.ids.forEach((id) => ids.add(String(id)));
        }
        const allAt = req.body?.all ? new Date().toISOString() : prev.allAt || null;
        user.metadata.notice_read = { ids: [...ids], allAt };
        user.markModified('metadata');
        await user.save();
        await clearUserCache(user.id);
        return res.json({ success: true, unread: 0 });
    } catch (error) {
        console.error('[Portal Notices Read] Error:', error);
        return res.status(500).json({ success: false, message: 'Could not mark notices read.' });
    }
};

// GET /api/v1/support
const listSupportCases = async (req, res) => {
    try {
        const cases = await PatientSupportCase.find({ patient_id: req.user.id }).sort({ updated_at: -1 }).lean();
        return res.json({
            success: true,
            cases: cases.map((c) => ({
                id: c.id,
                bookingId: c.booking_id || null,
                reference: c.reference,
                kind: c.kind,
                title: c.title,
                note: c.note,
                status: c.status,
                resolution: c.resolution || null,
                replyBy: c.replyBy,
                createdAt: new Date(c.created_at || Date.now()).toISOString(),
                messages: c.messages || [],
                rating: c.rating || null,
                reopenedAt: c.reopenedAt || null,
            })),
        });
    } catch (error) {
        console.error('[Portal Support List] Error:', error);
        return res.status(500).json({ success: false, message: 'Unable to load support requests.' });
    }
};

// POST /api/v1/support
const createSupportCase = async (req, res) => {
    try {
        const kind = String(req.body?.kind || 'other');
        const note = String(req.body?.note || '').trim();
        if (!note) {
            return res.status(400).json({ success: false, message: 'Please tell us what happened.' });
        }
        const replyBy = new Date(Date.now() + POLICY.supportReplyHours * 3_600_000).toISOString();
        const title = kind === 'payment' ? 'Payment or refund question' : 'Account or booking question';
        const created = await PatientSupportCase.create({
            id: `sup-${nanoid(8)}`,
            reference: `SR-${Math.floor(1000 + Math.random() * 9000)}`,
            patient_id: req.user.id,
            kind,
            title,
            note,
            photoName: req.body?.photoName || null,
            replyBy,
            messages: [{ id: nanoid(8), at: new Date().toISOString(), from: 'you', text: note, photoName: req.body?.photoName || null }],
        });
        return res.status(201).json({
            success: true,
            case: {
                id: created.id,
                bookingId: null,
                reference: created.reference,
                kind: created.kind,
                title: created.title,
                note: created.note,
                status: created.status,
                replyBy: created.replyBy,
                createdAt: created.created_at.toISOString(),
                messages: created.messages,
            },
        });
    } catch (error) {
        console.error('[Portal Support Create] Error:', error);
        return res.status(500).json({ success: false, message: 'Could not send request.' });
    }
};

// GET /api/v1/support/:id
const getSupportCase = async (req, res) => {
    try {
        const c = await PatientSupportCase.findOne({ id: req.params.id, patient_id: req.user.id }).lean();
        if (!c) return res.status(404).json({ success: false, message: 'Support request not found.' });
        return res.json({
            success: true,
            case: {
                id: c.id,
                bookingId: c.booking_id || null,
                reference: c.reference,
                kind: c.kind,
                title: c.title,
                note: c.note,
                status: c.status,
                resolution: c.resolution || null,
                replyBy: c.replyBy,
                createdAt: new Date(c.created_at || Date.now()).toISOString(),
                messages: c.messages || [],
                rating: c.rating || null,
                reopenedAt: c.reopenedAt || null,
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Unable to load support request.' });
    }
};

// POST /api/v1/support/:id/messages
const addSupportMessage = async (req, res) => {
    try {
        const c = await PatientSupportCase.findOne({ id: req.params.id, patient_id: req.user.id });
        if (!c) return res.status(404).json({ success: false, message: 'Support request not found.' });
        if (c.status === 'resolved') {
            return res.status(409).json({ success: false, code: 'resolved', message: 'This case is resolved. Reopen it to reply.' });
        }
        const text = String(req.body?.text || '').trim();
        if (!text) return res.status(400).json({ success: false, message: 'Message cannot be empty.' });
        c.messages.push({ id: nanoid(8), at: new Date().toISOString(), from: 'you', text, photoName: req.body?.photoName || null });
        c.replyBy = new Date(Date.now() + POLICY.supportReplyHours * 3_600_000).toISOString();
        await c.save();
        return res.json({ success: true, case: c.toObject() });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Could not send message.' });
    }
};

// POST /api/v1/support/:id/reopen
const reopenSupportCase = async (req, res) => {
    try {
        const c = await PatientSupportCase.findOne({ id: req.params.id, patient_id: req.user.id });
        if (!c) return res.status(404).json({ success: false, message: 'Support request not found.' });
        const text = String(req.body?.text || '').trim();
        c.status = 'open';
        c.reopenedAt = new Date().toISOString();
        c.replyBy = new Date(Date.now() + POLICY.supportReplyHours * 3_600_000).toISOString();
        if (text) c.messages.push({ id: nanoid(8), at: c.reopenedAt, from: 'you', text });
        await c.save();
        return res.json({ success: true, case: c.toObject() });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Could not reopen case.' });
    }
};

// POST /api/v1/support/:id/rate
const rateSupportCase = async (req, res) => {
    try {
        const c = await PatientSupportCase.findOne({ id: req.params.id, patient_id: req.user.id });
        if (!c) return res.status(404).json({ success: false, message: 'Support request not found.' });
        c.rating = { stars: Number(req.body?.stars || 5), note: req.body?.note || null, at: new Date().toISOString() };
        await c.save();
        return res.json({ success: true, case: c.toObject() });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Could not save rating.' });
    }
};

// Consultations (Ask a doctor callbacks)
const createConsultCallback = async (req, res) => {
    try {
        const { name, phone, email, concern, when, bookingId } = req.body || {};
        if (!name || !phone || !concern) {
            return res.status(400).json({ success: false, message: 'Name, phone number, and details are required.' });
        }
        const callBy = new Date(Date.now() + 2 * 3_600_000).toISOString();
        const key = nanoid(18);
        const created = await PatientConsult.create({
            id: `con-${nanoid(8)}`,
            access_key: key,
            patient_id: req.user?.id || null,
            booking_id: bookingId || null,
            name: String(name).trim(),
            phone: String(phone).trim(),
            email: email ? String(email).trim() : null,
            concern: String(concern).trim(),
            when: ['morning', 'afternoon', 'evening', 'any'].includes(when) ? when : 'any',
            callBy,
        });
        return res.status(201).json({ success: true, id: created.id, callBy, key });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Could not schedule call.' });
    }
};

const listConsults = async (req, res) => {
    try {
        const rows = await PatientConsult.find({ patient_id: req.user.id }).sort({ created_at: -1 }).lean();
        return res.json({
            success: true,
            consults: rows.map(({ access_key, _id, __v, created_at, updated_at, ...rest }) => ({
                ...rest,
                createdAt: new Date(created_at || Date.now()).toISOString(),
            })),
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Unable to load consultations.' });
    }
};

const getConsultById = async (req, res) => {
    try {
        const k = String(req.query.k || '').trim();
        const row = await PatientConsult.findOne({ id: req.params.id }).lean();
        if (!row) return res.status(404).json({ success: false, message: 'Call request not found.' });
        if (!(req.user?.id && row.patient_id === req.user.id) && !(k && row.access_key === k)) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }
        const { access_key, _id, __v, created_at, updated_at, ...rest } = row;
        return res.json({
            success: true,
            consult: { ...rest, createdAt: new Date(created_at || Date.now()).toISOString() },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Unable to load call request.' });
    }
};

// Account Phase 1-5 endpoints (/auth/me/*)
const getSessions = async (req, res) => {
    try {
        const user = await User.findOne({ id: req.user.id }).select('metadata').lean();
        const device = String(req.headers['x-device'] || 'Current browser').slice(0, 80);
        const nowIso = new Date().toISOString();
        const stored = Array.isArray(user?.metadata?.portal_sessions) ? user.metadata.portal_sessions : [];
        const current = { id: 'sess-current', device, place: 'Nigeria', lastSeen: nowIso, current: true };
        const sessions = [current, ...stored.filter((s) => s.id !== 'sess-current')];
        return res.json({ success: true, sessions });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Unable to load sessions.' });
    }
};

const deleteSession = async (req, res) => {
    try {
        const user = await User.findOne({ id: req.user.id });
        if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
        user.metadata = user.metadata || {};
        const prev = Array.isArray(user.metadata.portal_sessions) ? user.metadata.portal_sessions : [];
        user.metadata.portal_sessions = req.params.sessionId === 'others'
            ? []
            : prev.filter((s) => s.id !== req.params.sessionId);
        await appendAccountChange(user, 'devices', req.params.sessionId === 'others' ? 'All other devices' : undefined);
        await user.save();
        await clearUserCache(user.id);
        return getSessions(req, res);
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Could not remove device.' });
    }
};

const getAccountChanges = async (req, res) => {
    try {
        const user = await User.findOne({ id: req.user.id }).select('metadata').lean();
        const changes = Array.isArray(user?.metadata?.account_changes) ? user.metadata.account_changes : [];
        return res.json({ success: true, changes });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Unable to load changes.' });
    }
};

const addSavedPlace = async (req, res) => {
    try {
        const { label, area, city, street, lat, lng } = req.body || {};
        if (!label || !area) return res.status(400).json({ success: false, message: 'Label and area are required.' });
        const user = await User.findOne({ id: req.user.id });
        if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
        user.metadata = user.metadata || {};
        const prev = Array.isArray(user.metadata.portal_places) ? user.metadata.portal_places : [];
        const next = [...prev, { id: `pl-${nanoid(6)}`, label: String(label).trim(), area: String(area).trim(), city, street, lat, lng }].slice(0, 10);
        user.metadata.portal_places = next;
        user.markModified('metadata');
        await user.save();
        await clearUserCache(user.id);
        return res.json({ success: true, account: buildPortalAccount(user.toObject()) });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Could not save place.' });
    }
};

const deleteSavedPlace = async (req, res) => {
    try {
        const user = await User.findOne({ id: req.user.id });
        if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
        user.metadata = user.metadata || {};
        const prev = Array.isArray(user.metadata.portal_places) ? user.metadata.portal_places : [];
        user.metadata.portal_places = prev.filter((p) => p.id !== req.params.placeId);
        user.markModified('metadata');
        await user.save();
        await clearUserCache(user.id);
        return res.json({ success: true, account: buildPortalAccount(user.toObject()) });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Could not remove place.' });
    }
};

const addSavedPerson = async (req, res) => {
    try {
        const { firstName, lastName, dob, sex, relationship, phone } = req.body || {};
        if (!firstName || !lastName || !dob || !sex) {
            return res.status(400).json({ success: false, message: 'Name, date of birth, and sex are required.' });
        }
        const user = await User.findOne({ id: req.user.id });
        if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
        user.metadata = user.metadata || {};
        const prev = Array.isArray(user.metadata.portal_people) ? user.metadata.portal_people : [];
        user.metadata.portal_people = [...prev, { id: `per-${nanoid(6)}`, firstName, lastName, dob, sex, relationship, phone }].slice(0, 20);
        user.markModified('metadata');
        await user.save();
        await clearUserCache(user.id);
        return res.json({ success: true, account: buildPortalAccount(user.toObject()) });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Could not save person.' });
    }
};

const updateSavedPerson = async (req, res) => {
    try {
        const user = await User.findOne({ id: req.user.id });
        if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
        user.metadata = user.metadata || {};
        const prev = Array.isArray(user.metadata.portal_people) ? user.metadata.portal_people : [];
        user.metadata.portal_people = prev.map((p) => (p.id === req.params.personId ? { ...p, ...req.body, id: p.id } : p));
        user.markModified('metadata');
        await user.save();
        await clearUserCache(user.id);
        return res.json({ success: true, account: buildPortalAccount(user.toObject()) });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Could not update person.' });
    }
};

const deleteSavedPerson = async (req, res) => {
    try {
        const user = await User.findOne({ id: req.user.id });
        if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
        user.metadata = user.metadata || {};
        const prev = Array.isArray(user.metadata.portal_people) ? user.metadata.portal_people : [];
        user.metadata.portal_people = prev.filter((p) => p.id !== req.params.personId);
        user.markModified('metadata');
        await user.save();
        await clearUserCache(user.id);
        return res.json({ success: true, account: buildPortalAccount(user.toObject()) });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Could not remove person.' });
    }
};

const toggleSavedCentre = async (req, res) => {
    try {
        const user = await User.findOne({ id: req.user.id });
        if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
        user.metadata = user.metadata || {};
        const prev = Array.isArray(user.metadata.saved_centres) ? user.metadata.saved_centres : [];
        const pid = String(req.params.providerId);
        user.metadata.saved_centres = req.method === 'DELETE'
            ? prev.filter((id) => id !== pid)
            : [...new Set([...prev, pid])];
        user.markModified('metadata');
        await user.save();
        await clearUserCache(user.id);
        return res.json({ success: true, account: buildPortalAccount(user.toObject()) });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Could not update saved centres.' });
    }
};

const updatePhoto = async (req, res) => {
    try {
        const user = await User.findOne({ id: req.user.id });
        if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
        const dataUrl = req.method === 'DELETE' ? '' : String(req.body?.data || '').trim();
        if (req.method !== 'DELETE' && !dataUrl.startsWith('data:image/')) {
            return res.status(400).json({ success: false, message: 'Upload a valid image.' });
        }
        user.profile_picture = { url: dataUrl };
        await appendAccountChange(user, 'photo', req.method === 'DELETE' ? 'Removed' : 'Updated');
        await user.save();
        await clearUserCache(user.id);
        return res.json({ success: true, account: buildPortalAccount(user.toObject()) });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Could not update photo.' });
    }
};

const updatePortalPassword = async (req, res) => {
    try {
        const { current, next } = req.body || {};
        if (!next || String(next).length < 8) {
            return res.status(400).json({ success: false, message: 'Use at least 8 characters for your password.' });
        }
        const user = await User.findOne({ id: req.user.id });
        if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
        if (user.password) {
            if (!current || !(await user.matchPassword(String(current)))) {
                return res.status(401).json({ success: false, message: 'Current password is not right.' });
            }
        }
        user.password = String(next);
        await appendAccountChange(user, 'password');
        await user.save();
        await clearUserCache(user.id);
        return res.json({ success: true, account: buildPortalAccount(user.toObject()) });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Could not update password.' });
    }
};

const requestContactCode = async (req, res) => {
    try {
        const kind = req.body?.kind === 'email' ? 'email' : 'phone';
        const rawValue = String(req.body?.value || '').trim();
        const user = await User.findOne({ id: req.user.id });
        if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

        if (kind === 'phone') {
            const normalized = normalizePhoneNumber(rawValue);
            if (!normalized) return res.status(400).json({ success: false, message: 'Enter a valid phone number.' });
            if (await phoneNumberInUse(normalized, { excludeUserId: user.id })) {
                return res.status(409).json({ success: false, message: 'That phone number is already on another account.' });
            }
            if (!isTwilioVerifyConfigured()) {
                return res.status(503).json({ success: false, message: 'SMS verification is unavailable right now.' });
            }
            await sendTwilioPhoneOtp(normalized);
            return res.json({ success: true, sentTo: normalized });
        }

        const normalizedEmail = rawValue.toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)) {
            return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
        }
        const existing = await User.findOne({ email: normalizedEmail, id: { $ne: user.id } }).lean();
        if (existing) {
            return res.status(409).json({ success: false, message: 'That email address is already on another account.' });
        }
        const code = String(crypto.randomInt(100000, 1000000));
        await ClientAuthOtp.findOneAndUpdate(
            { destination: normalizedEmail, purpose: 'contact', role: 'Patient' },
            {
                $set: {
                    channel: 'email',
                    codeHash: sha256(code),
                    attempts: 0,
                    lockUntil: null,
                    resendAt: new Date(Date.now() + 30_000),
                    expiresAt: new Date(Date.now() + 10 * 60_000),
                },
            },
            { upsert: true }
        );
        await sendOTPEmail(normalizedEmail, code, user.full_name || 'Patient');
        return res.json({ success: true, sentTo: normalizedEmail });
    } catch (error) {
        console.error('[Portal Contact Code] Error:', error);
        return res.status(500).json({ success: false, message: 'Could not send verification code.' });
    }
};

const verifyContactCode = async (req, res) => {
    try {
        const kind = req.body?.kind === 'email' ? 'email' : 'phone';
        const rawValue = String(req.body?.value || '').trim();
        const code = String(req.body?.code || '').trim();
        if (!code) return res.status(400).json({ success: false, message: 'Enter the verification code.' });

        const user = await User.findOne({ id: req.user.id });
        if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

        if (kind === 'phone') {
            const normalized = normalizePhoneNumber(rawValue);
            if (!normalized) return res.status(400).json({ success: false, message: 'Enter a valid phone number.' });
            if (await phoneNumberInUse(normalized, { excludeUserId: user.id })) {
                return res.status(409).json({ success: false, message: 'That phone number is already on another account.' });
            }
            const result = await checkTwilioPhoneOtp(normalized, code);
            if (result?.status !== 'approved') {
                return res.status(400).json({ success: false, code: 'bad_code', message: 'That code is not right.' });
            }
            user.phone_number = normalized;
            user.phone_verified = true;
            user.contact_details = { ...(user.contact_details || {}), phone_number: normalized };
            await appendAccountChange(user, 'phone', normalized);
            await user.save();
            await clearUserCache(user.id);
            return res.json({ success: true, account: buildPortalAccount(user.toObject()) });
        }

        const normalizedEmail = rawValue.toLowerCase();
        const rec = await ClientAuthOtp.findOne({ destination: normalizedEmail, purpose: 'contact', role: 'Patient' });
        if (!rec || rec.expiresAt <= new Date() || rec.codeHash !== sha256(code)) {
            return res.status(400).json({ success: false, code: 'bad_code', message: 'That code is not right or has expired.' });
        }
        await ClientAuthOtp.deleteOne({ _id: rec._id });
        user.email = normalizedEmail;
        user.email_verified = true;
        user.contact_details = { ...(user.contact_details || {}), email_address: normalizedEmail };
        await appendAccountChange(user, 'email', normalizedEmail);
        await user.save();
        await clearUserCache(user.id);
        return res.json({ success: true, account: buildPortalAccount(user.toObject()) });
    } catch (error) {
        console.error('[Portal Contact Verify] Error:', error);
        return res.status(500).json({ success: false, message: 'Could not verify code.' });
    }
};

const updateTwoStep = async (req, res) => {
    try {
        const user = await User.findOne({ id: req.user.id });
        if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
        user.metadata = user.metadata || {};
        const on = Boolean(req.body?.on);
        const channel = req.body?.channel === 'email' ? 'email' : 'phone';
        if (!on) {
            user.metadata.two_step = { on: false, channel };
            await appendAccountChange(user, 'two_step', 'Turned off');
            await user.save();
            await clearUserCache(user.id);
            return res.json({ success: true, account: buildPortalAccount(user.toObject()) });
        }
        user.metadata.two_step = { on: true, channel };
        await appendAccountChange(user, 'two_step', `Turned on (${channel})`);
        await user.save();
        await clearUserCache(user.id);
        return res.json({ success: true, account: buildPortalAccount(user.toObject()) });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Could not update two-step setting.' });
    }
};

module.exports = {
    getPolicy,
    getCatalog,
    searchPlaces,
    reversePlace,
    listCentres,
    getCentreById,
    getCentreSlots,
    toggleReviewHelpful,
    listBookings,
    getBookingById,
    createBooking,
    cancelBooking,
    listPayments,
    listNotices,
    markNoticesRead,
    listSupportCases,
    createSupportCase,
    getSupportCase,
    addSupportMessage,
    reopenSupportCase,
    rateSupportCase,
    createConsultCallback,
    listConsults,
    getConsultById,
    getSessions,
    deleteSession,
    getAccountChanges,
    addSavedPlace,
    deleteSavedPlace,
    addSavedPerson,
    updateSavedPerson,
    deleteSavedPerson,
    toggleSavedCentre,
    updatePhoto,
    updatePortalPassword,
    requestContactCode,
    verifyContactCode,
    updateTwoStep,
};
