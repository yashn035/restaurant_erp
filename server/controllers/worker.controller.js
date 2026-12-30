const Staff = require('../models/staff.model');
const Attendance = require('../models/attendance.model');
const WorkerApplication = require('../models/workerApplication.model');
const nodemailer = require('nodemailer');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { sendApprovalEmail } = require('../services/email.service');
const { getJwtSecret } = require('../middleware/auth.middleware');

// --- Worker Auth ---

exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;
        console.log('👤 [DEBUG] Login attempt:', email);

        // Check for staff
        const staff = await Staff.findOne({ email });
        if (staff) {
            console.log('👤 [DEBUG] Staff found:', staff.email, 'Active:', staff.isActive);
        } else {
            console.log('👤 [DEBUG] Staff not found for:', email);
        }
        if (!staff) {
            return res.status(404).json({ message: 'Worker not found' });
        }

        // Validate password
        const isMatch = await bcrypt.compare(password, staff.password);
        if (!isMatch) {
            return res.status(400).json({ message: 'Invalid credentials' });
        }

        if (!staff.isActive) {
            return res.status(403).json({ message: 'Account is inactive' });
        }

        // Create token
        const token = jwt.sign(
            { id: staff._id, role: staff.role },
            getJwtSecret(),
            { expiresIn: '12h' }
        );

        res.json({
            token,
            user: {
                id: staff._id,
                name: staff.name,
                role: staff.role,
                shift: staff.shift
            }
        });

    } catch (error) {
        console.error('Login Error:', error);
        res.status(500).json({ message: 'Server error: ' + error.message });
    }
};

// --- Attendance ---

exports.checkIn = async (req, res) => {
    try {
        const staffId = req.user.id;
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        // Check if already checked in
        let attendance = await Attendance.findOne({ staffId, date: today });

        if (attendance) {
            return res.status(400).json({ message: 'Already checked in for today' });
        }

        attendance = new Attendance({
            staffId,
            date: today,
            checkInTime: new Date(),
            status: 'Present'
        });

        await attendance.save();
        res.status(201).json(attendance);

    } catch (error) {
        console.error('Check-in Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.checkOut = async (req, res) => {
    try {
        const staffId = req.user.id;
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const attendance = await Attendance.findOne({ staffId, date: today });

        if (!attendance) {
            return res.status(404).json({ message: 'No check-in record found for today' });
        }

        if (attendance.checkOutTime) {
            return res.status(400).json({ message: 'Already checked out' });
        }

        attendance.checkOutTime = new Date();
        await attendance.save();

        res.json(attendance);

    } catch (error) {
        console.error('Check-out Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.getAttendanceHistory = async (req, res) => {
    try {
        const staffId = req.user.id;
        const history = await Attendance.find({ staffId }).sort({ date: -1 }).limit(30);
        res.json(history);
    } catch (error) {
        console.error('History Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.getTodayStatus = async (req, res) => {
    try {
        const staffId = req.user.id;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const attendance = await Attendance.findOne({ staffId, date: today });
        res.json(attendance || null);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
}

exports.getAllAttendance = async (req, res) => {
    try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        // Get all attendance for today
        const attendance = await Attendance.find({ date: today }).populate('staffId', 'name role');
        res.json(attendance);
    } catch (error) {
        console.error('All Attendance Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

// --- Application ---

exports.apply = async (req, res) => {
    try {
        const { name, email, phone, position, experience } = req.body;

        const resumePath = req.files['resume'] ? req.files['resume'][0].path : null;
        const documentPath = req.files['governmentId'] ? req.files['governmentId'][0].path : null;

        const newApplication = new WorkerApplication({
            name,
            email,
            phone,
            position,
            experience,
            resumePath,
            documentPath
        });

        await newApplication.save();

        res.status(201).json({ message: 'Application submitted successfully', applicationId: newApplication._id });

    } catch (error) {
        console.error('Application Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

// --- Admin ---

exports.getPendingApplications = async (req, res) => {
    try {
        const applications = await WorkerApplication.find({ status: 'Pending' }).sort({ createdAt: -1 });
        res.json(applications);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
};

exports.approveApplication = async (req, res) => {
    let application, existingStaff, staffToReturn, newStaff;

    try {
        const { id } = req.params;
        console.log('=== APPROVAL START ===');
        console.log('Application ID:', id);

        // STEP 1: Find Application
        try {
            application = await WorkerApplication.findById(id);
            console.log('Application found:', application ? 'YES' : 'NO');
            if (application) {
                console.log('Application data:', JSON.stringify(application, null, 2));
            }
        } catch (err) {
            console.error('STEP 1 ERROR - Finding application:', err);
            return res.status(500).json({ message: 'Error finding application: ' + err.message });
        }

        if (!application) {
            return res.status(404).json({ message: 'Application not found' });
        }

        if (application.status !== 'Pending') {
            return res.status(400).json({ message: 'Application already processed' });
        }

        // STEP 2: Generate Email
        let email;
        try {
            const cleanName = application.name.toLowerCase().replace(/[^a-z0-9]/g, '');
            email = `${cleanName}@restauranterp.com`;
            console.log('Base email generated:', email);

            // Check for duplicates
            let counter = 1;
            while (await Staff.findOne({ email })) {
                email = `${cleanName}${counter}@restauranterp.com`;
                counter++;
            }
            console.log('Final unique email:', email);
        } catch (err) {
            console.error('STEP 2 ERROR - Generating email:', err);
            return res.status(500).json({ message: 'Error generating email: ' + err.message });
        }

        // STEP 3: Hash Password
        let hashedPassword;
        try {
            const defaultPassword = 'password123';
            hashedPassword = await bcrypt.hash(defaultPassword, 10);
            console.log('Password hashed successfully');
        } catch (err) {
            console.error('STEP 3 ERROR - Hashing password:', err);
            return res.status(500).json({ message: 'Error hashing password: ' + err.message });
        }

        // STEP 4: Check for existing staff
        try {
            existingStaff = await Staff.findOne({ email });
            console.log('Existing staff check:', existingStaff ? 'FOUND' : 'NOT FOUND');
        } catch (err) {
            console.error('STEP 4 ERROR - Checking existing staff:', err);
            return res.status(500).json({ message: 'Error checking existing staff: ' + err.message });
        }

        // STEP 5: Create new staff if doesn't exist
        if (!existingStaff) {
            try {
                console.log('Creating new staff with:');
                console.log('- Name:', application.name);
                console.log('- Position:', application.position);
                console.log('- Phone:', application.phone);
                console.log('- Email:', email);

                newStaff = new Staff({
                    name: application.name,
                    role: application.position || 'Waiter',
                    phone: application.phone,
                    email: email,
                    password: hashedPassword,
                    shift: 'Morning',
                    isActive: true
                });

                await newStaff.save();
                console.log('New staff saved with ID:', newStaff._id);
                staffToReturn = newStaff;
            } catch (err) {
                console.error('STEP 5 ERROR - Creating staff:', err);
                console.error('Full error:', JSON.stringify(err, null, 2));
                return res.status(500).json({ message: 'Error creating staff: ' + err.message });
            }
        } else {
            staffToReturn = existingStaff;
            console.log('Using existing staff');
        }

        // STEP 6: Update application status
        try {
            application.status = 'Accepted';
            await application.save();
            console.log('Application status updated to Accepted');
        } catch (err) {
            console.error('STEP 6 ERROR - Updating application:', err);
            return res.status(500).json({ message: 'Error updating application: ' + err.message });
        }

        // STEP 7: Send email (non-blocking)
        let emailInfo = null;
        try {
            emailInfo = await sendApprovalEmail(application.email, application.name, email, 'password123');
            console.log('Email sent successfully');
        } catch (emailErr) {
            console.error('Email sending failed (non-critical):', emailErr.message);
        }

        console.log('=== APPROVAL SUCCESS ===');

        res.json({
            message: existingStaff ? 'Application approved (Staff account already existed)' : 'Application approved and email sent',
            staff: {
                id: staffToReturn._id,
                name: staffToReturn.name,
                email: staffToReturn.email,
                role: staffToReturn.role
            },
            emailPreview: emailInfo ? nodemailer.getTestMessageUrl(emailInfo) : null
        });

    } catch (error) {
        console.error('=== UNEXPECTED ERROR ===');
        console.error('Error:', error);
        console.error('Stack:', error.stack);
        res.status(500).json({
            message: 'Unexpected server error: ' + error.message,
            stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
    }
};

exports.rejectApplication = async (req, res) => {
    try {
        const { id } = req.params;
        const application = await WorkerApplication.findById(id);

        if (!application) {
            return res.status(404).json({ message: 'Application not found' });
        }

        if (application.status !== 'Pending') {
            return res.status(400).json({ message: 'Application already processed' });
        }

        application.status = 'Rejected';
        await application.save();

        res.json({ message: 'Application rejected successfully' });
    } catch (error) {
        console.error('Rejection Error:', error);
        res.status(500).json({ message: 'Server error: ' + error.message });
    }
};

exports.changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;

        // Validate input
        if (!currentPassword || !newPassword) {
            return res.status(400).json({ message: 'Current password and new password are required' });
        }

        // Find worker
        const worker = await Staff.findById(req.user.id);
        if (!worker) {
            return res.status(404).json({ message: 'Worker not found' });
        }

        // Verify current password
        const isMatch = await bcrypt.compare(currentPassword, worker.password);
        if (!isMatch) {
            return res.status(400).json({ message: 'Current password is incorrect' });
        }

        // Check if new password is different
        const isSamePassword = await bcrypt.compare(newPassword, worker.password);
        if (isSamePassword) {
            return res.status(400).json({ message: 'New password must be different from current password' });
        }

        // Hash new password
        const hashedPassword = await bcrypt.hash(newPassword, 10);

        // Update password
        worker.password = hashedPassword;
        await worker.save();

        res.json({ message: 'Password changed successfully' });

    } catch (error) {
        console.error('Change Password Error:', error);
        res.status(500).json({ message: 'Server error' });
    }
};

