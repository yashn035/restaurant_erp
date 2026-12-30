const express = require('express');
const router = express.Router();
const menuController = require('../controllers/menu.controller');
const multer = require('multer'); // Import multer

// Configure multer to store file in memory temporarily
const upload = multer({ storage: multer.memoryStorage() });

// Standard routes
router.route('/')
    .get(menuController.getMenuItems)
    .post(menuController.createMenuItem);

router.route('/:id')
    .put(menuController.updateMenuItem)
    .delete(menuController.deleteMenuItem);

// --- NEW ROUTE FOR PDF UPLOAD ---
// 'pdf' is the key name we will use in the frontend form data
router.post('/upload-pdf', upload.single('pdf'), menuController.uploadMenuPdf);

// --- BATCH IMAGE GENERATION ---
router.post('/batch-generate-images', menuController.batchGenerateImages);


// ML Recommendations
const menuRecommendationController = require('../controllers/menu.recommendation.controller');
router.post('/recommendations', menuRecommendationController.recommendMenu);
router.get('/locations', menuRecommendationController.getLocations);

module.exports = router;