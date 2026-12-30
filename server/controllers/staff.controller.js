const Staff = require('../models/staff.model');

exports.getStaff = async (req, res) => {
    try {
        res.status(200).json(await Staff.find().sort({ name: 1 }));
    } catch (err) {
        res.status(500).json({ message: 'Error fetching staff', error: err.message });
    }
};
exports.createStaff = async (req, res) => {
    try {
        res.status(201).json(await new Staff(req.body).save());
    } catch (err) {
        const status = err.name === 'ValidationError' || err.code === 11000 ? 400 : 500;
        res.status(status).json({ message: 'Error creating staff', error: err.message });
    }
};
exports.updateStaff = async (req, res) => {
    try {
        const updated = await Staff.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
        if (!updated) return res.status(404).json({ message: 'Staff not found' });
        res.status(200).json(updated);
    } catch (err) {
        const status = err.name === 'ValidationError' || err.name === 'CastError' ? 400 : 500;
        res.status(status).json({ message: 'Error updating staff', error: err.message });
    }
};
exports.deleteStaff = async (req, res) => {
    try {
        const deleted = await Staff.findByIdAndDelete(req.params.id);
        if (!deleted) return res.status(404).json({ message: 'Staff not found' });
        res.status(204).send();
    } catch (err) {
        res.status(400).json({ message: 'Error deleting staff', error: err.message });
    }
};
