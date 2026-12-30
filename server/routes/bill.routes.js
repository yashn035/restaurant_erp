const express = require('express');
const router = express.Router();
const billController = require('../controllers/bill.controller');
const { authMiddleware, requireStaff } = require('../middleware/auth.middleware');

// Authenticated guest (owner) or staff can fetch a bill
router.get('/order/:orderId', authMiddleware, billController.getBillByOrderId);

// Only authenticated staff can dispatch bills over WhatsApp
router.post('/:id/send-whatsapp', authMiddleware, requireStaff, billController.sendBillWhatsApp);

module.exports = router;
