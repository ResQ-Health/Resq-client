const express = require('express');
const router = express.Router();

const portalController = require('../controllers/portalController');
const { protect, optionalAuth } = require('../middleware/auth');

// Rules, catalog, and discovery (public)
router.get('/policy', portalController.getPolicy);
router.get('/catalog', portalController.getCatalog);
router.get('/places', portalController.searchPlaces);
router.get('/places/reverse', portalController.reversePlace);

// Centres & slots (public / optional auth)
router.get('/centres', optionalAuth, portalController.listCentres);
router.get('/centres/:id', optionalAuth, portalController.getCentreById);
router.get('/centres/:id/slots', portalController.getCentreSlots);
router.post('/centres/:id/reviews/:reviewId/helpful', protect, portalController.toggleReviewHelpful);

// Patient portal bookings (auth or guest token)
router.get('/bookings', optionalAuth, portalController.listBookings);
router.get('/bookings/:id', optionalAuth, portalController.getBookingById);
router.post('/bookings', optionalAuth, portalController.createBooking);
router.post('/bookings/:id/cancel', protect, portalController.cancelBooking);

// Notifications (auth)
router.get('/notices', protect, portalController.listNotices);
router.post('/notices/read', protect, portalController.markNoticesRead);

// Support requests (auth)
router.get('/support', protect, portalController.listSupportCases);
router.post('/support', protect, portalController.createSupportCase);
router.get('/support/:id', protect, portalController.getSupportCase);
router.post('/support/:id/messages', protect, portalController.addSupportMessage);
router.post('/support/:id/reopen', protect, portalController.reopenSupportCase);
router.post('/support/:id/rate', protect, portalController.rateSupportCase);

// Doctor callback requests (public or auth)
router.post('/consults/callback', optionalAuth, portalController.createConsultCallback);
router.get('/consults', protect, portalController.listConsults);
router.get('/consults/:id', optionalAuth, portalController.getConsultById);

// Product analytics & client error telemetry (public, non-blocking)
router.post('/events', (req, res) => res.status(200).json({ success: true }));
router.post('/telemetry/errors', (req, res) => res.status(200).json({ success: true }));

module.exports = router;
