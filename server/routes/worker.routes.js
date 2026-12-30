const express = require('express');
const router = express.Router();
const workerController = require('../controllers/worker.controller');
const { authMiddleware } = require('../middleware/auth.middleware');
const upload = require('../middleware/upload.middleware');

// Public
router.post('/login', workerController.login);
router.post('/apply', upload.fields([{ name: 'resume', maxCount: 1 }, { name: 'governmentId', maxCount: 1 }]), workerController.apply);

// Protected
router.post('/attendance/checkin', authMiddleware, workerController.checkIn);
router.post('/attendance/checkout', authMiddleware, workerController.checkOut);
router.get('/attendance/history', authMiddleware, workerController.getAttendanceHistory);
router.get('/attendance/status', authMiddleware, workerController.getTodayStatus);
router.get('/attendance/all', authMiddleware, workerController.getAllAttendance);

// Admin Routes for Applications
router.get('/applications/pending', authMiddleware, workerController.getPendingApplications);
router.post('/applications/approve/:id', authMiddleware, workerController.approveApplication);
router.post('/applications/reject/:id', authMiddleware, workerController.rejectApplication);

// Password Change
router.post('/change-password', authMiddleware, workerController.changePassword);

module.exports = router;
