const mongoose = require('mongoose');
const Reservation = require('../models/reservation.model');
const Order = require('../models/order.model');
const { startOfDay } = require('date-fns');

const ACTIVE_RESERVATION_STATUSES = ['Pending', 'Confirmed', 'Seated'];
const VALID_RESERVATION_STATUSES = ['Pending', 'Confirmed', 'Seated', 'Checked Out', 'Cancelled', 'No-Show'];
const DEFAULT_DURATION_MINUTES = 90;

function slotsOverlap(startA, durationMinA, startB, durationMinB) {
    const aStart = new Date(startA).getTime();
    const aEnd = aStart + durationMinA * 60 * 1000;
    const bStart = new Date(startB).getTime();
    const bEnd = bStart + durationMinB * 60 * 1000;
    return aStart < bEnd && bStart < aEnd;
}

async function findTableConflict({ tableNumber, reservationTime, durationMinutes, excludeReservationId = null, session = null }) {
    if (!tableNumber) return null;

    const cleanTable = String(tableNumber).trim();
    const dur = Number(durationMinutes) || DEFAULT_DURATION_MINUTES;
    const reqStart = new Date(reservationTime);
    if (Number.isNaN(reqStart.getTime())) {
        return { type: 'invalid_time', message: 'Invalid reservation date/time.' };
    }

    // Check overlapping active reservations on the same table
    const query = {
        tableNumber: cleanTable,
        status: { $in: ACTIVE_RESERVATION_STATUSES }
    };
    if (excludeReservationId) {
        query._id = { $ne: excludeReservationId };
    }

    const candidates = await Reservation.find(query).session(session);
    for (const r of candidates) {
        const otherDur = Number(r.durationMinutes) || DEFAULT_DURATION_MINUTES;
        if (slotsOverlap(reqStart, dur, r.reservationTime, otherDur)) {
            return {
                type: 'reservation',
                conflictId: r._id,
                message: `Table ${cleanTable} is already reserved (${r.status}) from ${new Date(r.reservationTime).toISOString()} for ${otherDur} minutes.`
            };
        }
    }

    // Prevent booking a table currently occupied by an active dine-in order if slot overlaps now
    const now = Date.now();
    if (slotsOverlap(reqStart, dur, now, DEFAULT_DURATION_MINUTES)) {
        const activeOrder = await Order.findOne({
            tableNumber: cleanTable,
            status: { $in: ['Pending', 'Preparing'] }
        }).session(session);
        if (activeOrder) {
            return {
                type: 'order',
                conflictId: activeOrder._id,
                message: `Table ${cleanTable} is currently occupied by an active order (${activeOrder.status}).`
            };
        }
    }

    return null;
}

// Public non-PII table status map (returns only status strings, never guest/order details)
exports.getPublicTableAvailability = async (req, res) => {
    try {
        const normalizeTable = (t) => {
            if (!t) return '';
            const s = t.toString().replace(/[-\s]/g, '').toUpperCase();
            return /^\d+$/.test(s) ? `T${s}` : s;
        };

        const statuses = {};
        for (let i = 1; i <= 20; i++) {
            statuses[`T${i}`] = 'Available';
        }

        const [seatedReservations, activeOrders] = await Promise.all([
            Reservation.find({ status: 'Seated', tableNumber: { $ne: null } }).select('tableNumber -_id').lean(),
            Order.find({ status: { $in: ['Pending', 'Preparing'] } }).select('tableNumber -_id').lean(),
        ]);

        seatedReservations.forEach((r) => {
            const key = normalizeTable(r.tableNumber);
            if (key) statuses[key] = 'Seated';
        });
        activeOrders.forEach((o) => {
            const key = normalizeTable(o.tableNumber);
            if (key) statuses[key] = 'Order Active';
        });

        res.status(200).json({ tables: statuses });
    } catch (error) {
        res.status(500).json({ message: 'Error fetching table availability' });
    }
};

// Get all reservations from today onwards PLUS any that are currently Seated
exports.getReservations = async (req, res) => {
    try {
        const today = startOfDay(new Date());
        const reservations = await Reservation.find({
            $or: [
                { reservationTime: { $gte: today } },
                { status: 'Seated' }
            ]
        }).sort({ reservationTime: 1 });
        res.status(200).json(reservations);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching reservations', error: error.message });
    }
};

// Create a new reservation (checks double-booking if tableNumber is supplied)
exports.createReservation = async (req, res) => {
    const session = await mongoose.startSession();
    try {
        const { customerName, phone, partySize, reservationTime, durationMinutes, tableNumber, notes, email } = req.body;

        const parsedDate = new Date(reservationTime);
        if (!reservationTime || Number.isNaN(parsedDate.getTime())) {
            return res.status(400).json({ message: 'A valid reservationTime is required.' });
        }

        const dur = durationMinutes !== undefined ? Number(durationMinutes) : DEFAULT_DURATION_MINUTES;
        if (!Number.isFinite(dur) || dur < 15 || dur > 480) {
            return res.status(400).json({ message: 'durationMinutes must be between 15 and 480.' });
        }

        session.startTransaction();

        if (tableNumber && String(tableNumber).trim()) {
            const conflict = await findTableConflict({
                tableNumber,
                reservationTime: parsedDate,
                durationMinutes: dur,
                session
            });
            if (conflict) {
                await session.abortTransaction();
                session.endSession();
                return res.status(409).json({ message: conflict.message, conflictType: conflict.type, conflictId: conflict.conflictId });
            }
        }

        const reservationData = {
            customerName,
            phone,
            partySize,
            reservationTime: parsedDate,
            durationMinutes: dur,
            tableNumber: tableNumber ? String(tableNumber).trim() : null,
            notes,
            email
        };

        if (req.user && req.user.id) {
            reservationData.userId = req.user.id;
        }

        const newReservation = new Reservation(reservationData);
        const savedReservation = await newReservation.save({ session });

        await session.commitTransaction();
        session.endSession();
        res.status(201).json(savedReservation);
    } catch (error) {
        try { await session.abortTransaction(); } catch (_) {}
        session.endSession();
        const status = error.name === 'ValidationError' || error.name === 'CastError' ? 400 : 409;
        res.status(status).json({ message: 'Error creating reservation', error: error.message });
    }
};

// Update a reservation's status / table (prevents overlapping double-bookings)
exports.updateReservationStatus = async (req, res) => {
    const session = await mongoose.startSession();
    try {
        const { status, tableNumber, reservationTime, durationMinutes } = req.body;
        if (status && !VALID_RESERVATION_STATUSES.includes(status)) {
            return res.status(400).json({ message: `Invalid status. Must be one of: ${VALID_RESERVATION_STATUSES.join(', ')}` });
        }

        session.startTransaction();

        const reservation = await Reservation.findById(req.params.id).session(session);
        if (!reservation) {
            await session.abortTransaction();
            session.endSession();
            return res.status(404).json({ message: 'Reservation not found' });
        }

        const nextStatus = status || reservation.status;
        const nextTable = tableNumber !== undefined ? (tableNumber ? String(tableNumber).trim() : null) : reservation.tableNumber;
        const nextTime = reservationTime ? new Date(reservationTime) : reservation.reservationTime;
        const nextDuration = durationMinutes !== undefined ? Number(durationMinutes) : (reservation.durationMinutes || DEFAULT_DURATION_MINUTES);

        if (Number.isNaN(nextTime.getTime())) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({ message: 'Invalid reservationTime.' });
        }

        if (ACTIVE_RESERVATION_STATUSES.includes(nextStatus) && nextTable) {
            const conflict = await findTableConflict({
                tableNumber: nextTable,
                reservationTime: nextTime,
                durationMinutes: nextDuration,
                excludeReservationId: reservation._id,
                session
            });
            if (conflict) {
                await session.abortTransaction();
                session.endSession();
                return res.status(409).json({
                    message: conflict.message,
                    conflictType: conflict.type,
                    conflictId: conflict.conflictId
                });
            }
        }

        reservation.status = nextStatus;
        reservation.tableNumber = nextStatus === 'Checked Out' || nextStatus === 'Cancelled' ? null : nextTable;
        reservation.reservationTime = nextTime;
        reservation.durationMinutes = nextDuration;

        const updatedReservation = await reservation.save({ session });
        await session.commitTransaction();
        session.endSession();
        res.status(200).json(updatedReservation);
    } catch (error) {
        try { await session.abortTransaction(); } catch (_) {}
        session.endSession();
        const code = error.name === 'ValidationError' || error.name === 'CastError' ? 400 : 409;
        res.status(code).json({ message: 'Error updating reservation status', error: error.message });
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
