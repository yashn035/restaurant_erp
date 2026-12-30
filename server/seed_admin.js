const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Staff = require('./models/staff.model');
const connectDB = require('./config/database');
require('dotenv').config();

const seedAdmin = async () => {
    try {
        await connectDB();

        const email = 'admin@restauranterp.com';
        const password = 'adminpassword123'; // Weak for demo, strong for prod
        const hashedPassword = await bcrypt.hash(password, 10);

        // Check if exists
        let admin = await Staff.findOne({ email });

        if (admin) {
            console.log('Admin already exists.');
        } else {
            admin = new Staff({
                name: 'System Admin',
                role: 'Manager',
                phone: '0000000000',
                email: email,
                password: hashedPassword,
                shift: 'Morning',
                isActive: true
            });
            await admin.save();
            console.log('Admin user created: admin@restauranterp.com');
        }

        process.exit();

    } catch (error) {
        console.error('Seed Error:', error);
        process.exit(1);
    }
};

seedAdmin();
