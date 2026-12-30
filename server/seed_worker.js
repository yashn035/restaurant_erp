const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Staff = require('./models/staff.model');
const connectDB = require('./config/database');
require('dotenv').config();

const seedWorker = async () => {
    try {
        await connectDB();

        const email = 'test@worker.com';
        const password = 'password123';
        const hashedPassword = await bcrypt.hash(password, 10);

        // Check if exists
        let worker = await Staff.findOne({ email });

        if (worker) {
            worker.password = hashedPassword;
            worker.role = 'Waiter'; // Ensure role
            await worker.save();
            console.log('Test worker updated');
        } else {
            worker = new Staff({
                name: 'Test Worker',
                role: 'Waiter',
                phone: '1234567890',
                email: email,
                password: hashedPassword,
                shift: 'Morning',
                isActive: true
            });
            await worker.save();
            console.log('Test worker created');
        }

        console.log(`Email: ${email}`);
        console.log(`Password: ${password}`);
        process.exit();

    } catch (error) {
        console.error('Seed Error:', error);
        process.exit(1);
    }
};

seedWorker();
