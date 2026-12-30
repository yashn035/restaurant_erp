const express = require('express');
const router = express.Router();
const reportController = require('../controllers/report.controller');

// Route for sales data (e.g., /api/reports/sales?days=30)
router.get('/sales', reportController.getSalesOverTime);

// Route for menu performance data
router.get('/menu-performance', reportController.getMenuPerformance);

// This is the new route for the dashboard stats
router.get('/dashboard-stats', reportController.getDashboardStats);

module.exports = router;