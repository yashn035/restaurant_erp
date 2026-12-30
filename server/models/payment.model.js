const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
    orderId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Order',
        required: true
    },
    billId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Bill'
    },
    amount: {
        type: Number,
        required: true
    },
    paymentMethod: {
        type: String,
        enum: ['Pay Here', 'Pay at Counter'],
        required: true
    },
    paymentGateway: {
        type: String,
        enum: ['Razorpay', 'Cash', 'Card'],
        default: 'Cash'
    },
    status: {
        type: String,
        enum: ['Pending', 'Completed', 'Failed', 'Refunded'],
        default: 'Pending'
    },
    // Razorpay specific fields
    razorpayOrderId: { type: String },
    razorpayPaymentId: { type: String },
    razorpaySignature: { type: String },

    // Additional metadata
    metadata: {
        type: Map,
        of: String
    },

    paidAt: { type: Date },
    failureReason: { type: String }
}, { timestamps: true });

module.exports = mongoose.model('Payment', paymentSchema);
