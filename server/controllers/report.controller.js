const Order = require('../models/order.model');
const Bill = require('../models/bill.model');
const Inventory = require('../models/inventory.model');
const Staff = require('../models/staff.model');
const Reservation = require('../models/reservation.model');
const { startOfDay, endOfDay, subDays } = require('date-fns');

// --- SALES REPORTS ---
// This function was missing
exports.getSalesOverTime = async (req, res) => {
    try {
        const days = parseInt(req.query.days || 7);
        const endDate = endOfDay(new Date());
        const startDate = startOfDay(subDays(endDate, days - 1));

        const salesData = await Bill.aggregate([
            { $match: { billedAt: { $gte: startDate, $lte: endDate } } },
            {
                $group: {
                    _id: { $dateToString: { format: "%Y-%m-%d", date: "$billedAt" } },
                    totalRevenue: { $sum: "$grandTotal" },
                    totalOrders: { $sum: 1 }
                }
            },
            { $sort: { _id: 1 } },
            { $project: { date: "$_id", revenue: "$totalRevenue", orders: "$totalOrders", _id: 0 } }
        ]);
        res.status(200).json(salesData);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching sales data', error: error.message });
    }
};

// --- MENU PERFORMANCE ---
// This function was also missing
exports.getMenuPerformance = async (req, res) => {
    try {
        const performanceData = await Order.aggregate([
            { $match: { status: 'Completed' } },
            { $unwind: '$items' },
            {
                $group: {
                    _id: '$items.menuItemId',
                    name: { $first: '$items.name' },
                    totalQuantitySold: { $sum: '$items.quantity' },
                    totalRevenue: { $sum: { $multiply: ['$items.quantity', '$items.price'] } }
                }
            },
            { $sort: { totalQuantitySold: -1 } },
            { $limit: 10 },
            { $project: { id: "$_id", name: "$name", quantitySold: "$totalQuantitySold", revenueGenerated: "$totalRevenue", _id: 0 } }
        ]);
        res.status(200).json(performanceData);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching menu performance', error: error.message });
    }
};

// --- DASHBOARD STATS ---
// This is the function we updated
exports.getDashboardStats = async (req, res) => {
    try {
        const todayStart = startOfDay(new Date());
        const todayEnd = endOfDay(new Date());

        const revenuePromise = Bill.aggregate([
            { $match: { billedAt: { $gte: todayStart, $lte: todayEnd } } },
            { $group: { _id: null, total: { $sum: '$grandTotal' } } }
        ]);

        const ordersPromise = Order.countDocuments({ createdAt: { $gte: todayStart, $lte: todayEnd } });
        const lowStockPromise = Inventory.countDocuments({ $expr: { $lte: ['$quantity', '$reorderLevel'] } });
        const staffPromise = Staff.countDocuments({ isActive: true });
        const reservedTablesPromise = Reservation.countDocuments({
            reservationTime: { $gte: todayStart, $lte: todayEnd },
            status: { $in: ['Pending', 'Confirmed'] }
        });

        const [revenueResult, orderCount, lowStockCount, staffCount, reservedTablesCount] = await Promise.all([
            revenuePromise,
            ordersPromise,
            lowStockPromise,
            staffPromise,
            reservedTablesPromise
        ]);

        const revenue = revenueResult.length > 0 ? revenueResult[0].total : 0;

        // --- Recent Activity Logic ---
        const recentOrders = await Order.find().sort({ createdAt: -1 }).limit(5);
        const recentReservations = await Reservation.find().sort({ createdAt: -1 }).limit(5);

        const activities = [
            ...recentOrders.map(order => ({
                text: `Order #${order._id.toString().slice(-4)}`,
                sub: `Table ${order.tableNumber} • ₹${order.total}`,
                time: order.createdAt,
                type: 'order',
                color: 'bg-emerald-500'
            })),
            ...recentReservations.map(res => ({
                text: `New Reservation: ${res.customerName}`,
                sub: `${res.phone} • ${res.partySize} Guests`,
                time: res.createdAt,
                type: 'reservation',
                color: 'bg-blue-500'
            }))
        ].sort((a, b) => new Date(b.time) - new Date(a.time)).slice(0, 8);

        // --- Dynamic Revenue Chart Logic ---
        const timeframe = req.query.timeframe || 'Weekly';

        let chartData = { labels: [], data: [] };

        if (timeframe === 'Yearly') {
            const startYear = new Date().getFullYear() - 4;
            const endYear = new Date().getFullYear();

            const yearlyData = await Bill.aggregate([
                { $match: { billedAt: { $gte: new Date(`${startYear}-01-01`), $lte: new Date(`${endYear}-12-31`) } } },
                {
                    $group: {
                        _id: { $year: "$billedAt" },
                        total: { $sum: "$grandTotal" }
                    }
                }
            ]);

            for (let y = startYear; y <= endYear; y++) {
                chartData.labels.push(y.toString());
                const found = yearlyData.find(d => d._id === y);
                chartData.data.push(found ? found.total : 0);
            }

        } else if (timeframe === 'Monthly') {
            const endDate = new Date();
            const startDate = new Date();
            startDate.setFullYear(endDate.getFullYear() - 1);
            startDate.setMonth(endDate.getMonth() + 1);

            const monthlyData = await Bill.aggregate([
                { $match: { billedAt: { $gte: startDate, $lte: endDate } } },
                {
                    $group: {
                        _id: {
                            year: { $year: "$billedAt" },
                            month: { $month: "$billedAt" }
                        },
                        total: { $sum: "$grandTotal" }
                    }
                }
            ]);

            for (let i = 0; i < 12; i++) {
                const d = new Date(startDate);
                d.setMonth(startDate.getMonth() + i);
                const monthName = d.toLocaleDateString('en-US', { month: 'short' });
                const year = d.getFullYear();

                chartData.labels.push(monthName);
                const found = monthlyData.find(item => item._id.year === year && item._id.month === (d.getMonth() + 1));
                chartData.data.push(found ? found.total : 0);
            }

        } else {
            // Default: Weekly
            const weeklyStart = startOfDay(subDays(new Date(), 6));
            const weeklyRevenueData = await Bill.aggregate([
                { $match: { billedAt: { $gte: weeklyStart, $lte: todayEnd } } },
                {
                    $group: {
                        _id: { $dateToString: { format: "%Y-%m-%d", date: "$billedAt" } },
                        dailyTotal: { $sum: "$grandTotal" }
                    }
                }
            ]);

            for (let i = 6; i >= 0; i--) {
                const d = subDays(new Date(), i);
                const dateStr = d.toISOString().split('T')[0];
                const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });

                chartData.labels.push(dayName);
                const found = weeklyRevenueData.find(item => item._id === dateStr);
                chartData.data.push(found ? found.dailyTotal : 0);
            }
        }

        res.status(200).json({
            todaysRevenue: revenue,
            todaysOrders: orderCount,
            lowStockItems: lowStockCount,
            activeStaff: staffCount,
            reservedTables: reservedTablesCount,
            recentActivity: activities,
            revenueChart: chartData
        });

    } catch (error) {
        res.status(500).json({ message: 'Error fetching dashboard stats', error: error.message });
    }
};

