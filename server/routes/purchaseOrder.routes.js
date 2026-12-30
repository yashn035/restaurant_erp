const express = require('express');
const router = express.Router();
const poController = require('../controllers/purchaseOrder.controller');

// GET all purchase orders (optional ?status=Pending|Approved|Rejected)
router.get('/', poController.getPurchaseOrders);

// POST create a new purchase order
router.post('/', poController.createPurchaseOrder);

// GET expiring inventory items (within 2-3 days)
router.get('/expiring', poController.getExpiringItems);

// PUT approve a purchase order
router.put('/:id/approve', poController.approvePurchaseOrder);

// PUT reject a purchase order
router.put('/:id/reject', poController.rejectPurchaseOrder);

module.exports = router;
