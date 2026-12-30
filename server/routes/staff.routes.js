const express = require('express');
const router = express.Router();
const staffController = require('../controllers/staff.controller');

router.route('/').get(staffController.getStaff).post(staffController.createStaff);
router.route('/:id').put(staffController.updateStaff).delete(staffController.deleteStaff);

module.exports = router;
