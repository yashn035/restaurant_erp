const express = require('express');
const router = express.Router();
const reportController = require('../controllers/report.controller');
const { authMiddleware, requireAdmin } = require('../middleware/auth.middleware');

router.get('/sales', authMiddleware, requireAdmin, reportController.getSalesOverTime);
router.get('/menu-performance', authMiddleware, requireAdmin, reportController.getMenuPerformance);
router.get('/dashboard-stats', authMiddleware, requireAdmin, reportController.getDashboardStats);

module.exports = router;
