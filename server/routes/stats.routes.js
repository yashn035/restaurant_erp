const express = require('express');
const router = express.Router();
const Order = require('../models/order.model');
const Reservation = require('../models/reservation.model');
const { authMiddleware, requireAdmin } = require('../middleware/auth.middleware');

// Public aggregate non-PII counters for Guest Landing page
router.get('/public', async (req, res) => {
    try {
        const totalOrders = await Order.countDocuments({ status: 'Completed' });
        const totalReservations = await Reservation.countDocuments();
        const activeOrders = await Order.countDocuments({
            status: { $in: ['Pending', 'Preparing'] }
        });
        const totalTables = 20;
        res.json({
            totalCustomers: totalOrders + totalReservations,
            reviewsCount: Math.floor((totalOrders + totalReservations) * 0.7),
            tablesAvailable: Math.max(0, totalTables - activeOrders),
        });
    } catch (error) {
        res.status(500).json({ message: 'Failed to fetch public statistics' });
    }
});

// Admin-protected operational statistics
router.get('/stats', authMiddleware, requireAdmin, async (req, res) => {
    try {
        // Get total completed orders (as a proxy for satisfied customers)
        const totalOrders = await Order.countDocuments({ status: 'Completed' });

        // Get total reservations
        const totalReservations = await Reservation.countDocuments();

        // Get today's reservations
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        const todayReservations = await Reservation.countDocuments({
            reservationTime: {
                $gte: today,
                $lt: tomorrow
            }
        });

        // Get active orders count
        const activeOrders = await Order.countDocuments({
            status: { $in: ['Pending', 'Preparing'] }
        });


        const totalTables = 20; // Hardcoded total tables
        const tablesAvailable = Math.max(0, totalTables - activeOrders);

        res.json({
            totalCustomers: totalOrders + totalReservations,
            reviewsCount: Math.floor((totalOrders + totalReservations) * 0.7), // Estimate 70% leave reviews
            todayReservations,
            activeOrders,
            tablesAvailable // New real-time stat
        });
    } catch (error) {
        console.error('Error fetching stats:', error);
        res.status(500).json({ message: 'Failed to fetch statistics' });
    }
});

module.exports = router;
