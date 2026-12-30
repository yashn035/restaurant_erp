const express = require('express');
const router = express.Router();
const inventoryController = require('../controllers/inventory.controller');
const { authMiddleware, requireStaff, requireAdmin } = require('../middleware/auth.middleware');

router.route('/')
    .get(authMiddleware, requireStaff, inventoryController.getInventoryItems)
    .post(authMiddleware, requireAdmin, inventoryController.createInventoryItem);

router.route('/:id')
    .get(authMiddleware, requireStaff, inventoryController.getInventoryItemById)
    .put(authMiddleware, requireAdmin, inventoryController.updateInventoryItem)
    .delete(authMiddleware, requireAdmin, inventoryController.deleteInventoryItem);

module.exports = router;
