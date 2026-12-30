const mongoose = require('mongoose');
const WorkerApplication = require('./models/workerApplication.model');
const connectDB = require('./config/database');

const seedApplications = async () => {
    try {
        await connectDB();

        const applications = [
            { name: 'Alice Walker', email: 'alice@example.com', phone: '555-0101', position: 'Waiter', experience: '2 Years', status: 'Pending' },
            { name: 'Bob Smith', email: 'bob@example.com', phone: '555-0102', position: 'Chef', experience: '5 Years', status: 'Pending' },
            { name: 'Charlie Brown', email: 'charlie@example.com', phone: '555-0103', position: 'Bartender', experience: '1 Year', status: 'Pending' }
        ];

        await WorkerApplication.insertMany(applications);
        console.log('✅ 3 Pending Applications Seeded');
        process.exit();
    } catch (error) {
        console.error('Seeding Error:', error);
        process.exit(1);
    }
};

seedApplications();
