const mongoose = require('mongoose');

const workerApplicationSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    position: { type: String, required: true },
    experience: { type: String }, // Years or description
    resumePath: { type: String }, // Path to uploaded file
    documentPath: { type: String }, // Path to uploaded Identity/Gov doc
    status: { type: String, enum: ['Pending', 'Reviewed', 'Accepted', 'Rejected'], default: 'Pending' },
    notes: { type: String }
}, { timestamps: true });

module.exports = mongoose.model('WorkerApplication', workerApplicationSchema);
