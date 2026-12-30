const mongoose = require('mongoose');

const inventorySchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    category: {
        type: String,
        required: true,
        enum: ['Produce', 'Meat', 'Dairy', 'Dry Goods', 'Beverage', 'Other']
    },
    quantity: { type: Number, required: true, default: 0, min: 0 },
    unit: { type: String, required: true, enum: ['kg', 'g', 'l', 'ml', 'unit(s)'] },
    supplier: { type: String, trim: true },
    reorderLevel: { type: Number, default: 10 },
    mfgDate: { type: Date },
    expiryDate: { type: Date },
    barcode: { type: String, trim: true, default: '' }
}, { timestamps: true });

module.exports = mongoose.model('Inventory', inventorySchema);
