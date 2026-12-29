const POLICY = {
    lateCancelPercent: 10,
    lateWindowHours: 24,
    freeReschedulesInWindow: 1,
    refundDays: 7,
    transactionFee: { percent: 1.5, flat: 100, cap: 2000 },
    centreAnswerHours: 24,
    referralExpiryDays: 30,
    referralReminderDay: 25,
    paymentCheckMinutes: 30,
    supportReplyHours: 2,
    bodyPartLimits: {
        'CT Scan': 4,
        'MRI Scan': 3,
        Ultrasound: 3,
        'X-Ray': 6,
        Mammogram: 2,
        'Lab test': 6,
    },
    bookAheadDays: 60,
    sameDayCutoffMinutes: 90,
    payByHours: 12,
    payByBeforeVisitHours: 2,
    company: {
        name: 'ResQ Health',
        rcNumber: null,
        address: null,
        taxNote: null,
        email: process.env.EMAIL_FROM || 'Hello@resqhealthcare.com',
    },
};

const PARTS = {
    'CT Scan': ['Head and brain', 'Neck', 'Chest', 'Abdomen', 'Pelvis', 'Abdomen and Pelvis', 'Spine', 'Sinuses'],
    'MRI Scan': ['Head and brain', 'Neck', 'Spine', 'Shoulder', 'Knee', 'Pelvis', 'Hand and wrist', 'Foot and ankle'],
    Ultrasound: ['Abdomen', 'Pelvis', 'Pregnancy', 'Breast', 'Neck', 'Heart'],
    'X-Ray': ['Chest', 'Spine', 'Shoulder', 'Knee', 'Pelvis', 'Hand and wrist', 'Foot and ankle'],
    Mammogram: ['Both breasts', 'Left breast', 'Right breast'],
    'Lab test': [
        'Full blood count',
        'Malaria parasite',
        'Fasting blood sugar',
        'Lipid profile',
        'Liver function test',
        'Kidney function test',
        'Thyroid function test',
        'Urinalysis',
        'HbA1c',
    ],
    'Health screening': ['Basic check-up', 'Executive check-up', "Women's health check", "Men's health check"],
};

const SAFETY_QUESTIONS = [
    { id: 'pregnant', text: 'Could you be pregnant?', help: 'The centre may change how they do the scan.', appliesTo: { scanTypes: ['X-Ray', 'CT Scan', 'Mammogram'], sex: 'Female', minAge: 12, maxAge: 55 } },
    { id: 'pacemaker', text: 'Do you have a pacemaker, defibrillator or other implant?', appliesTo: { scanTypes: ['MRI Scan'] } },
    { id: 'metal', text: 'Any metal in your body (plates, pins, clips, shrapnel)?', appliesTo: { scanTypes: ['MRI Scan'] } },
    { id: 'small-spaces', text: 'Are you nervous in small spaces?', help: 'The centre can talk you through it or plan for it.', appliesTo: { scanTypes: ['MRI Scan', 'CT Scan'] } },
    { id: 'kidney', text: 'Any kidney problems?', appliesTo: { scanTypes: ['CT Scan', 'MRI Scan'], contrastOnly: true } },
    { id: 'contrast-allergy', text: 'Ever reacted badly to a contrast dye?', appliesTo: { scanTypes: ['CT Scan', 'MRI Scan'], contrastOnly: true } },
    { id: 'metformin', text: 'Do you take metformin for diabetes?', appliesTo: { scanTypes: ['CT Scan'], contrastOnly: true } },
    { id: 'breastfeeding', text: 'Are you breastfeeding?', appliesTo: { scanTypes: ['CT Scan', 'MRI Scan'], contrastOnly: true, sex: 'Female', minAge: 12, maxAge: 55 } },
];

const SYNONYMS = [
    { words: 'pregnancy scan baby scan antenatal', scanType: 'Ultrasound', bodyPart: 'Pregnancy' },
    { words: 'chest x-ray chest xray lungs', scanType: 'X-Ray', bodyPart: 'Chest' },
    { words: 'brain scan head scan brain head', scanType: 'MRI Scan', bodyPart: 'Head and brain' },
    { words: 'knee scan knee mri', scanType: 'MRI Scan', bodyPart: 'Knee' },
    { words: 'back scan spine back pain lower back', scanType: 'MRI Scan', bodyPart: 'Spine' },
    { words: 'echo echocardiogram heart scan', scanType: 'Ultrasound', bodyPart: 'Heart' },
    { words: 'health screening check-up checkup medical check', scanType: 'Health screening', bodyPart: 'Basic check-up' },
    { words: 'tummy scan stomach scan belly abdominal', scanType: 'Ultrasound', bodyPart: 'Abdomen' },
    { words: 'breast scan mammography', scanType: 'Mammogram', bodyPart: 'Both breasts' },
    { words: 'blood test fbc blood count', scanType: 'Lab test', bodyPart: 'Full blood count' },
    { words: 'malaria test mp', scanType: 'Lab test', bodyPart: 'Malaria parasite' },
    { words: 'sugar test diabetes test glucose', scanType: 'Lab test', bodyPart: 'Fasting blood sugar' },
    { words: 'cholesterol test lipid', scanType: 'Lab test', bodyPart: 'Lipid profile' },
    { words: 'urine test urinalysis', scanType: 'Lab test', bodyPart: 'Urinalysis' },
    { words: 'ct cat scan', scanType: 'CT Scan' },
    { words: 'mri', scanType: 'MRI Scan' },
    { words: 'ultrasound sonography scan', scanType: 'Ultrasound' },
    { words: 'x-ray xray', scanType: 'X-Ray' },
    { words: 'lab test laboratory', scanType: 'Lab test' },
];

const SCAN_PHOTOS = {
    'CT Scan': 'site/ct.jpg',
    'MRI Scan': 'site/mri-room.jpg',
    Ultrasound: 'site/ultrasound-care.jpg',
    'X-Ray': 'site/xray-room.jpg',
    Mammogram: 'site/screening.jpg',
    'Lab test': 'site/lab.jpg',
    'Health screening': 'site/screening.jpg',
};

const AREA_GEO = {
    Ikeja: [6.6018, 3.3515],
    'Victoria Island': [6.4281, 3.4219],
    Gbagada: [6.5536, 3.3886],
    Lekki: [6.4698, 3.5852],
    Maryland: [6.5715, 3.3672],
    Surulere: [6.4969, 3.3549],
    Yaba: [6.5095, 3.3711],
    Festac: [6.4667, 3.2833],
    Ikoyi: [6.4541, 3.4347],
    'Lagos Island': [6.455, 3.3941],
    Magodo: [6.6153, 3.3789],
    Ogba: [6.6297, 3.3392],
    Ajah: [6.4667, 3.5667],
    Ikorodu: [6.6194, 3.5105],
    Lagos: [6.5244, 3.3792],
    Abuja: [9.0765, 7.3986],
    Wuse: [9.07, 7.48],
    Garki: [9.0333, 7.4833],
    Maitama: [9.0833, 7.5],
    'Port Harcourt': [4.8156, 7.0498],
    Ibadan: [7.3775, 3.947],
};

const PLACE_ROWS = [
    ['Ikeja', 'Lagos, Nigeria', 6.6018, 3.3515],
    ['Victoria Island', 'Lagos, Nigeria', 6.4281, 3.4219],
    ['Gbagada', 'Lagos, Nigeria', 6.5536, 3.3886],
    ['Lekki', 'Lagos, Nigeria', 6.4698, 3.5852],
    ['Maryland', 'Lagos, Nigeria', 6.5715, 3.3672],
    ['Surulere', 'Lagos, Nigeria', 6.4969, 3.3549],
    ['Yaba', 'Lagos, Nigeria', 6.5095, 3.3711],
    ['Festac', 'Lagos, Nigeria', 6.4667, 3.2833],
    ['Ikoyi', 'Lagos, Nigeria', 6.4541, 3.4347],
    ['Lagos Island', 'Lagos, Nigeria', 6.455, 3.3941],
    ['Magodo', 'Lagos, Nigeria', 6.6153, 3.3789],
    ['Ogba', 'Lagos, Nigeria', 6.6297, 3.3392],
    ['Ajah', 'Lagos, Nigeria', 6.4667, 3.5667],
    ['Ikorodu', 'Lagos, Nigeria', 6.6194, 3.5105],
    ['Lagos', 'Nigeria', 6.5244, 3.3792],
    ['Abuja', 'Federal Capital Territory, Nigeria', 9.0765, 7.3986],
    ['Wuse', 'Abuja, Nigeria', 9.07, 7.48],
    ['Garki', 'Abuja, Nigeria', 9.0333, 7.4833],
    ['Maitama', 'Abuja, Nigeria', 9.0833, 7.5],
    ['Port Harcourt', 'Rivers, Nigeria', 4.8156, 7.0498],
    ['Ibadan', 'Oyo, Nigeria', 7.3775, 3.947],
    ['Abeokuta', 'Ogun, Nigeria', 7.1475, 3.3619],
    ['Kano', 'Kano, Nigeria', 12.0022, 8.592],
    ['Kaduna', 'Kaduna, Nigeria', 10.5105, 7.4165],
    ['Enugu', 'Enugu, Nigeria', 6.4584, 7.5464],
    ['Benin City', 'Edo, Nigeria', 6.335, 5.6037],
    ['Accra', 'Greater Accra, Ghana', 5.6037, -0.187],
    ['Nairobi', 'Kenya', -1.2921, 36.8219],
    ['London', 'England, United Kingdom', 51.5072, -0.1276],
];

const DAY_INDEX = {
    Sunday: 0,
    Monday: 1,
    Tuesday: 2,
    Wednesday: 3,
    Thursday: 4,
    Friday: 5,
    Saturday: 6,
};

const norm = (x) => String(x || '').toLowerCase().replace(/\s+/g, ' ').trim();

function lagosYmd(d = new Date()) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Lagos',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(d);
}

function addDays(ymd, n) {
    const d = new Date(`${ymd}T12:00:00+01:00`);
    d.setUTCDate(d.getUTCDate() + n);
    return lagosYmd(d);
}

function dayOfWeek(ymd) {
    return new Date(`${ymd}T12:00:00+01:00`).getUTCDay();
}

function lagosMinutes(d = new Date()) {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Lagos',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(d);
    return Number(parts.find((p) => p.type === 'hour')?.value || 0) * 60 +
        Number(parts.find((p) => p.type === 'minute')?.value || 0);
}

function toMinutes(t) {
    const m = /^(\d{1,2}):(\d{2})\s*([AP]M)?$/i.exec(String(t || '').trim());
    if (!m) return Number.NaN;
    let h = Number(m[1]);
    const min = Number(m[2]);
    const mer = (m[3] || '').toUpperCase();
    if (h > 23 || min > 59) return Number.NaN;
    if (mer === 'PM' && h < 12) h += 12;
    if (mer === 'AM' && h === 12) h = 0;
    return h * 60 + min;
}

function fmt24(min) {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function fmt12(min) {
    const h = Math.floor(min / 60);
    const m = min % 60;
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

function mapWorkingHours(workingHours) {
    if (!Array.isArray(workingHours) || !workingHours.length) {
        return [1, 2, 3, 4, 5, 6].map((day) => ({ day, open: '08:00', close: '17:00' }));
    }
    const mapped = [];
    for (const row of workingHours) {
        if (!row || !row.isAvailable) continue;
        const day = DAY_INDEX[row.day];
        if (day === undefined) continue;
        const startMin = toMinutes(row.startTime || '09:00 AM');
        const endMin = toMinutes(row.endTime || '05:00 PM');
        if (!Number.isFinite(startMin) || !Number.isFinite(endMin) || endMin <= startMin) continue;
        mapped.push({ day, open: fmt24(startMin), close: fmt24(endMin) });
    }
    return mapped.length ? mapped : [1, 2, 3, 4, 5].map((day) => ({ day, open: '09:00', close: '17:00' }));
}

function kmDistance(a, b) {
    if (!a || !b) return null;
    const rad = (x) => (x * Math.PI) / 180;
    const h =
        Math.sin(rad(b[0] - a[0]) / 2) ** 2 +
        Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2;
    return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)) * 10) / 10;
}

function resolveCoords(areaText) {
    const target = norm(areaText);
    if (!target) return null;
    for (const [label, coords] of Object.entries(AREA_GEO)) {
        const l = norm(label);
        if (target.includes(l) || l.includes(target)) return coords;
    }
    return null;
}

function normalizeScanType(service) {
    const text = `${service?.modality || ''} ${service?.name || ''} ${service?.service_type || ''} ${service?.category || ''}`.toLowerCase();
    if (/\bmri\b/.test(text)) return 'MRI Scan';
    if (/\bct\b|cat scan|computed tomography/.test(text)) return 'CT Scan';
    if (/mammog/.test(text)) return 'Mammogram';
    if (/ultrasound|sonog|echocardiog|\becho\b/.test(text)) return 'Ultrasound';
    if (/x-?ray|\bx\s+ray\b/.test(text)) return 'X-Ray';
    if (/screening|check[-\s]?up|wellness/.test(text)) return 'Health screening';
    if (service?.category === 'tests' || service?.service_type === 'laboratory' || /blood|urine|malaria|lipid|liver|kidney|thyroid|hba1c|cbc|fbc|test/.test(text)) {
        return 'Lab test';
    }
    return service?.category === 'scans' ? 'Ultrasound' : 'Lab test';
}

function normalizeContrast(service) {
    const raw = String(service?.procedure_details?.contrast || '').trim();
    if (/with contrast/i.test(raw)) return 'With Contrast';
    if (/without contrast/i.test(raw)) return 'Without Contrast';
    const name = String(service?.name || '');
    if (/without\s+contrast|non[-\s]?contrast|\bplain\b/i.test(name)) return 'Without Contrast';
    if (/with\s+contrast|\+\s*contrast|iv\s*contrast/i.test(name)) return 'With Contrast';
    return null;
}

function normalizeBodyPart(service, scanType) {
    const candidates = PARTS[scanType] || [];
    const bpRaw = String(service?.body_part || '').trim();
    const name = String(service?.name || '').trim();
    const text = `${bpRaw} ${name}`.toLowerCase();

    if (/abdomen.*pelvis|pelvis.*abdomen/.test(text)) return 'Abdomen and Pelvis';
    if (/\bcxr\b|thorax|\blung\b|chest/.test(text) && scanType === 'X-Ray') return 'Chest';
    if (/\bbrain\b|\bhead\b|cranial/.test(text)) return 'Head and brain';
    if (/hand|wrist/.test(text)) return 'Hand and wrist';
    if (/foot|ankle/.test(text)) return 'Foot and ankle';
    if (/both\s*breasts|bilateral\s*breast/.test(text)) return 'Both breasts';
    if (/left\s*breast/.test(text)) return 'Left breast';
    if (/right\s*breast/.test(text)) return 'Right breast';
    if (/pregnan|obstetric|antenatal|foetal|fetal/.test(text)) return 'Pregnancy';
    if (/\becho\b|echocardiog|\bheart\b|cardiac/.test(text)) return 'Heart';
    if (/full\s*blood\s*count|\bfbc\b|\bcbc\b/.test(text)) return 'Full blood count';
    if (/malaria/.test(text)) return 'Malaria parasite';
    if (/fasting.*sugar|blood\s*sugar|glucose|\bfbs\b/.test(text)) return 'Fasting blood sugar';
    if (/lipid|cholesterol/.test(text)) return 'Lipid profile';
    if (/liver|\blft\b/.test(text)) return 'Liver function test';
    if (/kidney|renal|\bkft\b|\be\/u\/cr\b/.test(text)) return 'Kidney function test';
    if (/thyroid|\btsh\b/.test(text)) return 'Thyroid function test';
    if (/urinalysis|urine/.test(text)) return 'Urinalysis';
    if (/hba1c|glycated/.test(text)) return 'HbA1c';

    for (const part of candidates) {
        if (text.includes(part.toLowerCase())) return part;
    }
    if (bpRaw) return bpRaw;
    return null;
}

function mapService(service) {
    const scanType = normalizeScanType(service);
    const bodyPart = normalizeBodyPart(service, scanType);
    const contrast = ['CT Scan', 'MRI Scan'].includes(scanType) ? normalizeContrast(service) : null;
    const turnaround = service?.report_turnaround?.max || service?.report_turnaround?.min || 24;
    const prepList = service?.preparation
        ? String(service.preparation).split(/\r?\n|;\s*/).map((s) => s.trim()).filter(Boolean)
        : [];
    const reqList = Array.isArray(service?.requirements) ? service.requirements.filter(Boolean) : [];
    const code = Array.isArray(service?.codes) && service.codes[0]?.code ? String(service.codes[0].code) : null;

    return {
        serviceId: String(service.id || service._id),
        name: String(service.name || `${scanType}${bodyPart ? ` - ${bodyPart}` : ''}`),
        scanType,
        bodyPart,
        price: Number(service.price || 0),
        duration: Number(service.duration || 30) || 30,
        turnaroundHours: Number(turnaround) || 24,
        contrast,
        category: service.category === 'tests' ? 'Tests' : 'Scans',
        ...(service.description ? { description: String(service.description) } : {}),
        ...(service.uses ? { uses: String(service.uses) } : {}),
        code,
        ...(prepList.length || reqList.length ? { preparation: [...new Set([...prepList, ...reqList])] } : {}),
    };
}

function slotsFromHours(hours, duration, from, days, bookedAppointments = []) {
    const now = new Date();
    const today = lagosYmd(now);
    const nowMin = lagosMinutes(now);
    const len = Math.max(15, Number(duration) || 30);
    const count = Math.min(Math.max(1, Number(days) || 14), POLICY.bookAheadDays);

    const bookedByDate = new Map();
    for (const appt of bookedAppointments) {
        if (!appt?.appointment_date || ['cancelled', 'rejected'].includes(appt.status)) continue;
        const ymd = lagosYmd(new Date(appt.appointment_date));
        const min = toMinutes(appt.start_time);
        if (!Number.isFinite(min)) continue;
        if (!bookedByDate.has(ymd)) bookedByDate.set(ymd, new Set());
        bookedByDate.get(ymd).add(min);
    }

    const out = [];
    for (let i = 0; i < count; i++) {
        const date = addDays(from, i);
        if (date < today) continue;
        const wh = hours.find((h) => h.day === dayOfWeek(date));
        const times = [];
        if (wh) {
            const start = toMinutes(wh.open);
            const end = toMinutes(wh.close);
            const taken = bookedByDate.get(date);
            for (let m = start; m + len <= end; m += 30) {
                if (date === today && m < nowMin + POLICY.sameDayCutoffMinutes) continue;
                if (taken && taken.has(m)) continue;
                times.push(fmt12(m));
            }
        }
        out.push({ date, times, closed: null });
    }
    return out;
}

function firstFreeSlot(hours, duration, bookedAppointments = []) {
    const today = lagosYmd();
    const days = slotsFromHours(hours, duration, today, 14, bookedAppointments);
    for (const d of days) {
        if (d.times.length) return { date: d.date, time: d.times[0] };
    }
    return null;
}

function matchService(services, scanType, bodyPart, contrast) {
    const same = services.filter((s) => norm(s.scanType) === norm(scanType));
    const want = contrast && contrast !== 'Not Specified' ? contrast : null;
    const fits = (s) => (want ? !s.contrast || s.contrast === want : true);
    const rank = (s) => (want ? (s.contrast === want ? 0 : 1) : s.contrast === 'With Contrast' ? 1 : 0);
    const pick = (list) => list.filter(fits).sort((a, b) => rank(a) - rank(b) || a.price - b.price)[0];
    return pick(same.filter((s) => s.bodyPart && norm(s.bodyPart) === norm(bodyPart))) ||
        pick(same.filter((s) => !s.bodyPart)) ||
        null;
}

function matchVisit(services, ask) {
    const parts = (ask.bodyParts || []).filter(Boolean);
    if (!ask.scanType || !parts.length) return null;
    const lines = [];
    for (const part of parts) {
        const svc = matchService(services, ask.scanType, part, ask.contrast);
        if (!svc) return null;
        lines.push({ bodyPart: part, service: svc });
    }
    return {
        lines,
        total: lines.reduce((sum, l) => sum + l.service.price, 0),
        duration: lines.reduce((sum, l) => sum + l.service.duration, 0),
    };
}

function mapProviderToCentre(provider, rawServices = [], rawReviews = [], options = {}) {
    const hours = mapWorkingHours(provider.working_hours);
    const services = rawServices.filter((s) => s && s.is_available !== false).map(mapService);
    const addr = provider.address || {};
    const area = String(addr.city || addr.street || addr.state || 'Lagos').trim();
    const city = String(addr.city || addr.state || 'Lagos').trim();
    const state = String(addr.state || 'Lagos').trim();

    const reviews = rawReviews.map((r) => ({
        id: String(r.id || r._id),
        author: r.patient_name || 'ResQ Patient',
        rating: Number(r.rating || 5),
        text: String(r.comment || ''),
        at: new Date(r.created_at || Date.now()).toISOString(),
        helpful: Array.isArray(r.likes) ? r.likes.length : 0,
        helpfulByMe: Boolean(options.currentUserId && Array.isArray(r.likes) && r.likes.includes(options.currentUserId)),
        mine: Boolean(options.currentUserId && r.patient_id === options.currentUserId),
    }));

    const ratingsCount = Number(provider.ratings?.count || reviews.length || 0);
    const ratingsAvg = Number(provider.ratings?.average || (reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0));

    const booked = options.bookedAppointments || [];
    const nextSlot = options.skipNextSlot ? undefined : firstFreeSlot(hours, services[0]?.duration || 30, booked);
    const centreCoords = resolveCoords(`${area} ${city} ${state}`);
    const distanceKm = options.fromCoords && centreCoords ? kmDistance(options.fromCoords, centreCoords) : null;

    return {
        providerId: String(provider.id),
        name: String(provider.provider_name || 'Diagnostic Centre'),
        address: {
            ...(addr.street ? { street: String(addr.street) } : {}),
            area,
            city,
            state,
            country: String(addr.country || 'Nigeria'),
        },
        ...(provider.work_phone ? { phone: String(provider.work_phone) } : {}),
        rating: ratingsCount > 0 ? { average: Math.round(ratingsAvg * 10) / 10, count: ratingsCount } : null,
        instantBooking: provider.auto_confirm_appointments !== false,
        confirmWithinHours: provider.auto_confirm_appointments !== false ? null : 24,
        hours,
        ...(provider.policy ? { bookingPolicy: String(provider.policy) } : {}),
        ...(provider.about ? { about: String(provider.about) } : {}),
        ...(provider.work_email ? { email: String(provider.work_email) } : {}),
        images: {
            cover: provider.banner_image_url || (Array.isArray(provider.gallery_image_urls) ? provider.gallery_image_urls[0] : null) || null,
            logo: provider.logo_image_url || null,
            gallery: Array.isArray(provider.gallery_image_urls) ? provider.gallery_image_urls.filter(Boolean) : [],
        },
        ...(provider.social_links ? { social: provider.social_links } : {}),
        ...(Array.isArray(provider.accreditations) && provider.accreditations.length
            ? {
                  accreditations: provider.accreditations.map((a) => ({
                      name: a.name,
                      ...(a.issuing_body ? { issuer: a.issuing_body } : {}),
                      ...(a.year ? { year: String(a.year) } : {}),
                  })),
              }
            : {}),
        reviews,
        services,
        ...(nextSlot !== undefined ? { nextSlot } : {}),
        distanceKm,
        closures: [],
        atCentreCharges: [],
    };
}

function understandSearchQuery(q, centres = []) {
    const raw = String(q || '').toLowerCase().trim().replace(/x\s?ray/g, 'x-ray');
    if (!raw) return { rest: '' };

    const codeMatch = /\b(\d{5})\b/.exec(raw);
    if (codeMatch) {
        const code = codeMatch[1];
        for (const c of centres) {
            const svc = c.services.find((s) => s.code === code);
            if (svc) {
                return { scanType: svc.scanType, bodyPart: svc.bodyPart || undefined, contrast: svc.contrast || undefined, code, rest: '' };
            }
        }
    }

    const centreHit = centres.find((c) => norm(c.name).includes(raw) || raw.includes(norm(c.name)));
    const contrast = /without contrast|no contrast|plain/.test(raw)
        ? 'Without Contrast'
        : /with contrast|contrast/.test(raw)
            ? 'With Contrast'
            : undefined;

    const synHit = SYNONYMS
        .map((s) => ({
            s,
            word: s.words.split(' ').filter((w) => w.length > 2 && raw.includes(w)).sort((a, b) => b.length - a.length)[0],
        }))
        .filter((x) => x.word)
        .sort((a, b) => b.word.length - a.word.length || Number(Boolean(b.s.bodyPart)) - Number(Boolean(a.s.bodyPart)))[0];

    let scanType = synHit?.s.scanType ||
        Object.keys(PARTS).find((t) => raw.includes(t.toLowerCase().replace(' scan', '')));
    let bodyPart = synHit?.s.bodyPart;
    if (scanType && !bodyPart) {
        bodyPart = (PARTS[scanType] || []).find((p) => raw.includes(p.toLowerCase()));
    }

    return {
        ...(scanType ? { scanType } : {}),
        ...(bodyPart ? { bodyPart } : {}),
        ...(scanType && ['CT Scan', 'MRI Scan'].includes(scanType) && contrast ? { contrast } : {}),
        ...(centreHit ? { centreName: centreHit.name } : {}),
        rest: centreHit ? centreHit.name.toLowerCase() : synHit || scanType ? '' : raw,
    };
}

function buildPortalAccount(user) {
    const pd = user?.personal_details || {};
    const cd = user?.contact_details || {};
    const ld = user?.location_details || {};
    const md = user?.metadata || {};
    const ec = md.emergency_contact || {};
    const nok = md.next_of_kin || {};
    const ns = md.notification_settings || {};
    const profilePicture = user?.profile_picture || { url: '' };

    let firstName = String(pd.first_name || '').trim();
    let lastName = String(pd.last_name || '').trim();
    if (!firstName && !lastName && user?.full_name) {
        const parts = String(user.full_name).trim().split(/\s+/);
        firstName = parts[0] || '';
        lastName = parts.slice(1).join(' ');
    }

    const toContact = (c) => {
        const name = [c?.first_name, c?.last_name].filter(Boolean).join(' ').trim();
        if (!name && !c?.phone_number) return null;
        return {
            name: name || '',
            phone: String(c?.phone_number || ''),
            relationship: String(c?.relationship_to_you || ''),
        };
    };

    const hasAddress = Boolean(ld.area || ld.city || ld.address || ld.state);
    return {
        id: String(user?.id || ''),
        firstName,
        lastName,
        phone: String(user?.phone_number || cd.phone_number || ''),
        ...(user?.email ? { email: String(user.email) } : {}),
        ...(pd.date_of_birth ? { dob: String(pd.date_of_birth) } : {}),
        ...(pd.gender === 'Male' || pd.gender === 'Female' ? { sex: pd.gender } : {}),
        ...(hasAddress
            ? {
                  address: {
                      ...(ld.address ? { street: String(ld.address) } : {}),
                      area: String(ld.area || ld.city || ld.address || ''),
                      city: String(ld.city || ld.area || ''),
                      state: String(ld.state || 'Lagos'),
                      country: String(ld.country || 'NG'),
                  },
              }
            : { address: null }),
        photoUrl: profilePicture.url || null,
        emailVerified: Boolean(user?.email_verified),
        hasPassword: Boolean(user?.password),
        notifications: {
            reminders: ns.reminders !== false,
            whatsapp: Boolean(ns.sms),
            email: ns.email !== false,
            push: ns.push !== false,
            offers: Boolean(ns.offers),
            offersAt: ns.offersAt || null,
        },
        emergencyContact: toContact(ec),
        nextOfKin: toContact(nok),
        sameAsEmergency: Boolean(md.same_as_emergency_contact),
        people: Array.isArray(md.portal_people) ? md.portal_people : [],
        places: Array.isArray(md.portal_places) ? md.portal_places : [],
        savedCentres: Array.isArray(md.saved_centres) ? md.saved_centres : [],
        centreNumbers: md.centre_numbers && typeof md.centre_numbers === 'object' ? md.centre_numbers : {},
        twoStep: md.two_step && typeof md.two_step === 'object' ? md.two_step : null,
    };
}

function transactionFee(amount) {
    const raw = Math.round((Number(amount || 0) * POLICY.transactionFee.percent) / 100 + POLICY.transactionFee.flat);
    return POLICY.transactionFee.cap != null ? Math.min(raw, POLICY.transactionFee.cap) : raw;
}

function mapAppointmentStatus(appt) {
    const status = String(appt?.status || 'pending');
    const paid = appt?.payment?.status === 'completed';
    if (status === 'pending') return 'requested';
    if (status === 'confirmed' || status === 'scheduled') return paid ? 'paid' : 'accepted';
    if (status === 'in-progress') return 'checked_in';
    if (status === 'completed' || status === 'report-processing') return 'scanned';
    if (status === 'report-ready' || status === 'report-delivered') return 'report_ready';
    if (status === 'cancelled') return 'cancelled_by_person';
    if (status === 'rejected') return 'declined';
    if (status === 'no-show') return 'no_show';
    return 'requested';
}

function mapAppointmentToBooking(appt, provider, service, patientUser) {
    const fd = appt.formData || {};
    const state = mapAppointmentStatus(appt);
    const amount = Number(fd.facilityPrice || fd.price || fd.amount || service?.price || appt.payment?.amount || 0);
    const fee = amount > 0 ? transactionFee(amount) : 0;
    const paid = appt.payment?.status === 'completed';

    const rawName = String(fd.patientName || patientUser?.full_name || 'Patient').trim();
    const [firstName = 'Patient', ...lastParts] = rawName.split(/\s+/);
    const lastName = lastParts.join(' ') || '-';

    const scanType = service ? normalizeScanType(service) : String(fd.scanType || 'Ultrasound');
    const bodyPart = service ? normalizeBodyPart(service, scanType) : String(fd.bodyPart || '');
    const slotDate = appt.appointment_date ? lagosYmd(new Date(appt.appointment_date)) : lagosYmd();
    const startMin = toMinutes(appt.start_time || '09:00 AM');
    const slotTime = Number.isFinite(startMin) ? fmt12(startMin) : String(appt.start_time || '9:00 AM');

    const centreObj = provider
        ? {
              providerId: String(provider.id),
              name: String(provider.provider_name || fd.facilityName || 'Diagnostic Centre'),
              address: {
                  ...(provider.address?.street ? { street: provider.address.street } : {}),
                  area: String(provider.address?.city || provider.address?.street || 'Lagos'),
                  city: String(provider.address?.city || 'Lagos'),
                  state: String(provider.address?.state || 'Lagos'),
                  country: String(provider.address?.country || 'Nigeria'),
              },
              ...(provider.work_phone ? { phone: provider.work_phone } : {}),
              instantBooking: provider.auto_confirm_appointments !== false,
              confirmWithinHours: provider.auto_confirm_appointments !== false ? null : 24,
          }
        : null;

    const events = Array.isArray(appt.tracking) && appt.tracking.length
        ? appt.tracking.map((t) => ({
              type: state,
              at: new Date(t.timestamp || appt.created_at || Date.now()).toISOString(),
              by: t.updatedBy === 'provider' ? 'centre' : 'resq',
              ...(t.note ? { note: t.note } : {}),
          }))
        : [{ type: state, at: new Date(appt.created_at || Date.now()).toISOString(), by: 'person' }];

    return {
        id: String(appt.id),
        reference: String(fd.identificationNumber || appt.id).toUpperCase(),
        state,
        source: fd.bookedByClinician || appt.referralId || fd.referralId ? 'referral' : 'search',
        ...(appt.referralId || fd.referralId
            ? { referral: { id: String(appt.referralId || fd.referralId), doctorName: fd.clinicianName || 'Clinician' } }
            : {}),
        person: {
            firstName,
            lastName,
            dob: String(fd.patientDOB || patientUser?.personal_details?.date_of_birth || '1990-01-01'),
            sex: fd.patientGender === 'Male' || fd.patientGender === 'Female' ? fd.patientGender : 'Female',
            ...(fd.patientPhone || patientUser?.phone_number ? { phone: fd.patientPhone || patientUser.phone_number } : {}),
            ...(fd.patientEmail || patientUser?.email ? { email: fd.patientEmail || patientUser.email } : {}),
        },
        centre: centreObj,
        scan: {
            scanType,
            bodyParts: bodyPart ? [bodyPart] : [String(fd.serviceName || service?.name || scanType)],
            ...(service ? { contrast: normalizeContrast(service) || undefined } : {}),
        },
        services: [
            {
                serviceId: String(appt.service_id || service?.id || 'svc'),
                bodyPart: bodyPart || null,
                name: String(fd.serviceName || service?.name || scanType),
                price: amount,
            },
        ],
        slot: { date: slotDate, time: slotTime },
        centreLocked: Boolean(fd.bookedByClinician),
        money: {
            serviceTotal: amount,
            transactionFee: fee,
            discount: 0,
            amountDue: amount + fee,
            payment: paid ? 'paid' : appt.payment?.status === 'failed' ? 'failed' : 'none',
            paid: paid
                ? {
                      at: new Date(appt.payment?.paidAt || appt.updated_at || Date.now()).toISOString(),
                      reference: String(appt.payment?.paystackReference || `PSK-${appt.id}`),
                      amount: Number(appt.payment?.amount || amount + fee),
                      method: 'card',
                      source: appt.payment?.method || 'Paystack',
                  }
                : null,
        },
        freeReschedulesLeft: POLICY.freeReschedulesInWindow,
        createdAt: new Date(appt.created_at || Date.now()).toISOString(),
        events,
        ...(appt.notes || fd.comments ? { note: String(appt.notes || fd.comments) } : {}),
    };
}

function findPlacesQuery(text, nearCoords, extraAreas = []) {
    const q = norm(text);
    if (q.length < 2) return [];
    const seen = new Set();
    const all = [
        ...PLACE_ROWS.map(([name, detail, lat, lng]) => ({
            id: `pl-${name.toLowerCase().replace(/\W+/g, '-')}-${detail.slice(0, 3).toLowerCase()}`,
            name,
            detail,
            lat,
            lng,
        })),
        ...extraAreas
            .filter(Boolean)
            .map((area) => {
                const coords = resolveCoords(area) || [6.5244, 3.3792];
                return {
                    id: `pl-area-${String(area).toLowerCase().replace(/\W+/g, '-')}`,
                    name: String(area).trim(),
                    detail: 'Nigeria',
                    lat: coords[0],
                    lng: coords[1],
                };
            }),
    ].filter((item) => {
        const key = norm(item.name);
        if (seen.has(key)) return false;
        seen.add(key);
        return `${item.name} ${item.detail}`.toLowerCase().includes(q);
    });

    return all
        .sort((a, b) => {
            const aPref = norm(a.name).startsWith(q) ? 0 : 1;
            const bPref = norm(b.name).startsWith(q) ? 0 : 1;
            if (aPref !== bPref) return aPref - bPref;
            if (nearCoords) {
                return (kmDistance(nearCoords, [a.lat, a.lng]) || 9999) -
                    (kmDistance(nearCoords, [b.lat, b.lng]) || 9999);
            }
            return a.name.localeCompare(b.name);
        })
        .slice(0, 8);
}

module.exports = {
    POLICY,
    PARTS,
    SAFETY_QUESTIONS,
    SYNONYMS,
    SCAN_PHOTOS,
    AREA_GEO,
    lagosYmd,
    addDays,
    toMinutes,
    fmt12,
    resolveCoords,
    kmDistance,
    mapService,
    slotsFromHours,
    matchVisit,
    mapProviderToCentre,
    understandSearchQuery,
    buildPortalAccount,
    mapAppointmentToBooking,
    findPlacesQuery,
};
