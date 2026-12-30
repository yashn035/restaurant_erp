const mongoose = require('mongoose');
const axios = require('axios');
const Order = require('../models/order.model');
const Bill = require('../models/bill.model');
const Menu = require('../models/menu.model');
const Inventory = require('../models/inventory.model');
const smsService = require('../services/sms.service');

// --- Helper function to generate a bill ---
// This runs automatically when an order is marked "Completed"
async function generateBillForOrder(order) {
    // 1. Check if a bill already exists to prevent duplicates
    const existingBill = await Bill.findOne({ orderId: order._id });
    if (existingBill) {
        return existingBill;
    }

    // 2. Define tax rates (5% GST)
    const GST_RATE = 0.05;

    // 3. Calculate totals
    const subTotal = order.total;
    const gstAmount = subTotal * GST_RATE;
    const grandTotal = subTotal + gstAmount;

    // 4. Create a unique bill number
    const billNumber = `BILL-${Date.now()}-${order._id.toString().slice(-4)}`;

    // 5. Create and save the new bill document
    const newBill = new Bill({
        orderId: order._id,
        billNumber,
        items: order.items.map(item => ({
            name: item.name,
            quantity: item.quantity,
            price: item.price,
            total: item.quantity * item.price
        })),
        subTotal,
        taxes: {
            gst: { rate: GST_RATE * 100, amount: gstAmount }
        },
        grandTotal,
    });

    return await newBill.save();
}

// --- Helper function to auto-update menu availability based on stock ---
async function updateMenuAvailability(deductedIngredients) {
    try {
        for (const { id, remainingQty } of deductedIngredients) {
            const menus = await Menu.find({ 'recipe.inventoryItemId': id });
            for (const menu of menus) {
                const reqIngredient = menu.recipe.find(r => r.inventoryItemId.toString() === id.toString());
                if (reqIngredient && remainingQty < reqIngredient.quantityRequired) {
                    if (menu.available !== false) {
                        menu.available = false;
                        await menu.save();
                        console.log(`⚠️ Auto-updated menu item '${menu.name}' to UNAVAILABLE due to low stock.`);
                    }
                }
            }
        }
    } catch (err) {
        console.error("Error auto-updating menu availability:", err);
    }
}

// @desc    Get orders for logged-in guest
// @route   GET /api/orders/my-orders
exports.getMyOrders = async (req, res) => {
    try {
        const guestId = req.user.id || req.user._id;

        // Find orders where guestId matches the logged-in user
        // Sort by createdAt descending (newest first)
        const orders = await Order.find({ guestId })
            .populate('items.menuItemId', 'name imageUrl')
            .sort({ createdAt: -1 });

        res.status(200).json(orders);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching your orders', error: error.message });
    }
};

// @desc    Get all orders
// @route   GET /api/orders
exports.getOrders = async (req, res) => {
    try {
        // Sort by createdAt descending (newest first)
        // This ensures the Kitchen Dashboard displays orders in the correct sequence
        const orders = await Order.find().sort({ createdAt: -1 });
        res.status(200).json(orders);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching orders', error: error.message });
    }
};

// @desc    Create a new order
// @route   POST /api/orders
exports.createOrder = async (req, res) => {
    // Initiate Mongoose Transaction
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const { tableNumber, items, total, orderType, customerName, customerPhone, customerEmail } = req.body;

        let finalOrderType = orderType || 'Staff';
        let finalCustomerName = customerName;
        let finalCustomerPhone = customerPhone;
        let finalCustomerEmail = customerEmail;
        let guestId = null;

        // Check if user is authenticated (guest or staff)
        if (req.user) {
            // If it's a guest (no role field means guest)
            if (!req.user.role) {
                finalOrderType = 'Customer';
                guestId = req.user.id || req.user._id;

                // Use guest info from token if not provided
                if (!finalCustomerName) finalCustomerName = req.user.name;
                if (!finalCustomerPhone) finalCustomerPhone = req.user.phone;
                if (!finalCustomerEmail) finalCustomerEmail = req.user.email;
            }
        }

        // STRICT VALIDATION: For Customer orders, table number is MANDATORY
        if (finalOrderType === 'Customer') {
            if (!tableNumber || tableNumber.trim() === '' || tableNumber === 'Guest-Web') {
                throw new Error('Table number is required for customer orders. Please enter your table number before placing the order.');
            }

            // Require authentication for customer orders
            if (!guestId) {
                throw new Error('You must be logged in to place an order. Please login first.');
            }
        }

        const deductedIngredients = [];

        // --- ML Integration: Precision Inventory Deduction ---
        // Iterate through all items in the order
        for (const item of items) {
            const menuDetails = await Menu.findById(item.menuItemId).session(session);
            
            if (menuDetails && menuDetails.recipe && menuDetails.recipe.length > 0) {
                // Loop through recipe to deduct exact raw ingredients
                for (const ingredient of menuDetails.recipe) {
                    const requiredQty = ingredient.quantityRequired * item.quantity;
                    
                    // Attempt to atomic decrement. Will return null if quantity < requiredQty
                    const inventoryItem = await Inventory.findOneAndUpdate(
                        { _id: ingredient.inventoryItemId, quantity: { $gte: requiredQty } },
                        { $inc: { quantity: -requiredQty } },
                        { new: true, session: session }
                    );

                    // If null, it means there wasn't enough stock
                    if (!inventoryItem) {
                        const invCheck = await Inventory.findById(ingredient.inventoryItemId).session(session);
                        const name = invCheck ? invCheck.name : 'Unknown Ingredient';
                        const existingQty = invCheck ? invCheck.quantity : 0;
                        throw new Error(`Insufficient stock for ${name}. Needed: ${requiredQty.toFixed(2)}, Available: ${existingQty.toFixed(2)}.`);
                    }

                    // Track the remaining quantity for asynchronous availability updates
                    deductedIngredients.push({ id: inventoryItem._id, remainingQty: inventoryItem.quantity });
                }
            }
        }

        const newOrder = new Order({
            tableNumber,
            items,
            total,
            orderType: finalOrderType,
            customerName: finalCustomerName,
            customerPhone: finalCustomerPhone,
            customerEmail: finalCustomerEmail,
            guestId: guestId,
            paymentMethod: 'Pending',
            paymentStatus: 'Pending'
        });

        const savedOrder = await newOrder.save({ session });
        
        // Commit the transaction - data is now permanently persisted and ingredient quantities decremented
        await session.commitTransaction();
        session.endSession();

        // Send SMS for new order
        smsService.sendOrderUpdate(savedOrder, 'Pending');

        // Post-commit step 1: Update menu item availability if stock hit zero
        updateMenuAvailability(deductedIngredients);

        // Post-commit step 2: Immediately evaluate new stock levels in the background using the XGBoost ML Service
        axios.post('http://localhost:8500/trigger-batch')
            .catch(err => console.error("⚠️ Background ML Trigger failed:", err.message));

        res.status(201).json(savedOrder);
    } catch (error) {
        // Atomic Rollback if any menu item lacked stock
        await session.abortTransaction();
        session.endSession();
        console.error('❌ Transaction Rolled Back:', error.message);
        
        const statusCode = error.message.includes('Insufficient') || error.message.includes('required') ? 400 : 500;
        res.status(statusCode).json({ message: error.message || 'Error creating order' });
    }
};

// @desc    Update an order's status
// @route   PUT /api/orders/:id/status
exports.updateOrderStatus = async (req, res) => {
    try {
        const { status } = req.body;
        const order = await Order.findById(req.params.id);

        if (!order) {
            return res.status(404).json({ message: 'Order not found' });
        }

        // Update the status
        order.status = status;
        const updatedOrder = await order.save();

        // Send SMS for status update
        smsService.sendOrderUpdate(updatedOrder, status);

        res.status(200).json(updatedOrder);

        // --- BILL GENERATION LOGIC ---
        // If the new status is 'Completed', automatically generate the bill
        if (status === 'Completed') {
            await generateBillForOrder(updatedOrder);
        }

    } catch (error) {
        res.status(400).json({ message: 'Error updating order status', error: error.message });
    }
};

// @desc    Update an order's payment status
// @route   PUT /api/orders/:id/payment-status
exports.updatePaymentStatus = async (req, res) => {
    try {
        const { paymentStatus, paymentMethod } = req.body;
        const order = await Order.findById(req.params.id);

        if (!order) {
            return res.status(404).json({ message: 'Order not found' });
        }

        // Update fields if provided
        if (paymentStatus) order.paymentStatus = paymentStatus;
        if (paymentMethod) order.paymentMethod = paymentMethod;

        const updatedOrder = await order.save();
        res.status(200).json(updatedOrder);
    } catch (error) {
        res.status(400).json({ message: 'Error updating payment status', error: error.message });
    }
};