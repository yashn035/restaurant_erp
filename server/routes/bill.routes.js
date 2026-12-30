const express = require('express');
const router = express.Router();
const billController = require('../controllers/bill.controller');

// This route allows the frontend to fetch bill details for a specific order.
// Example: GET /api/bills/order/68e79e72e39db8097d4aaba4
router.get('/order/:orderId', billController.getBillByOrderId);

// This is the new route for the WhatsApp feature.
// It listens for a POST request to send the bill.
// The ':id' here refers to the bill's ID, not the order's ID.
// Example: POST /api/bills/5f9d7b3b7e9b3d0017f7b0a1/send-whatsapp
router.post('/:id/send-whatsapp', billController.sendBillWhatsApp);

module.exports = router;

