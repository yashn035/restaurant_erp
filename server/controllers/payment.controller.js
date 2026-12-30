const Payment = require('../models/payment.model');
const Order = require('../models/order.model');
const Bill = require('../models/bill.model');
const Razorpay = require('razorpay');
const crypto = require('crypto');

// Initialize Razorpay instance
const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID || '',
    key_secret: process.env.RAZORPAY_KEY_SECRET || ''
});

// @desc    Create Razorpay order for payment
// @route   POST /api/payments/create-order
exports.createPaymentOrder = async (req, res) => {
    try {
        const { orderId, amount } = req.body;

        // Validate order exists
        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ message: 'Order not found' });
        }

        // Create Razorpay order
        const options = {
            amount: Math.round(amount * 100), // Razorpay expects amount in paise (integer)
            currency: 'INR',
            receipt: `order_${orderId}`,
            notes: {
                orderId: orderId.toString(),
                tableNumber: order.tableNumber
            }
        };

        const razorpayOrder = await razorpay.orders.create(options);

        // Create payment record
        const payment = new Payment({
            orderId,
            amount,
            paymentMethod: 'Pay Here',
            paymentGateway: 'Razorpay',
            razorpayOrderId: razorpayOrder.id,
            status: 'Pending'
        });

        await payment.save();

        res.status(201).json({
            success: true,
            razorpayOrderId: razorpayOrder.id,
            amount: razorpayOrder.amount,
            currency: razorpayOrder.currency,
            keyId: process.env.RAZORPAY_KEY_ID || ''
        });
    } catch (error) {
        console.error('Error creating payment order:', error);
        res.status(500).json({ message: 'Error creating payment order', error: error.message });
    }
};

// @desc    Verify Razorpay payment signature
// @route   POST /api/payments/verify
exports.verifyPayment = async (req, res) => {
    try {
        const { razorpayOrderId, razorpayPaymentId, razorpaySignature, orderId } = req.body;

        // Verify signature
        const sign = razorpayOrderId + '|' + razorpayPaymentId;
        const expectedSign = crypto
            .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || '')
            .update(sign.toString())
            .digest('hex');

        if (razorpaySignature !== expectedSign) {
            return res.status(400).json({ success: false, message: 'Invalid payment signature' });
        }

        // Update payment record
        const payment = await Payment.findOne({ razorpayOrderId });
        if (payment) {
            payment.razorpayPaymentId = razorpayPaymentId;
            payment.razorpaySignature = razorpaySignature;
            payment.status = 'Completed';
            payment.paidAt = new Date();
            await payment.save();
        }

        // Update order
        const order = await Order.findById(orderId);
        if (order) {
            order.paymentStatus = 'Completed';
            order.paymentMethod = 'Pay Here';
            await order.save();
        }

        // Update or Create Bill
        let bill = await Bill.findOne({ orderId });
        if (!bill) {
            // Generate new bill if it doesn't exist
            const GST_RATE = 0.05;
            const subTotal = order.total;
            const gstAmount = subTotal * GST_RATE;
            const grandTotal = subTotal + gstAmount;
            const billNumber = `BILL-${Date.now()}-${order._id.toString().slice(-4)}`;

            bill = new Bill({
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
                paymentStatus: 'Completed',
                paymentMethod: 'Pay Here',
                paymentId: razorpayPaymentId,
                paidAt: new Date()
            });
            await bill.save();
        } else {
            bill.paymentStatus = 'Completed';
            bill.paymentMethod = 'Pay Here';
            bill.paymentId = razorpayPaymentId;
            bill.paidAt = new Date();
            await bill.save();
        }

        res.status(200).json({
            success: true,
            message: 'Payment verified successfully',
            paymentId: razorpayPaymentId
        });
    } catch (error) {
        console.error('Error verifying payment:', error);
        res.status(500).json({ message: 'Error verifying payment', error: error.message });
    }
};

// @desc    Update payment status (for "Pay at Counter" option)
// @route   PUT /api/payments/:orderId/status
exports.updatePaymentStatus = async (req, res) => {
    try {
        const { orderId } = req.params;
        const { paymentMethod, paymentStatus } = req.body;

        // Update order
        const order = await Order.findById(orderId);
        if (!order) {
            return res.status(404).json({ message: 'Order not found' });
        }

        order.paymentMethod = paymentMethod;
        order.paymentStatus = paymentStatus || 'Pending';
        await order.save();

        // Update or create bill
        let bill = await Bill.findOne({ orderId });
        if (!bill) {
            // Generate new bill if it doesn't exist
            const GST_RATE = 0.05;
            const subTotal = order.total;
            const gstAmount = subTotal * GST_RATE;
            const grandTotal = subTotal + gstAmount;
            const billNumber = `BILL-${Date.now()}-${order._id.toString().slice(-4)}`;

            bill = new Bill({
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
                paymentStatus: paymentStatus || 'Pending',
                paymentMethod: paymentMethod,
                paidAt: paymentStatus === 'Completed' ? new Date() : undefined
            });
            await bill.save();
        } else {
            bill.paymentMethod = paymentMethod;
            bill.paymentStatus = paymentStatus || 'Pending';
            if (paymentStatus === 'Completed') {
                bill.paidAt = new Date();
            }
            await bill.save();
        }

        // Create payment record for counter payment
        if (paymentMethod === 'Pay at Counter') {
            const existingPayment = await Payment.findOne({ orderId });
            if (!existingPayment) {
                const payment = new Payment({
                    orderId,
                    billId: bill?._id,
                    amount: order.total,
                    paymentMethod: 'Pay at Counter',
                    paymentGateway: 'Cash',
                    status: paymentStatus || 'Pending'
                });
                await payment.save();
            }
        }

        res.status(200).json({
            success: true,
            message: 'Payment status updated',
            order,
            bill
        });
    } catch (error) {
        console.error('Error updating payment status:', error);
        res.status(500).json({ message: 'Error updating payment status', error: error.message });
    }
};

// @desc    Get payment details for an order
// @route   GET /api/payments/:orderId
exports.getPaymentDetails = async (req, res) => {
    try {
        const { orderId } = req.params;

        const payment = await Payment.findOne({ orderId }).populate('orderId billId');

        if (!payment) {
            return res.status(404).json({ message: 'Payment not found' });
        }

        res.status(200).json(payment);
    } catch (error) {
        console.error('Error fetching payment details:', error);
        res.status(500).json({ message: 'Error fetching payment details', error: error.message });
    }
};

// @desc    Get bill by order ID
// @route   GET /api/payments/bill/:orderId
exports.getBillByOrderId = async (req, res) => {
    try {
        const { orderId } = req.params;

        const bill = await Bill.findOne({ orderId }).populate('orderId');

        if (!bill) {
            return res.status(404).json({ message: 'Bill not found' });
        }

        res.status(200).json(bill);
    } catch (error) {
        console.error('Error fetching bill:', error);
        res.status(500).json({ message: 'Error fetching bill', error: error.message });
    }
};
