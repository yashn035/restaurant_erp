import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { changeWorkerPassword } from '../services/api';
import { useToast } from '../context/ToastContext';
import { ChevronLeft, User, Mail, Briefcase, Clock, Key } from 'lucide-react';
import ChangePasswordModal from '../components/ui/ChangePasswordModal';

const WorkerSettings = () => {
    const navigate = useNavigate();
    const { showToast } = useToast();
    const [user, setUser] = useState(null);
    const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

    useEffect(() => {
        const storedUser = localStorage.getItem('workerUser');
        if (!storedUser) {
            navigate('/worker/login');
            return;
        }
        setUser(JSON.parse(storedUser));
    }, [navigate]);

    const handlePasswordChange = async (currentPassword, newPassword) => {
        try {
            await changeWorkerPassword(currentPassword, newPassword);
            showToast('Password changed successfully!', 'success');
        } catch (error) {
            throw new Error(error.response?.data?.message || 'Failed to change password');
        }
    };

    if (!user) {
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
                <div className="max-w-2xl mx-auto px-4 h-16 flex items-center justify-between">
                    <button
                        onClick={() => navigate('/worker/dashboard')}
                        className="p-2 -ml-2 text-slate-400 hover:text-white hover:bg-white/5 rounded-full transition-colors"
                    >
                        <ChevronLeft size={24} />
                    </button>
                    <h1 className="text-lg font-bold text-white font-serif tracking-wide">Settings</h1>
                    <div className="w-10"></div>
                </div>
            </div>

            {/* Content */}
            <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">
                {/* Profile Section (Read-Only) */}
                <div className="bg-slate-900/50 backdrop-blur-md rounded-2xl shadow-xl border border-white/5 overflow-hidden">
                    <div className="bg-gradient-to-r from-slate-900 to-slate-800 p-6 border-b border-white/5">
                        <h2 className="text-xl font-bold flex items-center gap-2 text-white">
                            <User size={24} className="text-amber-500" />
                            Profile Information
                        </h2>
                        <p className="text-slate-400 text-sm mt-1">Your work profile details</p>
                    </div>

                    <div className="p-6 space-y-4">
                        {/* Name */}
                        <div>
                            <label className="block text-sm font-medium text-slate-400 mb-2">
                                Full Name
                            </label>
                            <div className="relative">
                                <User className="absolute left-3 top-3 text-slate-500" size={20} />
                                <input
                                    type="text"
                                    value={user.name}
                                    disabled
                                    className="w-full pl-10 pr-4 py-2.5 border border-white/10 rounded-xl bg-slate-800/50 text-slate-300 cursor-not-allowed"
                                />
                            </div>
                        </div>

                        {/* Email */}
                        <div>
                            <label className="block text-sm font-medium text-slate-400 mb-2">
                                Email Address
                            </label>
                            <div className="relative">
                                <Mail className="absolute left-3 top-3 text-slate-500" size={20} />
                                <input
                                    type="email"
                                    value={user.email || 'Not available'}
                                    disabled
                                    className="w-full pl-10 pr-4 py-2.5 border border-white/10 rounded-xl bg-slate-800/50 text-slate-300 cursor-not-allowed"
                                />
                            </div>
                        </div>

                        {/* Role */}
                        <div>
                            <label className="block text-sm font-medium text-slate-400 mb-2">
                                Role
                            </label>
                            <div className="relative">
                                <Briefcase className="absolute left-3 top-3 text-slate-500" size={20} />
                                <input
                                    type="text"
                                    value={user.role}
                                    disabled
                                    className="w-full pl-10 pr-4 py-2.5 border border-white/10 rounded-xl bg-slate-800/50 text-slate-300 cursor-not-allowed"
                                />
                            </div>
                        </div>

                        {/* Shift */}
                        <div>
                            <label className="block text-sm font-medium text-slate-400 mb-2">
                                Shift
                            </label>
                            <div className="relative">
                                <Clock className="absolute left-3 top-3 text-slate-500" size={20} />
                                <input
                                    type="text"
                                    value={user.shift}
                                    disabled
                                    className="w-full pl-10 pr-4 py-2.5 border border-white/10 rounded-xl bg-slate-800/50 text-slate-300 cursor-not-allowed"
                                />
                            </div>
                        </div>

                        <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4 mt-4">
                            <p className="text-sm text-blue-400">
                                <strong>Note:</strong> Your profile information is managed by the admin. Contact your manager if you need to update any details.
                            </p>
                        </div>
                    </div>
                </div>

                {/* Security Section */}
                <div className="bg-slate-900/50 backdrop-blur-md rounded-2xl shadow-xl border border-white/5 overflow-hidden">
                    <div className="bg-slate-900/80 p-6 border-b border-white/5">
                        <h2 className="text-xl font-bold flex items-center gap-2 text-white">
                            <Key size={24} className="text-rose-500" />
                            Security
                        </h2>
                        <p className="text-slate-400 text-sm mt-1">Manage your password and security settings</p>
                    </div>

                    <div className="p-6">
                        <button
                            onClick={() => setIsPasswordModalOpen(true)}
                            className="w-full px-4 py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl border border-white/10 hover:border-amber-500/30 font-medium transition-all flex items-center justify-center gap-2 shadow-lg group"
                        >
                            <Key size={20} className="text-slate-400 group-hover:text-amber-500 transition-colors" />
                            <span className="group-hover:text-amber-400 transition-colors">Change Password</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Password Change Modal */}
            <ChangePasswordModal
                isOpen={isPasswordModalOpen}
                onClose={() => setIsPasswordModalOpen(false)}
                onSubmit={handlePasswordChange}
                userType="worker"
            />
        </div>
    );
};

export default WorkerSettings;
