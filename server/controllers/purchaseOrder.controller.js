const PurchaseOrder = require('../models/purchaseOrder.model');
const Inventory = require('../models/inventory.model');

// ═════════════════════════════════════════════════════════════════
//  GET ALL PURCHASE ORDERS (filterable by status)
// ═════════════════════════════════════════════════════════════════
exports.getPurchaseOrders = async (req, res) => {
    try {
        const { status } = req.query;
        const filter = {};
        if (status && ['Pending', 'Approved', 'Rejected'].includes(status)) {
            filter.status = status;
        }

        const orders = await PurchaseOrder.find(filter)
            .sort({ createdAt: -1 })
            .populate('inventoryItemId', 'name quantity unit expiryDate');

        res.status(200).json(orders);
    } catch (error) {
        console.error('Get Purchase Orders Error:', error);
        res.status(500).json({ message: 'Error fetching purchase orders', error: error.message });
    }
};

// ═════════════════════════════════════════════════════════════════
//  CREATE PURCHASE ORDER (called by ML service or manually)
// ═════════════════════════════════════════════════════════════════
exports.createPurchaseOrder = async (req, res) => {
    try {
        const {
            inventoryItemId, itemName, category, currentStock,
            reorderLevel, suggestedQuantity, unit, supplier,
            predictedDailyUsage, daysUntilStockout, severity,
            createdBy, reason, notes
        } = req.body;

        // ── Duplicate check: don't create if a Pending PO exists ──
        const existingPending = await PurchaseOrder.findOne({
            inventoryItemId,
            status: 'Pending'
        });

        if (existingPending) {
            return res.status(200).json({
                message: 'A pending purchase order already exists for this item',
                existing: true,
                purchaseOrder: existingPending
            });
        }

        const newOrder = new PurchaseOrder({
            inventoryItemId,
            itemName,
            category,
            currentStock,
            reorderLevel: reorderLevel || 10,
            suggestedQuantity,
            unit,
            supplier: supplier || '',
            predictedDailyUsage,
            daysUntilStockout,
            severity: severity || 'medium',
            createdBy: createdBy || 'ML_SYSTEM',
            reason: reason || 'low_stock',
            notes: notes || ''
        });

        const saved = await newOrder.save();
        console.log(`📦 Purchase Order created: ${itemName} (${suggestedQuantity} ${unit}) — ${severity}`);
        res.status(201).json(saved);

    } catch (error) {
        console.error('Create Purchase Order Error:', error);
        res.status(400).json({ message: 'Error creating purchase order', error: error.message });
    }
};

// ═════════════════════════════════════════════════════════════════
//  APPROVE PURCHASE ORDER
// ═════════════════════════════════════════════════════════════════
exports.approvePurchaseOrder = async (req, res) => {
    try {
        const { id } = req.params;
        const { approvedBy, notes } = req.body;

        const order = await PurchaseOrder.findById(id);
        if (!order) return res.status(404).json({ message: 'Purchase order not found' });

        if (order.status !== 'Pending') {
            return res.status(400).json({ message: `Cannot approve — order is already ${order.status}` });
        }

        order.status = 'Approved';
        order.approvedBy = approvedBy || 'Admin';
        order.approvedAt = new Date();
        if (notes) order.notes = notes;

        await order.save();
        console.log(`✅ Purchase Order approved: ${order.itemName} by ${order.approvedBy}`);
        res.status(200).json(order);

    } catch (error) {
        console.error('Approve Purchase Order Error:', error);
        res.status(500).json({ message: 'Error approving purchase order', error: error.message });
    }
};

// ═════════════════════════════════════════════════════════════════
//  REJECT PURCHASE ORDER
// ═════════════════════════════════════════════════════════════════
exports.rejectPurchaseOrder = async (req, res) => {
    try {
        const { id } = req.params;
        const { rejectedBy, notes } = req.body;

        const order = await PurchaseOrder.findById(id);
        if (!order) return res.status(404).json({ message: 'Purchase order not found' });

        if (order.status !== 'Pending') {
            return res.status(400).json({ message: `Cannot reject — order is already ${order.status}` });
        }

        order.status = 'Rejected';
        order.rejectedBy = rejectedBy || 'Admin';
        order.rejectedAt = new Date();
        if (notes) order.notes = notes;

        await order.save();
        console.log(`❌ Purchase Order rejected: ${order.itemName} by ${order.rejectedBy}`);
        res.status(200).json(order);

    } catch (error) {
        console.error('Reject Purchase Order Error:', error);
        res.status(500).json({ message: 'Error rejecting purchase order', error: error.message });
    }
};

// ═════════════════════════════════════════════════════════════════
//  GET EXPIRING ITEMS (within 2-3 days)
// ═════════════════════════════════════════════════════════════════
exports.getExpiringItems = async (req, res) => {
    try {
        const now = new Date();
        const threeDaysFromNow = new Date();
        threeDaysFromNow.setDate(threeDaysFromNow.getDate() + 3);

        // Find items with expiryDate between now and 3 days from now
        const expiringItems = await Inventory.find({
            expiryDate: {
                $gte: now,
                $lte: threeDaysFromNow
            },
            quantity: { $gt: 0 } // Only items that still have stock
        }).sort({ expiryDate: 1 });

        // Also find already expired items (for warning)
        const expiredItems = await Inventory.find({
            expiryDate: { $lt: now },
            quantity: { $gt: 0 }
        }).sort({ expiryDate: 1 });

        res.status(200).json({
            expiring: expiringItems,
            expired: expiredItems,
            summary: {
                expiringCount: expiringItems.length,
                expiredCount: expiredItems.length,
                totalAtRisk: expiringItems.length + expiredItems.length
            }
        });

    } catch (error) {
        console.error('Get Expiring Items Error:', error);
        res.status(500).json({ message: 'Error fetching expiring items', error: error.message });
    }
};
