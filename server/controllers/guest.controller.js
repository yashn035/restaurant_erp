const Guest = require('../models/guest.model');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const sendEmail = require('../services/email.service');

exports.forgotPassword = async (req, res) => {
    try {
        const { email } = req.body;
        const guest = await Guest.findOne({ email: email.toLowerCase() });

        if (!guest) {
            return res.status(404).json({ message: 'User not found with this email' });
        }

        // Generate OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        guest.resetPasswordOtp = otp;
        guest.resetPasswordExpires = Date.now() + 10 * 60 * 1000; // 10 minutes

        await guest.save();

        // Send Email (Non-blocking, as Render Free Tier blocks SMTP)
        const message = `Your password reset OTP is ${otp}. It is valid for 10 minutes.`;
        sendEmail(guest.email, 'Password Reset OTP', message, `<p>Your password reset OTP is <strong>${otp}</strong>. It is valid for 10 minutes.</p>`)
            .catch(err => console.error('Failed to send email (SMTP likely blocked):', err.message));

        res.status(200).json({ message: 'If the email is registered, a password reset OTP has been sent.' });
    } catch (error) {
        console.error('Forgot Password Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.verifyResetOtp = async (req, res) => {
    try {
        const { email, otp } = req.body;
        const guest = await Guest.findOne({
            email: email.toLowerCase(),
            resetPasswordOtp: otp,
            resetPasswordExpires: { $gt: Date.now() }
        });

        if (!guest) {
            return res.status(400).json({ message: 'Invalid or expired OTP' });
        }

        res.status(200).json({ message: 'OTP verified successfully' });
    } catch (error) {
        console.error('Verify OTP Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.resetPassword = async (req, res) => {
    try {
        const { email, otp, newPassword } = req.body;
        const guest = await Guest.findOne({
            email: email.toLowerCase(),
            resetPasswordOtp: otp,
            resetPasswordExpires: { $gt: Date.now() }
        });

        if (!guest) {
            return res.status(400).json({ message: 'Invalid or expired OTP' });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        guest.password = hashedPassword;
        guest.resetPasswordOtp = undefined;
        guest.resetPasswordExpires = undefined;

        await guest.save();

        res.status(200).json({ message: 'Password reset successfully' });
    } catch (error) {
        console.error('Reset Password Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.register = async (req, res) => {
    try {
        const { name, email, password, phone } = req.body;

        if (await Guest.findOne({ email })) {
            return res.status(400).json({ message: 'Email already exists' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const newGuest = new Guest({ name, email, password: hashedPassword, phone });

        await newGuest.save();

        const token = jwt.sign({
            id: newGuest._id,
            _id: newGuest._id,
            name: newGuest.name,
            email: newGuest.email,
            phone: newGuest.phone
        }, process.env.JWT_SECRET || 'your_jwt_secret_key', { expiresIn: '24h' });

        res.status(201).json({
            token,
            user: { id: newGuest._id, name: newGuest.name, email: newGuest.email, phone: newGuest.phone }
        });

    } catch (error) {
        console.error('Guest Register Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.login = async (req, res) => {
    console.log("Guest Login Request Body:", req.body); // LOGGING
    try {
        const { email, password } = req.body;
        const guest = await Guest.findOne({ email });
        console.log("Guest found:", guest ? "Yes" : "No"); // LOGGING

        if (!guest) {
            console.log("Guest not found for email:", email);
            return res.status(400).json({ message: 'Invalid credentials' });
        }

        const isMatch = await bcrypt.compare(password, guest.password);
        console.log("Password match:", isMatch); // LOGGING

        if (!isMatch) {
            console.log("Password incorrect");
            return res.status(400).json({ message: 'Invalid credentials' });
        }

        const token = jwt.sign({
            id: guest._id,
            _id: guest._id,
            name: guest.name,
            email: guest.email,
            phone: guest.phone
        }, process.env.JWT_SECRET || 'your_jwt_secret_key', { expiresIn: '24h' });

        console.log("Login successful, token generated"); // LOGGING

        res.json({
            token,
            user: { id: guest._id, name: guest.name, email: guest.email, phone: guest.phone }
        });

    } catch (error) {
        console.error('Guest Login Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.getProfile = async (req, res) => {
    try {
        const guest = await Guest.findById(req.user.id).select('-password');
        if (!guest) return res.status(404).json({ message: 'Guest not found' });
        res.json(guest);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
};

exports.changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;

        // Validate input
        if (!currentPassword || !newPassword) {
            return res.status(400).json({ message: 'Current password and new password are required' });
        }

        // Find guest
        const guest = await Guest.findById(req.user.id);
        if (!guest) {
            return res.status(404).json({ message: 'Guest not found' });
        }

        // Verify current password
        const isMatch = await bcrypt.compare(currentPassword, guest.password);
        if (!isMatch) {
            return res.status(400).json({ message: 'Current password is incorrect' });
        }

        // Check if new password is different
        const isSamePassword = await bcrypt.compare(newPassword, guest.password);
        if (isSamePassword) {
            return res.status(400).json({ message: 'New password must be different from current password' });
        }

        // Hash new password
        const hashedPassword = await bcrypt.hash(newPassword, 10);

        // Update password
        guest.password = hashedPassword;
        await guest.save();

        res.json({ message: 'Password changed successfully' });

    } catch (error) {
        console.error('Change Password Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

// Update Profile
// Update Profile (Name Only - Once every 30 days)
exports.updateProfile = async (req, res) => {
    try {
        const { name, email, phone } = req.body;

        const guest = await Guest.findById(req.user.id);
        if (!guest) return res.status(404).json({ message: 'Guest not found' });

        // Check if sensitive fields (email/phone) are attempting to be changed here
        if ((email && email.toLowerCase() !== guest.email) || (phone && phone !== guest.phone)) {
            return res.status(400).json({
                message: 'Email and Phone updates require 2FA verification. Please use the secure update method.',
                requires2FA: true
            });
        }

        if (name && name !== guest.name) {
            // Check Last Name Update restriction (30 days)
            if (guest.lastNameUpdate) {
                const thirtyDaysAgo = new Date();
                thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

                if (guest.lastNameUpdate > thirtyDaysAgo) {
                    const nextUpdateDate = new Date(guest.lastNameUpdate);
                    nextUpdateDate.setDate(nextUpdateDate.getDate() + 30);
                    return res.status(400).json({
                        message: `You can only change your name once every 30 days. Next update available on ${nextUpdateDate.toLocaleDateString()}`
                    });
                }
            }
            guest.name = name;
            guest.lastNameUpdate = new Date();
        }

        await guest.save();

        res.json({
            message: 'Profile updated successfully',
            guest: {
                _id: guest._id,
                name: guest.name,
                email: guest.email,
                phone: guest.phone,
                preferences: guest.preferences,
                lastNameUpdate: guest.lastNameUpdate
            }
        });

    } catch (error) {
        console.error('Update Profile Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

// Request Secure Contact Update (2FA)
exports.requestContactUpdate = async (req, res) => {
    try {
        const { email, phone } = req.body;
        const guest = await Guest.findById(req.user.id);

        if (!guest) return res.status(404).json({ message: 'Guest not found' });

        const updates = {};

        // Check Email uniqueness if changing
        if (email && email.toLowerCase() !== guest.email) {
            const existing = await Guest.findOne({ email: email.toLowerCase() });
            if (existing) return res.status(400).json({ message: 'Email already in use' });
            updates.email = email.toLowerCase();
        }

        // Phone update
        if (phone && phone !== guest.phone) {
            updates.phone = phone;
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ message: 'No changes detected' });
        }

        // Generate OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();

        // Save temp data and OTP
        guest.tempUpdateData = updates;
        guest.otp = otp;
        guest.otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 mins
        await guest.save();

        // Log OTP (In a real app, send via SMS/Email)
        console.log(`[SECURE UPDATE] OTP for ${guest.email}: ${otp}`);

        res.json({ message: 'OTP sent to your registered contact method', otpSent: true });

    } catch (error) {
        console.error('Request Update Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

// Verify Secure Contact Update
exports.verifyContactUpdate = async (req, res) => {
    try {
        const { otp } = req.body;
        const guest = await Guest.findById(req.user.id);

        if (!guest) return res.status(404).json({ message: 'Guest not found' });

        if (!guest.otp || !guest.otpExpires) {
            return res.status(400).json({ message: 'No pending update request found' });
        }

        if (new Date() > guest.otpExpires) {
            return res.status(400).json({ message: 'OTP has expired. Please request a new one.' });
        }

        if (guest.otp !== otp) {
            return res.status(400).json({ message: 'Invalid OTP' });
        }

        // Apply updates
        if (guest.tempUpdateData) {
            if (guest.tempUpdateData.email) guest.email = guest.tempUpdateData.email;
            if (guest.tempUpdateData.phone) guest.phone = guest.tempUpdateData.phone;
        }

        // Clear OTP fields
        guest.otp = undefined;
        guest.otpExpires = undefined;
        guest.tempUpdateData = undefined;

        await guest.save();

        res.json({
            message: 'Contact information updated successfully',
            guest: {
                _id: guest._id,
                name: guest.name,
                email: guest.email,
                phone: guest.phone,
                preferences: guest.preferences
            }
        });

    } catch (error) {
        console.error('Verify Update Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};
