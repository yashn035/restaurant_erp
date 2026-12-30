const twilio = require('twilio');
require('dotenv').config();

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const twilioPhoneNumber = process.env.TWILIO_PHONE_NUMBER; // Needs to be added to .env

const client = (accountSid && authToken) ? twilio(accountSid, authToken) : null;

// Format phone number to E.164 format
const formatPhoneNumber = (phone) => {
    if (!phone) return null;

    // Remove all non-digit characters
    const cleaned = phone.replace(/\D/g, '');

    // If already has country code (starts with 91 and is 12 digits)
    if (cleaned.startsWith('91') && cleaned.length === 12) {
        return `+${cleaned}`;
    }

    // If it's a 10-digit Indian number, add +91
    if (cleaned.length === 10) {
        return `+91${cleaned}`;
    }

    // If it already has + sign, return as is
    if (phone.startsWith('+')) {
        return phone;
    }

    // Default: assume Indian number and add +91
    return `+91${cleaned}`;
};

const sendSMS = async (to, body) => {
    if (!client) {
        console.error('Twilio client not initialized.');
        return;
    }
    if (!twilioPhoneNumber) {
        console.error('TWILIO_PHONE_NUMBER not found in .env');
        return;
    }

    // Format phone number to E.164
    const formattedPhone = formatPhoneNumber(to);

    if (!formattedPhone) {
        console.error('Invalid phone number provided');
        return;
    }

    try {
        console.log(`📤 Attempting to send SMS to ${formattedPhone}...`);
        const message = await client.messages.create({
            body: body,
            from: twilioPhoneNumber,
            to: formattedPhone
        });
        console.log(`✅ SMS sent successfully! SID: ${message.sid}`);
        console.log(`📝 Message Status: ${message.status}`);
    } catch (error) {
        console.error('❌ Failed to send SMS:', error.message);
        console.error('🔍 Twilio Error Code:', error.code);
        console.error('📖 More Info:', error.moreInfo);
    }
};

const sendOrderUpdate = async (order, status) => {
    if (!order.customerPhone) return;

    let message = '';
    const customerName = order.customerName || 'Valued Customer';
    const amount = order.total ? ` Total: Rs. ${order.total}` : '';

    if (status === 'Preparing') {
        message = `Hi ${customerName}! Your order is now being prepared by our chefs.${amount} We'll notify you when it's ready. Thank you!`;
    } else if (status === 'Completed') {
        message = `Hi ${customerName}! Your order is ready!${amount} Please come pick it up or we'll serve it to your table. Thank you for choosing us!`;
    } else if (status === 'Pending') {
        message = `Hi ${customerName}! We've received your order.${amount} Our kitchen will start preparing it shortly. Thank you!`;
    }

    if (message) {
        await sendSMS(order.customerPhone, message);
    }
};

module.exports = { sendSMS, sendOrderUpdate };
