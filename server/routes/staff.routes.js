const express = require('express');
const router = express.Router();
const staffController = require('../controllers/staff.controller');
const { authMiddleware, requireAdmin } = require('../middleware/auth.middleware');

router.route('/')
    .get(authMiddleware, requireAdmin, staffController.getStaff)
    .post(authMiddleware, requireAdmin, staffController.createStaff);

router.route('/:id')
    .put(authMiddleware, requireAdmin, staffController.updateStaff)
    .delete(authMiddleware, requireAdmin, staffController.deleteStaff);

module.exports = router;
