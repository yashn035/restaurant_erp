// seed_recipes.js
// This script runs once to bind existing Menu Data to existing Inventory Data

require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('./config/database');
const Menu = require('./models/menu.model');
const Inventory = require('./models/inventory.model');

async function seedRecipes() {
    try {
        await connectDB();
        console.log('🔗 Connected to MongoDB.');

        // 1. Fetch available inventory items
        const inventory = await Inventory.find();
        if (inventory.length === 0) {
            console.error('❌ No inventory items found. Please add inventory first.');
            process.exit(1);
        }

        console.log(`📦 Found ${inventory.length} inventory items.`);

        // 2. Fetch all menu items
        const menus = await Menu.find();
        if (menus.length === 0) {
            console.error('❌ No menu items found.');
            process.exit(1);
        }

        console.log(`🍔 Found ${menus.length} menu items.`);

        // 3. Match and update
        let updatedCount = 0;

        for (const menu of menus) {
            // Skip if it already has a recipe
            if (menu.recipe && menu.recipe.length > 0) continue;

            // Pick 1 to 3 random inventory items to construct a recipe
            const numIngredients = Math.floor(Math.random() * 3) + 1; // 1, 2, or 3
            const shuffledInv = [...inventory].sort(() => 0.5 - Math.random());
            const selectedInv = shuffledInv.slice(0, numIngredients);

            const recipe = selectedInv.map(inv => {
                // Determine a logical quantity based on unit
                let qty = 1;
                if (inv.unit === 'g' || inv.unit === 'ml') {
                    qty = Math.floor(Math.random() * 200) + 50; // 50-250
                } else if (inv.unit === 'kg' || inv.unit === 'l') {
                    qty = Number((Math.random() * 0.4 + 0.1).toFixed(2)); // 0.1 - 0.5
                } else {
                    qty = Math.floor(Math.random() * 3) + 1; // 1-3
                }

                return {
                    inventoryItemId: inv._id,
                    quantityRequired: qty
                };
            });

            menu.recipe = recipe;
            await menu.save();
            
            console.log(`✅ Updated: ${menu.name} (Added ${recipe.length} ingredients)`);
            updatedCount++;
        }

        console.log(`\n🎉 Seed completed! Successfully added recipes to ${updatedCount} menu items.`);
        process.exit(0);

    } catch (error) {
        console.error('❌ Seed failed:', error);
        process.exit(1);
    }
}

seedRecipes();
