const SibApiV3Sdk = require('sib-api-v3-sdk');

// Initialize the API client
let defaultClient = SibApiV3Sdk.ApiClient.instance;

// Set the API Key
let apiKey = defaultClient.authentications['api-key'];
apiKey.apiKey = process.env.BREVO_API_KEY;

const sendEmail = async (to, subject, text, html) => {
    let apiInstance = new SibApiV3Sdk.TransactionalEmailsApi();
    let sendSmtpEmail = new SibApiV3Sdk.SendSmtpEmail();

    sendSmtpEmail.subject = subject;
    sendSmtpEmail.htmlContent = html;
    sendSmtpEmail.sender = { "name": "Epicurean System", "email": "35shanmukhtawde@gmail.com" }; // Must match verified email
    sendSmtpEmail.to = [{ "email": to }];

    try {
        const data = await apiInstance.sendTransacEmail(sendSmtpEmail);
        console.log('Email sent successfully via Brevo/Sendinblue. Message ID: ' + (data.messageId || 'Unknown'));
        return data;
    } catch (error) {
        console.error('Error sending email:', error);
        throw error;
    }
};

module.exports = sendEmail;