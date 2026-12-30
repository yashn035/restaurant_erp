const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/payment.controller');
const { authMiddleware } = require('../middleware/auth.middleware');

// All payment routes require authentication
router.post('/create-order', authMiddleware, paymentController.createPaymentOrder);
router.post('/verify', authMiddleware, paymentController.verifyPayment);
router.put('/:orderId/status', authMiddleware, paymentController.updatePaymentStatus);
router.get('/:orderId', authMiddleware, paymentController.getPaymentDetails);
router.get('/bill/:orderId', authMiddleware, paymentController.getBillByOrderId);

module.exports = router;
