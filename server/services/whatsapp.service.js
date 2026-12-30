const twilio = require('twilio');
require('dotenv').config();

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const twilioWhatsAppNumber = process.env.TWILIO_WHATSAPP_NUMBER;

// Initialize the Twilio client, but only if credentials are provided
const client = (accountSid && authToken) ? twilio(accountSid, authToken) : null;

const sendMessage = async (to, body) => {
    if (!client) {
        console.error('Twilio client is not initialized. Please check your .env file.');
        return { success: false, error: 'Twilio service is not configured.' };
    }
    try {
        await client.messages.create({
            from: twilioWhatsAppNumber,
            to: `whatsapp:${to}`, // 'to' should be in E.164 format, e.g., +919876543210
            body: body,
        });
        console.log(`WhatsApp message sent to ${to}`);
        return { success: true };
    } catch (error) {
        console.error('Failed to send WhatsApp message:', error.message);
        return { success: false, error: error.message };
    }
};

module.exports = { sendMessage };
