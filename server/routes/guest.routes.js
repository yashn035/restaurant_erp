const express = require('express');
const router = express.Router();
const guestController = require('../controllers/guest.controller');
const { authMiddleware } = require('../middleware/auth.middleware');

router.post('/register', guestController.register);
router.post('/login', guestController.login);
router.get('/profile', authMiddleware, guestController.getProfile);
router.post('/change-password', authMiddleware, guestController.changePassword);
router.put('/profile', authMiddleware, guestController.updateProfile);
router.post('/request-contact-update', authMiddleware, guestController.requestContactUpdate);
router.post('/verify-contact-update', authMiddleware, guestController.verifyContactUpdate);

router.post('/forgot-password', guestController.forgotPassword);
router.post('/verify-reset-otp', guestController.verifyResetOtp);
router.post('/reset-password', guestController.resetPassword);

module.exports = router;
