const express = require('express');
const router = express.Router();
const reservationController = require('../controllers/reservation.controller');
const { authMiddleware, optionalAuth, requireStaff } = require('../middleware/auth.middleware');

// Public non-PII table status map for guest QR menu & booking picker
router.get('/table-availability', reservationController.getPublicTableAvailability);

router.route('/')
    .get(authMiddleware, requireStaff, reservationController.getReservations)
    .post(optionalAuth, reservationController.createReservation);

router.route('/:id/status')
    .put(authMiddleware, requireStaff, reservationController.updateReservationStatus);

router.route('/:id/checkout')
    .put(authMiddleware, requireStaff, reservationController.checkoutReservation);

module.exports = router;
