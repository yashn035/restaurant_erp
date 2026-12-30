const mongoose = require('mongoose');

const reservationSchema = new mongoose.Schema({
    customerName: {
        type: String,
        required: [true, 'Customer name is required.'],
        trim: true
    },
    phone: {
        type: String,
        required: [true, 'Phone number is required.'],
        trim: true
    },
    email: {
        type: String,
        trim: true,
        lowercase: true
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Guest',
        default: null
    },
    tableNumber: {
        type: String,
        trim: true,
        default: null
    },
    partySize: {
        type: Number,
        required: [true, 'Party size is required.'],
        min: [1, 'Party size must be at least 1.']
    },
    reservationTime: {
        type: Date,
        required: [true, 'Reservation date and time are required.']
    },
    durationMinutes: {
        type: Number,
        default: 90,
        min: [15, 'Reservation duration must be at least 15 minutes.'],
        max: [480, 'Reservation duration cannot exceed 8 hours.']
    },
    status: {
        type: String,
        enum: ['Pending', 'Confirmed', 'Seated', 'Checked Out', 'Cancelled', 'No-Show'],
        default: 'Pending'
    },
    notes: {
        type: String,
        trim: true
    }
}, { timestamps: true });

reservationSchema.index({ tableNumber: 1, status: 1, reservationTime: 1 });

module.exports = mongoose.model('Reservation', reservationSchema);
