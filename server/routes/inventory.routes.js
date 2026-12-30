const express = require('express');
const router = express.Router();
const inventoryController = require('../controllers/inventory.controller');

router.route('/')
    .get(inventoryController.getInventoryItems)
    .post(inventoryController.createInventoryItem);

router.route('/:id')
    .get(inventoryController.getInventoryItemById)
    .put(inventoryController.updateInventoryItem)
    .delete(inventoryController.deleteInventoryItem);

module.exports = router;
