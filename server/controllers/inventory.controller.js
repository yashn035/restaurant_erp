const Inventory = require('../models/inventory.model');

exports.getInventoryItems = async (req, res) => {
    try {
        const items = await Inventory.find().sort({ name: 1 });
        res.status(200).json(items);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching inventory', error: error.message });
    }
};

exports.getInventoryItemById = async (req, res) => {
    try {
        const query = req.params.id;
        const mongoose = require('mongoose');
        
        let item;
        // Check if query is a valid MongoDB ObjectId
        if (mongoose.Types.ObjectId.isValid(query)) {
            item = await Inventory.findById(query);
        }
        
        // If not found by ID (or not a valid ID), try finding by barcode
        if (!item) {
            item = await Inventory.findOne({ barcode: query });
        }

        if (!item) return res.status(404).json({ message: 'Item not found' });
        res.status(200).json(item);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching inventory item', error: error.message });
    }
};

exports.createInventoryItem = async (req, res) => {
    try {
        const newItem = new Inventory(req.body);
        const savedItem = await newItem.save();
        res.status(201).json(savedItem);
    } catch (error) {
        res.status(400).json({ message: 'Error creating inventory item', error: error.message });
    }
};

exports.updateInventoryItem = async (req, res) => {
    try {
        const updatedItem = await Inventory.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
        if (!updatedItem) return res.status(404).json({ message: 'Item not found' });
        res.status(200).json(updatedItem);
    } catch (error) {
        res.status(400).json({ message: 'Error updating inventory item', error: error.message });
    }
};

exports.deleteInventoryItem = async (req, res) => {
    try {
        const deletedItem = await Inventory.findByIdAndDelete(req.params.id);
        if (!deletedItem) return res.status(404).json({ message: 'Item not found' });
        res.status(204).send();
    } catch (error) {
        res.status(500).json({ message: 'Error deleting inventory item', error: error.message });
    }
};
