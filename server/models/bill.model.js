const mongoose = require('mongoose');

const billSchema = new mongoose.Schema({
    orderId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Order',
        required: true,
        unique: true // Ensure only one bill per order
    },
    billNumber: {
        type: String,
        required: true,
        unique: true
    },
    items: [{
        name: String,
        quantity: Number,
        price: Number,
        total: Number
    }],
    subTotal: { type: Number, required: true },
    taxes: {
        // Example for GST, can be expanded
        gst: { rate: Number, amount: Number }
    },
    serviceCharge: { type: Number, default: 0 },
    grandTotal: { type: Number, required: true },

    // Payment Information
    paymentMethod: {
        type: String,
        enum: ['Pay Here', 'Pay at Counter', 'Pending'],
        default: 'Pending'
    },
    paymentStatus: {
        type: String,
        enum: ['Pending', 'Completed', 'Failed'],
        default: 'Pending'
    },
    paymentId: { type: String }, // Razorpay payment ID or transaction reference

    billedAt: { type: Date, default: Date.now },
    paidAt: { type: Date }
});

module.exports = mongoose.model('Bill', billSchema);
