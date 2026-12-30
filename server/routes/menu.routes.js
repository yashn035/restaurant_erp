const express = require('express');
const router = express.Router();
const menuController = require('../controllers/menu.controller');
const multer = require('multer');
const { authMiddleware, requireAdmin } = require('../middleware/auth.middleware');

const upload = multer({ storage: multer.memoryStorage() });

// Public menu read; admin-only menu management
router.route('/')
    .get(menuController.getMenuItems)
    .post(authMiddleware, requireAdmin, menuController.createMenuItem);

router.route('/:id')
    .put(authMiddleware, requireAdmin, menuController.updateMenuItem)
    .delete(authMiddleware, requireAdmin, menuController.deleteMenuItem);

// Admin-only PDF upload & batch image generation
router.post('/upload-pdf', authMiddleware, requireAdmin, upload.single('pdf'), menuController.uploadMenuPdf);
router.post('/batch-generate-images', authMiddleware, requireAdmin, menuController.batchGenerateImages);

// Public ML regional menu recommendations
const menuRecommendationController = require('../controllers/menu.recommendation.controller');
router.post('/recommendations', menuRecommendationController.recommendMenu);
router.get('/locations', menuRecommendationController.getLocations);

module.exports = router;
