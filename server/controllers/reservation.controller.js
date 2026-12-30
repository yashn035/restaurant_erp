const Reservation = require('../models/reservation.model');
const { startOfDay } = require('date-fns');

// Get all reservations from today onwards PLUS any that are currently Seated (regardless of date)
exports.getReservations = async (req, res) => {
    try {
        const today = startOfDay(new Date());
        const reservations = await Reservation.find({
            $or: [
                { reservationTime: { $gte: today } },   // today + future
                { status: 'Seated' }                     // currently seated (any date)
            ]
        }).sort({ reservationTime: 1 });
        res.status(200).json(reservations);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching reservations', error: error.message });
    }
};

// Create a new reservation
exports.createReservation = async (req, res) => {
    try {
        const { customerName, phone, partySize, reservationTime, notes, email } = req.body;

        const reservationData = {
            customerName,
            phone,
            partySize,
            reservationTime,
            notes,
            email
        };

        if (req.user) {
            reservationData.userId = req.user.id;
        }

        const newReservation = new Reservation(reservationData);
        const savedReservation = await newReservation.save();
        res.status(201).json(savedReservation);
    } catch (error) {
        res.status(400).json({ message: 'Error creating reservation', error: error.message });
    }
};

// Update a reservation's status (e.g., to 'Confirmed' or 'Seated')
exports.updateReservationStatus = async (req, res) => {
    try {
        const { status, tableNumber } = req.body;
        const updateData = { status };
        if (tableNumber) updateData.tableNumber = tableNumber;

        const updatedReservation = await Reservation.findByIdAndUpdate(req.params.id, updateData, { new: true, runValidators: true });
        if (!updatedReservation) return res.status(404).json({ message: 'Reservation not found' });
        res.status(200).json(updatedReservation);
    } catch (error) {
        res.status(400).json({ message: 'Error updating reservation status', error: error.message });
    }
};

// Guest Checkout - sets status to 'Checked Out' and clears the table
exports.checkoutReservation = async (req, res) => {
    try {
        const updatedReservation = await Reservation.findByIdAndUpdate(
            req.params.id,
            { status: 'Checked Out', tableNumber: null },
            { new: true, runValidators: true }
        );
        if (!updatedReservation) return res.status(404).json({ message: 'Reservation not found' });
        res.status(200).json(updatedReservation);
    } catch (error) {
        res.status(400).json({ message: 'Error checking out reservation', error: error.message });
    }
};