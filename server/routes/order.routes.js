const express = require('express');
const router = express.Router();
const orderController = require('../controllers/order.controller');
const { authMiddleware, requireStaff } = require('../middleware/auth.middleware');

router.get('/my-orders', authMiddleware, orderController.getMyOrders);

router.route('/')
    .get(authMiddleware, requireStaff, orderController.getOrders)
    .post(authMiddleware, orderController.createOrder);

router.route('/:id/status')
    .put(authMiddleware, requireStaff, orderController.updateOrderStatus);

router.route('/:id/payment-status')
    .put(authMiddleware, requireStaff, orderController.updatePaymentStatus);

module.exports = router;
