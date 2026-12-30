const express = require('express');
const router = express.Router();
const reservationController = require('../controllers/reservation.controller');

const { optionalAuth } = require('../middleware/auth.middleware');

router.route('/')
    .get(reservationController.getReservations)
    .post(optionalAuth, reservationController.createReservation);

router.route('/:id/status')
    .put(reservationController.updateReservationStatus);

router.route('/:id/checkout')
    .put(reservationController.checkoutReservation);

module.exports = router;