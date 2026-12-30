const express = require('express');
const router = express.Router();
const Review = require('../models/review.model');
const Menu = require('../models/menu.model');
const { authMiddleware: auth, requireAdmin } = require('../middleware/auth.middleware');

// Create a review
router.post('/', auth, async (req, res) => {
    try {
        const { menuItemId, orderId, rating, comment, type, parameters } = req.body;
        const userId = req.user.id;

        // Check if user has already reviewed this item/order if needed
        // For now, allow multiple reviews or handle duplicates on client side

        const review = new Review({
            user: userId,
            menuItem: menuItemId || null,
            order: orderId || null,
            rating,
            comment,
            type: type || 'restaurant',
            parameters: parameters || {}
        });

        await review.save();

        // If it's a menu item review, update the menu item's average rating
        if (type === 'item' && menuItemId) {
            const allReviews = await Review.find({ menuItem: menuItemId, type: 'item' });
            const count = allReviews.length;
            const total = allReviews.reduce((sum, r) => sum + r.rating, 0);
            const average = count > 0 ? (total / count).toFixed(1) : 0;

            await Menu.findByIdAndUpdate(menuItemId, {
                rating: { average, count }
            });
        }

        res.status(201).json(review);
    } catch (error) {
        console.error('Error creating review:', error);
        res.status(500).json({ message: 'Failed to submit review' });
    }
});

// Get restaurant reviews (Public)
router.get('/restaurant', async (req, res) => {
    try {
        const reviews = await Review.find({ type: 'restaurant', isVisible: true })
            .populate('user', 'name')
            .sort({ createdAt: -1 })
            .limit(20);
        res.json(reviews);
    } catch (error) {
        res.status(500).json({ message: 'Failed to fetch restaurant reviews' });
    }
});

// Get reviews for a specific menu item (Public)
router.get('/item/:itemId', async (req, res) => {
    try {
        const reviews = await Review.find({
            menuItem: req.params.itemId,
            type: 'item',
            isVisible: true
        })
            .populate('user', 'name')
            .sort({ createdAt: -1 });

        res.json(reviews);
    } catch (error) {
        res.status(500).json({ message: 'Failed to fetch item reviews' });
    }
});

// Get user's past reviews
router.get('/user', auth, async (req, res) => {
    try {
        const reviews = await Review.find({ user: req.user.id })
            .populate('menuItem', 'name imageUrl')
            .sort({ createdAt: -1 });
        res.json(reviews);
    } catch (error) {
        res.status(500).json({ message: 'Failed to fetch user reviews' });
    }
});

// --- ADMIN ROUTES ---

// Get all reviews (Admin)
router.get('/admin/all', auth, requireAdmin, async (req, res) => {
    try {
        const reviews = await Review.find()
            .populate('user', 'name email')
            .populate('menuItem', 'name')
            .sort({ createdAt: -1 });
        res.json(reviews);
    } catch (error) {
        res.status(500).json({ message: 'Failed to fetch reviews' });
    }
});

// Toggle review visibility
router.patch('/:id/visibility', auth, requireAdmin, async (req, res) => {
    try {
        const review = await Review.findById(req.params.id);
        if (!review) return res.status(404).json({ message: 'Review not found' });

        review.isVisible = !review.isVisible;
        await review.save();
        res.json(review);
    } catch (error) {
        res.status(500).json({ message: 'Failed to update visibility' });
    }
});

// Delete review
router.delete('/:id', auth, requireAdmin, async (req, res) => {
    try {
        await Review.findByIdAndDelete(req.params.id);
        res.json({ message: 'Review deleted' });
    } catch (error) {
        res.status(500).json({ message: 'Failed to delete review' });
    }
});

module.exports = router;
