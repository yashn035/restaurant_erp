const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
    menuItemId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Menu',
        required: true
    },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    quantity: {
        type: Number,
        required: true,
        min: [1, 'Quantity must be at least 1.']
    }
});

const orderSchema = new mongoose.Schema({
    tableNumber: {
        type: String,
        required: [true, 'Table number is required.'],
        trim: true
    },
    items: [orderItemSchema],
    total: {
        type: Number,
        required: true
    },
    status: {
        type: String,
        required: true,
        enum: ['Pending', 'Preparing', 'Completed', 'Cancelled'],
        default: 'Pending'
    },
    // This field distinguishes between staff-placed orders and customer QR app orders
    orderType: {
        type: String,
        required: true,
        enum: ['Staff', 'Customer'],
        default: 'Staff'
    },
    // Captured User Details (for "Customer" orders)
    customerName: { type: String },
    customerPhone: { type: String },
    customerEmail: { type: String },

    // Guest Reference (for authenticated customer orders)
    guestId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Guest'
    },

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

    // Timestamps are crucial for the "Live Timer" feature
    createdAt: {
        type: Date,
        default: Date.now
    }
}, { timestamps: true }); // Automatically adds updatedAt as well

// Performance Indexes for frequent dashboard and worker queries
orderSchema.index({ status: 1 });
orderSchema.index({ createdAt: -1 });
orderSchema.index({ orderType: 1 });

module.exports = mongoose.model('Order', orderSchema);