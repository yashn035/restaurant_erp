const mongoose = require('mongoose');

const staffSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    role: { type: String, required: true }, // Removed enum for debugging to allow flexible roles
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, unique: true, sparse: true }, // Added email for login
    password: { type: String }, // Added password for login
    shift: { type: String, required: true, enum: ['Morning', 'Evening', 'Night'] },
    isActive: { type: Boolean, default: true }
}, { timestamps: true });

module.exports = mongoose.model('Staff', staffSchema);
