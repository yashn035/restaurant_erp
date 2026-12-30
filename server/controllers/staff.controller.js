const Staff = require('../models/staff.model');

exports.getStaff = async (req, res) => res.status(200).json(await Staff.find().sort({ name: 1 }));
exports.createStaff = async (req, res) => res.status(201).json(await new Staff(req.body).save());
exports.updateStaff = async (req, res) => {
    const updated = await Staff.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!updated) return res.status(404).json({ message: 'Staff not found' });
    res.status(200).json(updated);
};
exports.deleteStaff = async (req, res) => {
    const deleted = await Staff.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Staff not found' });
    res.status(204).send();
};
