const express = require('express');
const router = express.Router();
const orderController = require('../controllers/order.controller');

const { authMiddleware } = require('../middleware/auth.middleware');

router.get('/my-orders', authMiddleware, orderController.getMyOrders);

router.route('/')
    .get(orderController.getOrders)
    .post(authMiddleware, orderController.createOrder);

router.route('/:id/status')
    .put(orderController.updateOrderStatus);

router.route('/:id/payment-status')
    .put(orderController.updatePaymentStatus);

module.exports = router;
