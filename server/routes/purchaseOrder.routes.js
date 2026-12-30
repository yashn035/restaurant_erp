const express = require('express');
const router = express.Router();
const poController = require('../controllers/purchaseOrder.controller');
const { authMiddleware, requireAdmin, requireStaff } = require('../middleware/auth.middleware');

// GET all purchase orders (staff/admin read)
router.get('/', authMiddleware, requireStaff, poController.getPurchaseOrders);

// POST create a new purchase order (admin only)
router.post('/', authMiddleware, requireAdmin, poController.createPurchaseOrder);

// GET expiring inventory items (staff/admin read)
router.get('/expiring', authMiddleware, requireStaff, poController.getExpiringItems);

// PUT approve/reject a purchase order (admin only)
router.put('/:id/approve', authMiddleware, requireAdmin, poController.approvePurchaseOrder);
router.put('/:id/reject', authMiddleware, requireAdmin, poController.rejectPurchaseOrder);

module.exports = router;
