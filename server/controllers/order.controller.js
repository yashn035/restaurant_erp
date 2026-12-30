const mongoose = require('mongoose');
const axios = require('axios');
const Order = require('../models/order.model');
const Bill = require('../models/bill.model');
const Menu = require('../models/menu.model');
const Inventory = require('../models/inventory.model');
const smsService = require('../services/sms.service');

const VALID_ORDER_STATUSES = ['Pending', 'Preparing', 'Completed', 'Cancelled'];

// --- Helper function to generate a bill ---
async function generateBillForOrder(order) {
    const existingBill = await Bill.findOne({ orderId: order._id });
    if (existingBill) {
        return existingBill;
    }

    const GST_RATE = 0.05;
    const subTotal = order.total;
    const gstAmount = subTotal * GST_RATE;
    const grandTotal = subTotal + gstAmount;
    const billNumber = `BILL-${Date.now()}-${order._id.toString().slice(-4)}`;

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
                    }
                } else if (reqIngredient && remainingQty >= reqIngredient.quantityRequired) {
                    if (menu.available === false) {
                        menu.available = true;
                        await menu.save();
                    }
                }
            }
        }
    } catch (err) {
        console.error('Error auto-updating menu availability:', err);
    }
}

// Aggregate recipe requirements for a legacy order lacking deductedIngredients
async function computeIngredientsForOrder(order, session) {
    const totals = new Map();
    for (const item of order.items || []) {
        const menuDetails = await Menu.findById(item.menuItemId).session(session);
        if (!menuDetails || !menuDetails.recipe) continue;
        for (const ing of menuDetails.recipe) {
            const key = ing.inventoryItemId.toString();
            const qty = ing.quantityRequired * item.quantity;
            totals.set(key, (totals.get(key) || 0) + qty);
        }
    }
    return Array.from(totals.entries()).map(([inventoryItemId, quantityDeducted]) => ({
        inventoryItemId,
        quantityDeducted
    }));
}

function isWriteConflictError(err) {
    const msg = err && err.message ? err.message : '';
    return (
        err?.code === 112 ||
        (Array.isArray(err?.errorLabels) && err.errorLabels.includes('TransientTransactionError')) ||
        msg.includes('WriteConflict')
    );
}

// @desc    Get orders for logged-in guest
// @route   GET /api/orders/my-orders
exports.getMyOrders = async (req, res) => {
    try {
        const guestId = req.user.id || req.user._id;
        const orders = await Order.find({ guestId })
            .populate('items.menuItemId', 'name imageUrl')
            .sort({ createdAt: -1 });
        res.status(200).json(orders);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching your orders', error: error.message });
    }
};

// @desc    Get all orders (staff/admin)
// @route   GET /api/orders
exports.getOrders = async (req, res) => {
    try {
        const orders = await Order.find().sort({ createdAt: -1 });
        res.status(200).json(orders);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching orders', error: error.message });
    }
};

// @desc    Create a new order with transactional recipe stock deduction
// @route   POST /api/orders
exports.createOrder = async (req, res) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const { tableNumber, items, total, orderType, customerName, customerPhone, customerEmail } = req.body;

        if (!Array.isArray(items) || items.length === 0) {
            throw new Error('At least one order item is required.');
        }

        let finalOrderType = orderType || 'Staff';
        let finalCustomerName = customerName;
        let finalCustomerPhone = customerPhone;
        let finalCustomerEmail = customerEmail;
        let guestId = null;

        if (req.user && !req.user.role) {
            finalOrderType = 'Customer';
            guestId = req.user.id || req.user._id;
            if (!finalCustomerName) finalCustomerName = req.user.name;
            if (!finalCustomerPhone) finalCustomerPhone = req.user.phone;
            if (!finalCustomerEmail) finalCustomerEmail = req.user.email;
        }

        if (finalOrderType === 'Customer') {
            if (!tableNumber || tableNumber.trim() === '' || tableNumber === 'Guest-Web') {
                throw new Error('Table number is required for customer orders. Please enter your table number before placing the order.');
            }
            if (!guestId) {
                throw new Error('You must be logged in to place an order. Please login first.');
            }
        }

        const deductedForAvailability = [];
        const deductedMap = new Map();

        for (const item of items) {
            if (!item.quantity || item.quantity < 1) {
                throw new Error('Item quantity must be at least 1.');
            }
            const menuDetails = await Menu.findById(item.menuItemId).session(session);
            if (menuDetails && menuDetails.recipe && menuDetails.recipe.length > 0) {
                for (const ingredient of menuDetails.recipe) {
                    const requiredQty = Number((ingredient.quantityRequired * item.quantity).toFixed(4));
                    const inventoryItem = await Inventory.findOneAndUpdate(
                        { _id: ingredient.inventoryItemId, quantity: { $gte: requiredQty } },
                        { $inc: { quantity: -requiredQty } },
                        { new: true, session }
                    );

                    if (!inventoryItem) {
                        const invCheck = await Inventory.findById(ingredient.inventoryItemId).session(session);
                        const name = invCheck ? invCheck.name : 'Unknown Ingredient';
                        const existingQty = invCheck ? invCheck.quantity : 0;
                        throw new Error(`Insufficient stock for ${name}. Needed: ${requiredQty.toFixed(2)}, Available: ${existingQty.toFixed(2)}.`);
                    }

                    const key = inventoryItem._id.toString();
                    deductedMap.set(key, Number(((deductedMap.get(key) || 0) + requiredQty).toFixed(4)));
                    deductedForAvailability.push({ id: inventoryItem._id, remainingQty: inventoryItem.quantity });
                }
            }
        }

        const deductedIngredients = Array.from(deductedMap.entries()).map(([inventoryItemId, quantityDeducted]) => ({
            inventoryItemId,
            quantityDeducted
        }));

        const newOrder = new Order({
            tableNumber,
            items,
            total,
            orderType: finalOrderType,
            customerName: finalCustomerName,
            customerPhone: finalCustomerPhone,
            customerEmail: finalCustomerEmail,
            guestId,
            deductedIngredients,
            inventoryRestored: false,
            paymentMethod: 'Pending',
            paymentStatus: 'Pending'
        });

        const savedOrder = await newOrder.save({ session });

        await session.commitTransaction();
        session.endSession();

        smsService.sendOrderUpdate(savedOrder, 'Pending');
        updateMenuAvailability(deductedForAvailability);

        const mlUrl = process.env.ML_SERVICE_URL || 'http://localhost:8500';
        axios.post(`${mlUrl.replace(/\/$/, '')}/trigger-batch`, {}, { timeout: 5000 })
            .catch(() => {});

        res.status(201).json(savedOrder);
    } catch (error) {
        await session.abortTransaction();
        session.endSession();
        const isClientErr =
            error.message.includes('Insufficient') ||
            error.message.includes('required') ||
            error.message.includes('at least 1') ||
            error.name === 'ValidationError' ||
            error.name === 'CastError';
        res.status(isClientErr ? 400 : 500).json({ message: error.message || 'Error creating order' });
    }
};

// @desc    Update an order's status (restores stock exactly once when cancelled)
// @route   PUT /api/orders/:id/status
exports.updateOrderStatus = async (req, res) => {
    const { status } = req.body;
    if (!status || !VALID_ORDER_STATUSES.includes(status)) {
        return res.status(400).json({ message: `Invalid status. Must be one of: ${VALID_ORDER_STATUSES.join(', ')}` });
    }

    if (status === 'Cancelled') {
        const session = await mongoose.startSession();
        try {
            session.startTransaction();

            const existing = await Order.findById(req.params.id).session(session);
            if (!existing) {
                await session.abortTransaction();
                session.endSession();
                return res.status(404).json({ message: 'Order not found' });
            }

            if (existing.status === 'Completed') {
                await session.abortTransaction();
                session.endSession();
                return res.status(400).json({ message: 'Cannot cancel an already completed order.' });
            }

            // Atomically claim cancellation & restoration flag so concurrent retries cannot double-restore
            const claimed = await Order.findOneAndUpdate(
                { _id: req.params.id, status: { $ne: 'Cancelled' }, inventoryRestored: { $ne: true } },
                { $set: { status: 'Cancelled', inventoryRestored: true } },
                { new: true, session }
            );

            if (!claimed) {
                await session.abortTransaction();
                session.endSession();
                const current = await Order.findById(req.params.id);
                return res.status(200).json({
                    ...current.toObject(),
                    alreadyCancelled: true,
                    message: 'Order was already cancelled; stock was not restored again.'
                });
            }

            const toRestore =
                claimed.deductedIngredients && claimed.deductedIngredients.length > 0
                    ? claimed.deductedIngredients
                    : await computeIngredientsForOrder(claimed, session);

            const availabilityUpdates = [];
            for (const entry of toRestore) {
                const qty = Number(entry.quantityDeducted || 0);
                if (qty <= 0) continue;
                const updatedInv = await Inventory.findByIdAndUpdate(
                    entry.inventoryItemId,
                    { $inc: { quantity: qty } },
                    { new: true, session }
                );
                if (updatedInv) {
                    availabilityUpdates.push({ id: updatedInv._id, remainingQty: updatedInv.quantity });
                }
            }

            await session.commitTransaction();
            session.endSession();

            smsService.sendOrderUpdate(claimed, 'Cancelled');
            updateMenuAvailability(availabilityUpdates);

            return res.status(200).json(claimed);
        } catch (error) {
            try { await session.abortTransaction(); } catch (_) {}
            session.endSession();

            if (isWriteConflictError(error)) {
                const current = await Order.findById(req.params.id);
                if (current && current.status === 'Cancelled' && current.inventoryRestored) {
                    return res.status(200).json({
                        ...current.toObject(),
                        alreadyCancelled: true,
                        message: 'Order was already cancelled concurrently; stock was not restored again.'
                    });
                }
                return res.status(409).json({ message: 'Concurrent cancellation conflict; please retry.' });
            }

            const code = error.name === 'CastError' ? 400 : 500;
            return res.status(code).json({ message: 'Error cancelling order', error: error.message });
        }
    }

    try {
        const order = await Order.findById(req.params.id);
        if (!order) {
            return res.status(404).json({ message: 'Order not found' });
        }
        if (order.status === 'Cancelled') {
            return res.status(400).json({ message: 'Cannot change status of a cancelled order.' });
        }

        order.status = status;
        const updatedOrder = await order.save();

        smsService.sendOrderUpdate(updatedOrder, status);

        if (status === 'Completed') {
            await generateBillForOrder(updatedOrder);
        }

        return res.status(200).json(updatedOrder);
    } catch (error) {
        const code = error.name === 'CastError' || error.name === 'ValidationError' ? 400 : 500;
        return res.status(code).json({ message: 'Error updating order status', error: error.message });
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

        if (paymentStatus) order.paymentStatus = paymentStatus;
        if (paymentMethod) order.paymentMethod = paymentMethod;

        const updatedOrder = await order.save();
        res.status(200).json(updatedOrder);
    } catch (error) {
        res.status(400).json({ message: 'Error updating payment status', error: error.message });
    }
};
