const mongoose = require('mongoose');

const guestSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    password: { type: String, required: true },
    phone: { type: String, required: true, trim: true },
    preferences: { type: String, trim: true }, // Optional: "Vegetarian", "Window Seat", etc.
    lastNameUpdate: { type: Date, default: null },
    otp: { type: String },
    otpExpires: { type: Date },
    resetPasswordOtp: { type: String },
    resetPasswordExpires: { type: Date },
    tempUpdateData: { type: Object } // Store pending { email, phone } update
}, { timestamps: true });

module.exports = mongoose.model('Guest', guestSchema);
