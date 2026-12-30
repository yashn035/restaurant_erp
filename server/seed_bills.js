const mongoose = require('mongoose');
const Bill = require('./models/bill.model');
const Order = require('./models/order.model');

// Run from server dir: node seed_bills.js

// Using Atlas URI from .env
const uri = process.env.DATABASE_URL;

mongoose.connect(uri, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
})
    .then(async () => {
        console.log('Connected to MongoDB Atlas');

        // Generate bills for the last 7 days
        const days = 7;
        let billsCreated = 0;

        for (let i = 0; i < days; i++) {
            // Random number of bills per day (5 to 15)
            const dailyCount = Math.floor(Math.random() * 10) + 5;

            const date = new Date();
            date.setDate(date.getDate() - i);

            for (let j = 0; j < dailyCount; j++) {
                // Random amount (500 to 5000)
                const amount = Math.floor(Math.random() * 4500) + 500;

                // Random time during the day
                const time = new Date(date);
                time.setHours(12 + Math.floor(Math.random() * 10)); // 12 PM to 10 PM
                time.setMinutes(Math.floor(Math.random() * 60));

                const bill = new Bill({
                    orderId: new mongoose.Types.ObjectId(), // Fake Order ID
                    billNumber: `BILL-SEED-${i}-${j}`,
                    subTotal: amount * 0.95,
                    taxes: { gst: { rate: 5, amount: amount * 0.05 } },
                    grandTotal: amount,
                    billedAt: time,
                    items: [
                        { name: "Seeded Item 1", quantity: 1, price: amount * 0.4, total: amount * 0.4 },
                        { name: "Seeded Item 2", quantity: 2, price: amount * 0.3, total: amount * 0.6 }
                    ]
                });

                try {
                    await bill.save();
                    billsCreated++;
                } catch (e) {
                    // Ignore duplicate key errors if re-running
                    if (!e.message.includes('duplicate key')) console.error(e);
                }
            }
        }

        console.log(`Successfully seeded ${billsCreated} mock bills to Atlas.`);
        mongoose.disconnect();
    })
    .catch(err => {
        console.error('Error connecting to DB:', err);
        mongoose.disconnect();
    });
