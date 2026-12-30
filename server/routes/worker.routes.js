const express = require('express');
const router = express.Router();
const workerController = require('../controllers/worker.controller');
const { authMiddleware, requireStaff, requireAdmin } = require('../middleware/auth.middleware');
const upload = require('../middleware/upload.middleware');

// Public
router.post('/login', workerController.login);
router.post('/apply', upload.fields([{ name: 'resume', maxCount: 1 }, { name: 'governmentId', maxCount: 1 }]), workerController.apply);

// Protected (staff self-service)
router.post('/attendance/checkin', authMiddleware, requireStaff, workerController.checkIn);
router.post('/attendance/checkout', authMiddleware, requireStaff, workerController.checkOut);
router.get('/attendance/history', authMiddleware, requireStaff, workerController.getAttendanceHistory);
router.get('/attendance/status', authMiddleware, requireStaff, workerController.getTodayStatus);
router.get('/attendance/all', authMiddleware, requireAdmin, workerController.getAllAttendance);

// Admin Routes for Applications
router.get('/applications/pending', authMiddleware, requireAdmin, workerController.getPendingApplications);
router.post('/applications/approve/:id', authMiddleware, requireAdmin, workerController.approveApplication);
router.post('/applications/reject/:id', authMiddleware, requireAdmin, workerController.rejectApplication);

// Password Change
router.post('/change-password', authMiddleware, requireStaff, workerController.changePassword);

module.exports = router;
