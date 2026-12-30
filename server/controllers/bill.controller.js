const Bill = require('../models/bill.model');
const { sendMessage } = require('../services/whatsapp.service'); // Import the new service

// @desc    Get a bill for a specific order
// @route   GET /api/bills/order/:orderId
exports.getBillByOrderId = async (req, res) => {
    try {
        const bill = await Bill.findOne({ orderId: req.params.orderId });
        if (!bill) {
            return res.status(404).json({ message: 'Bill not found for this order.' });
        }
        res.status(200).json(bill);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching bill', error: error.message });
    }
};


// --- NEW FUNCTION TO SEND BILL VIA WHATSAPP ---
// @desc    Send a bill via WhatsApp
// @route   POST /api/bills/:id/send-whatsapp
exports.sendBillWhatsApp = async (req, res) => {
    try {
        const { phoneNumber } = req.body;
        if (!phoneNumber) {
            return res.status(400).json({ message: 'Phone number is required.' });
        }

        const bill = await Bill.findById(req.params.id);
        if (!bill) {
            return res.status(404).json({ message: 'Bill not found.' });
        }

        // Format a user-friendly message for WhatsApp
        let messageBody = `Thank you for dining at *Epicurean*!\n\n`;
        messageBody += `🧾 Bill No: *${bill.billNumber}*\n`;
        messageBody += `🗓️ Date: ${new Date(bill.billedAt).toLocaleDateString()}\n\n`;
        messageBody += `*Your Items:*\n`;
        bill.items.forEach(item => {
            messageBody += `• ${item.name} (x${item.quantity}) - ₹${item.total.toFixed(2)}\n`;
        });
        messageBody += `\nSubtotal: ₹${bill.subTotal.toFixed(2)}\n`;
        messageBody += `GST (${bill.taxes.gst.rate}%): ₹${bill.taxes.gst.amount.toFixed(2)}\n`;
        messageBody += `*Grand Total: ₹${bill.grandTotal.toFixed(2)}*\n\n`;
        messageBody += `We look forward to serving you again!`;

        const result = await sendMessage(phoneNumber, messageBody);

        if (result.success) {
            res.status(200).json({ message: 'Bill sent successfully via WhatsApp.' });
        } else {
            res.status(500).json({ message: 'Failed to send WhatsApp message.', error: result.error });
        }

    } catch (error) {
        console.error('Error in sendBillWhatsApp controller:', error);
        res.status(500).json({ message: 'Server error while sending bill.' });
    }
};

