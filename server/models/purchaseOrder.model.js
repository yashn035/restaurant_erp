const mongoose = require('mongoose');

const purchaseOrderSchema = new mongoose.Schema({
    // ── Reference to the inventory item ─────────────────────────
    inventoryItemId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Inventory',
        required: true
    },
    itemName: { type: String, required: true, trim: true },
    category: {
        type: String,
        enum: ['Produce', 'Meat', 'Dairy', 'Dry Goods', 'Beverage', 'Other']
    },

    // ── Stock context at time of PO creation ────────────────────
    currentStock: { type: Number, required: true },
    reorderLevel: { type: Number, default: 10 },
    suggestedQuantity: {
        type: Number,
        required: true,
        min: 0.01,
        // Calculated as: (lead_time_days + buffer) * predicted_daily_usage - current_stock
    },
    unit: { type: String, required: true, enum: ['kg', 'g', 'l', 'ml', 'unit(s)'] },
    supplier: { type: String, trim: true, default: '' },

    // ── ML prediction context ───────────────────────────────────
    predictedDailyUsage: { type: Number },
    daysUntilStockout: { type: Number },
    severity: {
        type: String,
        enum: ['critical', 'high', 'medium', 'low'],
        default: 'medium'
    },

    // ── Approval workflow ───────────────────────────────────────
    status: {
        type: String,
        enum: ['Pending', 'Approved', 'Rejected'],
        default: 'Pending'
    },
    createdBy: {
        type: String,
        default: 'ML_SYSTEM',
        // 'ML_SYSTEM' for auto-generated, or admin name for manual
    },
    approvedBy: { type: String, default: null },
    approvedAt: { type: Date, default: null },
    rejectedBy: { type: String, default: null },
    rejectedAt: { type: Date, default: null },
    notes: { type: String, trim: true, default: '' },

    // ── Reason for PO ───────────────────────────────────────────
    reason: {
        type: String,
        enum: ['low_stock', 'expiring_soon', 'manual'],
        default: 'low_stock'
    }
}, { timestamps: true });

// Index for quick lookups: find pending POs for a specific item
purchaseOrderSchema.index({ inventoryItemId: 1, status: 1 });
purchaseOrderSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('PurchaseOrder', purchaseOrderSchema);
