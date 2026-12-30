const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Guest',
        required: false // Allow anonymous or guest reviews
    },
    menuItem: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Menu',
        required: false // Required for item reviews
    },
    order: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Order',
        required: false // Required for verified purchase reviews
    },
    rating: {
        type: Number,
        required: true,
        min: 1,
        max: 5
    },
    comment: {
        type: String,
        trim: true
    },
    parameters: {
        food: { type: Number, min: 1, max: 5 },
        service: { type: Number, min: 1, max: 5 },
        ambiance: { type: Number, min: 1, max: 5 },
        valueForMoney: { type: Number, min: 1, max: 5 }
    },
    type: {
        type: String,
        enum: ['restaurant', 'item'],
        default: 'restaurant'
    },
    isVisible: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

// Index for faster queries
reviewSchema.index({ menuItem: 1, type: 1 });
reviewSchema.index({ type: 1, createdAt: -1 });

module.exports = mongoose.model('Review', reviewSchema);
