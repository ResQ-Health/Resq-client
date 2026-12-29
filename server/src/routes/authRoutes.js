// Authentication routes
const express = require('express');
const router = express.Router();

// Import controllers
const authController = require('../controllers/authController');
const handoffAuthController = require('../controllers/handoffAuthController');
const portalController = require('../controllers/portalController');
const { validateRegister, validateLogin, validateOtpVerification, validateResendOtp, validateOAuthLogin, validateForgotPassword, validateResetPassword } = require('../middleware/validation');
const { protect, adminOnly, patientOnly, patientOrClinician } = require('../middleware/auth');
const { upload, compressAndUpload } = require('../controllers/authController');

// Add a basic test endpoint
router.get('/test', (req, res) => {
    res.json({
        success: true,
        message: 'Auth routes working'
    });
});

// Routes
router.post('/register', validateRegister, authController.registerUser);
router.post('/login', validateLogin, authController.loginUser);
router.post('/provider/login', validateLogin, authController.loginProvider);
router.post('/clinician/login', validateLogin, authController.loginProvider);
router.post('/handoff/create', protect, authController.createHandoffToken);
router.post('/handoff/exchange', authController.exchangeHandoffToken);
router.post('/oauth/login', validateOAuthLogin, authController.socialOAuthLogin);
router.post('/verify-otp', validateOtpVerification, authController.verifyOTP);
router.post('/resend-otp', validateResendOtp, authController.resendOTP);
router.post('/phone-otp/request', protect, authController.requestPhoneVerification);
router.post('/phone-otp/verify', protect, authController.verifyPhoneVerification);
router.post('/forgot-password', validateForgotPassword, authController.forgotPassword);
router.post('/reset-password', validateResetPassword, authController.resetPassword);
router.post('/change-password', protect, patientOrClinician, authController.changePassword);

// Landing page OTP & rate-limited login routes (handoff uses /handoff/create and /handoff/exchange above)
router.post('/otp/send', handoffAuthController.sendPortalOtp);
router.post('/otp/verify', handoffAuthController.verifyPortalOtp);
router.post('/otp/complete-setup', handoffAuthController.completePortalSetup);
router.post('/otp/reset-password', handoffAuthController.resetPortalPassword);
router.post('/portal-login', handoffAuthController.portalPasswordLogin);

// User Profile & Preferences
// Get user profile with favorite providers (root route)
router.get('/', protect, patientOrClinician, authController.getUserProfile);
router.get('/me', protect, patientOrClinician, authController.getUserProfile);
router.put('/me', protect, patientOrClinician, upload.single('profile_picture'), authController.handleMulterError, compressAndUpload, authController.updateUserProfile);
router.delete('/me', protect, patientOrClinician, authController.deleteAccount);

// Patient portal account management (/auth/me/*)
router.get('/me/sessions', protect, patientOrClinician, portalController.getSessions);
router.delete('/me/sessions/:sessionId', protect, patientOrClinician, portalController.deleteSession);
router.get('/me/changes', protect, patientOrClinician, portalController.getAccountChanges);
router.post('/me/places', protect, patientOrClinician, portalController.addSavedPlace);
router.delete('/me/places/:placeId', protect, patientOrClinician, portalController.deleteSavedPlace);
router.post('/me/people', protect, patientOrClinician, portalController.addSavedPerson);
router.put('/me/people/:personId', protect, patientOrClinician, portalController.updateSavedPerson);
router.delete('/me/people/:personId', protect, patientOrClinician, portalController.deleteSavedPerson);
router.post('/me/centres/:providerId', protect, patientOrClinician, portalController.toggleSavedCentre);
router.delete('/me/centres/:providerId', protect, patientOrClinician, portalController.toggleSavedCentre);
router.put('/me/photo', protect, patientOrClinician, portalController.updatePhoto);
router.delete('/me/photo', protect, patientOrClinician, portalController.updatePhoto);
router.post('/me/password', protect, patientOrClinician, portalController.updatePortalPassword);
router.post('/me/contact/code', protect, patientOrClinician, portalController.requestContactCode);
router.post('/me/contact/verify', protect, patientOrClinician, portalController.verifyContactCode);
router.post('/me/two-step', protect, patientOrClinician, portalController.updateTwoStep);

// Admin management routes
router.put('/assign-admin', protect, adminOnly, authController.assignAdminPrivileges);
router.put('/remove-admin', protect, adminOnly, authController.removeAdminPrivileges);
router.get('/users', protect, adminOnly, authController.getAllUsers);

// Favorite providers routes
router.post('/favorites/providers/toggle', protect, patientOnly, authController.toggleFavoriteProvider);
router.get('/favorites/providers', protect, patientOnly, authController.getFavoriteProviders);
router.get('/favorites/providers/:providerId/status', protect, patientOnly, authController.getFavoriteProviderStatus);

// Logout route
router.post('/logout', protect, authController.logoutUser);

module.exports = router; 