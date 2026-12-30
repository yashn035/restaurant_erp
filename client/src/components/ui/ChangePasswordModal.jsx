import React, { useState } from 'react';
import Modal from './Modal';
import { Lock, Eye, EyeOff, CheckCircle2, AlertCircle } from 'lucide-react';

const ChangePasswordModal = ({ isOpen, onClose, onSubmit, userType = 'guest' }) => {
    const [formData, setFormData] = useState({
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
    });
    const [showPasswords, setShowPasswords] = useState({
        current: false,
        new: false,
        confirm: false
    });
    const [errors, setErrors] = useState({});
    const [isSubmitting, setIsSubmitting] = useState(false);

    const validatePassword = (password) => {
        const errors = [];
        if (password.length < 6) errors.push('At least 6 characters');
        if (!/[A-Z]/.test(password)) errors.push('One uppercase letter');
        if (!/[a-z]/.test(password)) errors.push('One lowercase letter');
        if (!/[0-9]/.test(password)) errors.push('One number');
        return errors;
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));

        // Clear errors for this field
        setErrors(prev => ({ ...prev, [name]: null }));

        // Validate new password in real-time
        if (name === 'newPassword') {
            const validationErrors = validatePassword(value);
            if (validationErrors.length > 0) {
                setErrors(prev => ({ ...prev, newPassword: validationErrors }));
            }
        }

        // Check if passwords match
        if (name === 'confirmPassword' || name === 'newPassword') {
            const newPass = name === 'newPassword' ? value : formData.newPassword;
            const confirmPass = name === 'confirmPassword' ? value : formData.confirmPassword;

            if (confirmPass && newPass !== confirmPass) {
                setErrors(prev => ({ ...prev, confirmPassword: 'Passwords do not match' }));
            } else {
                setErrors(prev => ({ ...prev, confirmPassword: null }));
            }
        }
    };

    const togglePasswordVisibility = (field) => {
        setShowPasswords(prev => ({ ...prev, [field]: !prev[field] }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        // Final validation
        const newPasswordErrors = validatePassword(formData.newPassword);
        if (newPasswordErrors.length > 0) {
            setErrors({ newPassword: newPasswordErrors });
            return;
        }

        if (formData.newPassword !== formData.confirmPassword) {
            setErrors({ confirmPassword: 'Passwords do not match' });
            return;
        }

        if (formData.currentPassword === formData.newPassword) {
            setErrors({ newPassword: ['New password must be different from current password'] });
            return;
        }

        setIsSubmitting(true);
        try {
            await onSubmit(formData.currentPassword, formData.newPassword);
            // Reset form
            setFormData({ currentPassword: '', newPassword: '', confirmPassword: '' });
            setErrors({});
            onClose();
        } catch (error) {
            setErrors({ submit: error.message || 'Failed to change password' });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleClose = () => {
        setFormData({ currentPassword: '', newPassword: '', confirmPassword: '' });
        setErrors({});
        setShowPasswords({ current: false, new: false, confirm: false });
        onClose();
    };

    const PasswordStrengthIndicator = ({ password }) => {
        const errors = validatePassword(password);
        const strength = 4 - errors.length;

        if (!password) return null;

        const strengthColors = ['bg-red-500', 'bg-orange-500', 'bg-yellow-500', 'bg-lime-500', 'bg-green-500'];
        const strengthLabels = ['Very Weak', 'Weak', 'Fair', 'Good', 'Strong'];

        return (
            <div className="mt-2">
                <div className="flex gap-1 mb-1 bg-slate-800/50 p-1 rounded-full">
                    {[0, 1, 2, 3, 4].map((i) => (
                        <div
                            key={i}
                            className={`h-1.5 flex-1 rounded-full transition-all ${i < strength ? strengthColors[strength] : 'bg-slate-700'
                                }`}
                        />
                    ))}
                </div>
                <p className="text-xs text-slate-400 mt-1">{strengthLabels[strength]}</p>
                {errors.length > 0 && (
                    <ul className="text-xs text-red-400 mt-1 space-y-0.5">
                        {errors.map((error, idx) => (
                            <li key={idx}>• {error}</li>
                        ))}
                    </ul>
                )}
            </div>
        );
    };

    return (
        <Modal isOpen={isOpen} onClose={handleClose} title="Change Password">
            <form onSubmit={handleSubmit} className="space-y-5">
                {errors.submit && (
                    <div className="bg-red-500/10 border border-red-500/20 text-red-400 px-4 py-3 rounded-xl flex items-start gap-2 text-sm">
                        <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
                        <span>{errors.submit}</span>
                    </div>
                )}

                {/* Current Password */}
                <div>
                    <label className="block text-sm font-bold text-slate-300 mb-2 ml-1">
                        Current Password
                    </label>
                    <div className="relative group">
                        <Lock className="absolute left-3 top-3.5 text-slate-500 group-focus-within:text-amber-500 transition-colors" size={18} />
                        <input
                            type={showPasswords.current ? 'text' : 'password'}
                            name="currentPassword"
                            value={formData.currentPassword}
                            onChange={handleChange}
                            className="w-full bg-slate-800/50 border border-white/10 rounded-xl pl-10 pr-12 py-3 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition-all placeholder-slate-500"
                            placeholder="Enter current password"
                            required
                            autoComplete="current-password"
                        />
                        <button
                            type="button"
                            onClick={() => togglePasswordVisibility('current')}
                            className="absolute right-3 top-3.5 text-slate-500 hover:text-slate-300 transition-colors"
                        >
                            {showPasswords.current ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                    </div>
                </div>

                {/* New Password */}
                <div>
                    <label className="block text-sm font-bold text-slate-300 mb-2 ml-1">
                        New Password
                    </label>
                    <div className="relative group">
                        <Lock className="absolute left-3 top-3.5 text-slate-500 group-focus-within:text-amber-500 transition-colors" size={18} />
                        <input
                            type={showPasswords.new ? 'text' : 'password'}
                            name="newPassword"
                            value={formData.newPassword}
                            onChange={handleChange}
                            className={`w-full bg-slate-800/50 border rounded-xl pl-10 pr-12 py-3 text-white focus:outline-none focus:ring-2 transition-all placeholder-slate-500 ${errors.newPassword
                                    ? 'border-red-500/30 focus:border-red-500 focus:ring-red-500/20'
                                    : 'border-white/10 focus:border-amber-500 focus:ring-amber-500/50'
                                }`}
                            placeholder="Enter new password"
                            required
                            autoComplete="new-password"
                        />
                        <button
                            type="button"
                            onClick={() => togglePasswordVisibility('new')}
                            className="absolute right-3 top-3.5 text-slate-500 hover:text-slate-300 transition-colors"
                        >
                            {showPasswords.new ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                    </div>
                    <PasswordStrengthIndicator password={formData.newPassword} />
                </div>

                {/* Confirm Password */}
                <div>
                    <label className="block text-sm font-bold text-slate-300 mb-2 ml-1">
                        Confirm New Password
                    </label>
                    <div className="relative group">
                        <Lock className="absolute left-3 top-3.5 text-slate-500 group-focus-within:text-amber-500 transition-colors" size={18} />
                        <input
                            type={showPasswords.confirm ? 'text' : 'password'}
                            name="confirmPassword"
                            value={formData.confirmPassword}
                            onChange={handleChange}
                            className={`w-full bg-slate-800/50 border rounded-xl pl-10 pr-12 py-3 text-white focus:outline-none focus:ring-2 transition-all placeholder-slate-500 ${errors.confirmPassword
                                    ? 'border-red-500/30 focus:border-red-500 focus:ring-red-500/20'
                                    : 'border-white/10 focus:border-amber-500 focus:ring-amber-500/50'
                                }`}
                            placeholder="Confirm new password"
                            required
                            autoComplete="new-password"
                        />
                        <button
                            type="button"
                            onClick={() => togglePasswordVisibility('confirm')}
                            className="absolute right-3 top-3.5 text-slate-500 hover:text-slate-300 transition-colors"
                        >
                            {showPasswords.confirm ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                    </div>
                    {errors.confirmPassword && (
                        <p className="text-xs text-red-400 mt-2 ml-1">• {errors.confirmPassword}</p>
                    )}
                    {!errors.confirmPassword && formData.confirmPassword && formData.newPassword === formData.confirmPassword && (
                        <p className="text-xs text-emerald-400 mt-2 ml-1 flex items-center gap-1 font-medium">
                            <CheckCircle2 size={14} /> Passwords match
                        </p>
                    )}
                </div>

                {/* Buttons */}
                <div className="flex gap-3 pt-2">
                    <button
                        type="button"
                        onClick={handleClose}
                        className="flex-1 px-4 py-3 border border-white/10 text-slate-300 rounded-xl hover:bg-white/5 font-bold transition-all disabled:opacity-50"
                        disabled={isSubmitting}
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        className="flex-1 px-4 py-3 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-slate-950 rounded-xl font-bold transition-all shadow-lg shadow-amber-900/20 disabled:opacity-50 disabled:cursor-not-allowed transform active:scale-95"
                        disabled={isSubmitting || Object.keys(errors).some(key => errors[key])}
                    >
                        {isSubmitting ? 'Updating...' : 'Update Password'}
                    </button>
                </div>
            </form>
        </Modal>
    );
};

export default ChangePasswordModal;
