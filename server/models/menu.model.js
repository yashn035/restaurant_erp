const mongoose = require('mongoose');

const menuSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Menu item name is required.'],
        trim: true
    },
    category: {
        type: String,
        required: [true, 'Category is required.'],
        enum: ['appetizer', 'main-course', 'dessert', 'beverage', 'other'],
        default: 'other'
    },
    price: {
        type: Number,
        required: [true, 'Price is required.'],
        min: [0, 'Price cannot be negative.']
    },
    available: {
        type: Boolean,
        default: true
    },
    imageUrl: {
        type: String,
        trim: true
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    rating: {
        average: { type: Number, default: 0 },
        count: { type: Number, default: 0 }
    },
    // Recipe: Defines which inventory items and how much are used per order
    recipe: [{
        inventoryItemId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Inventory',
            required: true
        },
        quantityRequired: {
            type: Number,
            required: true,
            min: [0.01, 'Quantity must be positive']
        }
    }]
});

// Performance Indexes for frequent menu filtering
menuSchema.index({ category: 1 });
menuSchema.index({ available: 1 });

// The first argument 'Menu' is the singular name of the collection your model is for.
// Mongoose automatically looks for the plural, lowercased version of your model name.
// Thus, for the model 'Menu', Mongoose will create/use the 'menus' collection in the database.
module.exports = mongoose.model('Menu', menuSchema);
