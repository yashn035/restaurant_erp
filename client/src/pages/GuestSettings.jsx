import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { getGuestProfile, changeGuestPassword, updateGuestProfile, requestContactUpdate, verifyContactUpdate } from '../services/api';
import { useToast } from '../context/ToastContext';
import { ChevronLeft, User, Mail, Phone, Key, Save, X, LogOut } from 'lucide-react';
import ChangePasswordModal from '../components/ui/ChangePasswordModal';

const GuestSettings = () => {
    const navigate = useNavigate();
    const { showToast } = useToast();
    const [profile, setProfile] = useState({ name: '', email: '', phone: '' });
    const [editedProfile, setEditedProfile] = useState({ name: '', email: '', phone: '' });
    const [isEditing, setIsEditing] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

    // OTP State
    const [isOtpModalOpen, setIsOtpModalOpen] = useState(false);
    const [otp, setOtp] = useState('');
    const [otpLoading, setOtpLoading] = useState(false);

    // Form helpers for cleaner JSX
    const formData = isEditing ? editedProfile : profile;
    const handleChange = (e) => {
        setEditedProfile({ ...editedProfile, [e.target.name]: e.target.value });
    };

    useEffect(() => {
        fetchProfile();
    }, []);

    const fetchProfile = async () => {
        try {
            const token = localStorage.getItem('guestToken');
            const response = await getGuestProfile(token);
            setProfile(response.data);
            setEditedProfile(response.data);
        } catch (error) {
            console.error('Failed to fetch profile', error);
            showToast('Failed to load profile', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    const handleEdit = () => {
        setIsEditing(true);
        setEditedProfile(profile);
    };

    const handleCancel = () => {
        setIsEditing(false);
        setEditedProfile(profile);
    };

    const handleSave = async () => {
        setIsSaving(true);
        try {
            // Check for changes
            const nameChanged = editedProfile.name !== profile.name;
            const emailChanged = editedProfile.email !== profile.email;
            const phoneChanged = editedProfile.phone !== profile.phone;

            if (!nameChanged && !emailChanged && !phoneChanged) {
                setIsEditing(false);
                return;
            }

            // 1. Handle Contact Updates (Email/Phone) -> Requires OTP
            if (emailChanged || phoneChanged) {
                const contactUpdates = {};
                if (emailChanged) contactUpdates.email = editedProfile.email;
                if (phoneChanged) contactUpdates.phone = editedProfile.phone;

                await requestContactUpdate(contactUpdates);
                setIsOtpModalOpen(true);
                showToast('OTP sent to your contact method', 'success');
                setIsSaving(false); // Stop saving state, wait for OTP
                return;
            }

            // 2. Handle Name Update (Once every 30 days)
            if (nameChanged) {
                const response = await updateGuestProfile({ name: editedProfile.name });
                updateLocalProfile(response.data.guest);
                setIsEditing(false);
                showToast('Name updated successfully!', 'success');
            }

        } catch (error) {
            showToast(error.response?.data?.message || 'Failed to update profile', 'error');
            // If name update failed, we might want to revert the name in editedProfile or keep it for user to fix
        } finally {
            setIsSaving(false);
        }
    };

    const handleVerifyOtp = async () => {
        setOtpLoading(true);
        try {
            const response = await verifyContactUpdate(otp);
            updateLocalProfile(response.data.guest);
            setIsOtpModalOpen(false);
            setOtp('');
            setIsEditing(false);
            showToast('Contact details updated successfully!', 'success');

            // If name was also changed, we might need to update it separately or warn user
            // For now, let's assume they handle one type of critical update at a time or they can update name after.
            if (editedProfile.name !== profile.name && (editedProfile.email !== profile.email || editedProfile.phone !== profile.phone)) {
                // Try to update name silently or notify user
                try {
                    const nameResponse = await updateGuestProfile({ name: editedProfile.name });
                    updateLocalProfile(nameResponse.data.guest);
                    showToast('Name also updated!', 'success');
                } catch (nameError) {
                    showToast(nameError.response?.data?.message || 'Contact updated, but Name update failed (limit reached)', 'warning');
                }
            }

        } catch (error) {
            showToast(error.response?.data?.message || 'Invalid OTP', 'error');
        } finally {
            setOtpLoading(false);
        }
    };

    const updateLocalProfile = (userData) => {
        setProfile(userData);
        setEditedProfile(userData);
        const storedUser = localStorage.getItem('guestUser');
        if (storedUser) {
            const current = JSON.parse(storedUser);
            localStorage.setItem('guestUser', JSON.stringify({ ...current, ...userData }));
        }
    };

    const handlePasswordChange = async (currentPassword, newPassword) => {
        try {
            await changeGuestPassword(currentPassword, newPassword);
            showToast('Password changed successfully!', 'success');
        } catch (error) {
            throw new Error(error.response?.data?.message || 'Failed to change password');
        }
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-slate-950">
                <div className="text-center">
                    <div className="w-16 h-16 border-4 border-slate-800 border-t-amber-500 rounded-full animate-spin mx-auto mb-4"></div>
                    <p className="text-slate-400">Loading settings...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-950 pb-20 md:pb-0">
            {/* Header */}
            <div className="bg-slate-900/80 backdrop-blur-md border-b border-white/10 sticky top-0 z-10">
                <div className="max-w-3xl mx-auto px-4 py-4 flex items-center gap-4">
                    <button
                        onClick={() => navigate(-1)}
                        className="p-2 hover:bg-white/5 rounded-full transition-colors text-slate-400 hover:text-white"
                    >
                        <ChevronLeft size={24} />
                    </button>
                    <h1 className="text-xl font-bold text-white font-serif tracking-wide">Account Settings</h1>
                </div>
            </div>

            <main className="max-w-3xl mx-auto px-4 py-8 space-y-6">

                {/* Profile Card */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-slate-900/50 backdrop-blur-md rounded-2xl shadow-lg border border-white/5 overflow-hidden"
                >
                    <div className="p-6 border-b border-white/5 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-amber-500 border border-white/5">
                                <User size={20} />
                            </div>
                            <div>
                                <h2 className="text-lg font-bold text-white">Profile Information</h2>
                                <p className="text-slate-500 text-sm">Manage your personal details</p>
                            </div>
                        </div>
                        {!isEditing && (
                            <button
                                onClick={handleEdit}
                                className="text-amber-500 font-medium text-sm hover:text-amber-400 hover:bg-amber-500/10 px-3 py-1.5 rounded-lg transition-colors border border-transparent hover:border-amber-500/20"
                            >
                                Edit
                            </button>
                        )}
                    </div>

                    <div className="p-6 space-y-6">
                        {/* Avatar Placeholder (Visual only) */}
                        <div className="flex justify-center pb-4">
                            <div className="w-24 h-24 rounded-full bg-gradient-to-br from-slate-800 to-slate-900 flex items-center justify-center text-slate-500 border-4 border-slate-950 shadow-2xl relative ring-1 ring-white/10">
                                <span className="text-3xl font-bold text-amber-500">
                                    {formData.name ? formData.name.charAt(0).toUpperCase() : <User size={40} />}
                                </span>
                                {isEditing && (
                                    <div className="absolute bottom-0 right-0 bg-amber-500 text-slate-900 p-1.5 rounded-full shadow-lg border-2 border-slate-900">
                                        <div className="w-4 h-4" /> {/* Placeholder for camera/upload icon if added future */}
                                        <Save size={12} />
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="grid gap-6 md:grid-cols-2">
                            <div className="space-y-2">
                                <label className="text-sm font-semibold text-slate-400 flex items-center gap-2">
                                    <User size={16} className="text-slate-600" /> Full Name
                                </label>
                                <input
                                    type="text"
                                    name="name"
                                    value={formData.name}
                                    onChange={handleChange}
                                    disabled={!isEditing}
                                    className={`w-full px-4 py-2.5 rounded-xl text-white transition-all ${isEditing
                                        ? 'bg-slate-800 ring-1 ring-slate-700 focus:ring-2 focus:ring-amber-500 hover:ring-slate-600 shadow-sm'
                                        : 'bg-transparent border border-white/5 text-slate-300'
                                        }`}
                                    placeholder="Enter your name"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-semibold text-slate-400 flex items-center gap-2">
                                    <Mail size={16} className="text-slate-600" /> Email Address
                                </label>
                                <input
                                    type="email"
                                    name="email"
                                    value={formData.email}
                                    onChange={handleChange}
                                    disabled={!isEditing}
                                    className={`w-full px-4 py-2.5 rounded-xl text-white transition-all ${isEditing
                                        ? 'bg-slate-800 ring-1 ring-slate-700 focus:ring-2 focus:ring-amber-500 hover:ring-slate-600 shadow-sm'
                                        : 'bg-transparent border border-white/5 text-slate-300'
                                        }`}
                                    placeholder="your@email.com"
                                />
                            </div>

                            <div className="space-y-2 md:col-span-2">
                                <label className="text-sm font-semibold text-slate-400 flex items-center gap-2">
                                    <Phone size={16} className="text-slate-600" /> Phone Number
                                </label>
                                <input
                                    type="tel"
                                    name="phone"
                                    value={formData.phone}
                                    onChange={handleChange}
                                    disabled={!isEditing}
                                    className={`w-full px-4 py-2.5 rounded-xl text-white transition-all ${isEditing
                                        ? 'bg-slate-800 ring-1 ring-slate-700 focus:ring-2 focus:ring-amber-500 hover:ring-slate-600 shadow-sm'
                                        : 'bg-transparent border border-white/5 text-slate-300'
                                        }`}
                                    placeholder="Your phone number"
                                />
                            </div>
                        </div>

                        {isEditing && (
                            <div className="flex gap-3 pt-4 border-t border-white/5 justify-end">
                                <button
                                    onClick={handleCancel}
                                    className="px-5 py-2.5 text-slate-400 hover:bg-white/5 rounded-xl font-medium transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleSave}
                                    disabled={isSaving}
                                    className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-900 rounded-xl font-medium shadow-lg shadow-amber-500/20 transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-70 flex items-center gap-2"
                                >
                                    {isSaving ? (
                                        <>Saving...</>
                                    ) : (
                                        <>
                                            <Save size={18} /> Save Changes
                                        </>
                                    )}
                                </button>
                            </div>
                        )}
                    </div>
                </motion.div>

                {/* Security Card */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="bg-slate-900/50 backdrop-blur-md rounded-2xl shadow-lg border border-white/5 overflow-hidden"
                >
                    <div className="p-6 border-b border-white/5 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-rose-500 border border-white/5">
                            <Key size={20} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-white">Security</h2>
                            <p className="text-slate-500 text-sm">Update your password</p>
                        </div>
                    </div>

                    <div className="p-6 space-y-4">
                        <button
                            onClick={() => setIsPasswordModalOpen(true)}
                            className="w-full flex items-center justify-between p-4 rounded-xl border border-white/5 hover:border-amber-500/30 hover:bg-white/5 transition-all group"
                        >
                            <div className="flex items-center gap-3">
                                <div className="bg-slate-800 p-2 rounded-lg group-hover:bg-slate-700 transition-colors">
                                    <Key size={20} className="text-slate-400 group-hover:text-amber-500" />
                                </div>
                                <div className="text-left">
                                    <span className="block font-semibold text-slate-200 group-hover:text-amber-400 transition-colors">Change Password</span>
                                    <span className="text-xs text-slate-500">Update your account password safely</span>
                                </div>
                            </div>
                            <ChevronLeft size={20} className="rotate-180 text-slate-600 group-hover:text-amber-500" />
                        </button>
                    </div>
                </motion.div>

                <button
                    onClick={() => {
                        localStorage.removeItem('guestToken');
                        localStorage.removeItem('guestUser');
                        navigate('/');
                        window.location.reload();
                    }}
                    className="w-full p-4 rounded-2xl border border-white/10 bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-red-400 hover:border-red-500/30 transition-all shadow-lg font-medium flex items-center justify-center gap-2 group"
                >
                    <LogOut size={20} className="text-slate-600 group-hover:text-red-500 transition-colors" />
                    Sign Out
                </button>

            </main>

            <ChangePasswordModal
                isOpen={isPasswordModalOpen}
                onClose={() => setIsPasswordModalOpen(false)}
                onSubmit={handlePasswordChange}
                userType="guest"
            />

            {/* OTP Verification Modal */}
            {isOtpModalOpen && (
                <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="bg-slate-900 border border-white/10 rounded-2xl shadow-xl max-w-md w-full overflow-hidden"
                    >
                        <div className="p-6 border-b border-white/10 flex justify-between items-center">
                            <h3 className="text-lg font-bold text-white">Verify Update</h3>
                            <button onClick={() => setIsOtpModalOpen(false)} className="text-slate-400 hover:text-white">
                                <X size={20} />
                            </button>
                        </div>
                        <div className="p-6 space-y-4">
                            <div className="bg-amber-500/10 text-amber-500 p-4 rounded-xl text-sm border border-amber-500/20">
                                We've sent a 6-digit verification code to your contact method to confirm this change.
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-400 mb-2">Enter OTP</label>
                                <input
                                    type="text"
                                    value={otp}
                                    onChange={(e) => setOtp(e.target.value)}
                                    className="w-full px-4 py-3 text-center text-2xl tracking-widest border border-slate-700 bg-slate-800 text-white rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
                                    placeholder="000000"
                                    maxLength={6}
                                />
                            </div>
                            <button
                                onClick={handleVerifyOtp}
                                disabled={otpLoading || otp.length !== 6}
                                className="w-full py-3 bg-amber-500 text-slate-900 rounded-xl font-bold hover:bg-amber-400 transition-colors disabled:opacity-50"
                            >
                                {otpLoading ? 'Verifying...' : 'Verify & Update'}
                            </button>
                        </div>
                    </motion.div>
                </div>
            )}
        </div>
    );
};

export default GuestSettings;
