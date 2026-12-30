import React, { useState } from 'react';
import { Outlet, Link, useNavigate } from 'react-router-dom';
import { Bell, X, LogOut, Check, ShoppingBag, Users, AlertCircle, Clock } from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import { motion, AnimatePresence } from 'framer-motion';

const WorkerLayout = () => {
    const { notifications, counts } = useNotifications();
    const [showNotifications, setShowNotifications] = useState(false);
    const navigate = useNavigate();

    // Group checks
    const hasUnread = counts.total > 0;

    const handleLogout = () => {
        localStorage.removeItem('workerToken');
        localStorage.removeItem('workerUser');
        navigate('/worker/login');
    };

    const getIcon = (type) => {
        switch (type) {
            case 'order': return <ShoppingBag size={16} className="text-emerald-500" />;
            case 'staff': return <Users size={16} className="text-blue-500" />;
            case 'inventory': return <AlertCircle size={16} className="text-amber-500" />;
            case 'attendance': return <Clock size={16} className="text-purple-500" />;
            default: return <Bell size={16} className="text-slate-500" />;
        }
    };

    return (
        <div className="min-h-screen bg-slate-50 font-sans">
            <header className="bg-white/80 backdrop-blur-md border-b border-indigo-100 shadow-sm p-4 sticky top-0 z-50">
                <div className="max-w-7xl mx-auto flex justify-between items-center">
                    <h1 className="text-2xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">
                        Staff Portal
                    </h1>

                    <div className="flex items-center gap-4">
                        {/* Notification Bell */}
                        <div className="relative">
                            <button
                                onClick={() => setShowNotifications(!showNotifications)}
                                className="p-2 rounded-full hover:bg-slate-100 text-slate-600 transition-colors relative"
                            >
                                <Bell size={24} />
                                {hasUnread && (
                                    <span className="absolute top-1 right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-white animate-pulse" />
                                )}
                            </button>

                            <AnimatePresence>
                                {showNotifications && (
                                    <motion.div
                                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                        className="absolute right-0 top-12 w-80 md:w-96 bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden z-50"
                                    >
                                        <div className="p-4 border-b border-slate-50 flex justify-between items-center bg-slate-50/50">
                                            <h3 className="font-bold text-slate-800">Notifications</h3>
                                            <button
                                                onClick={() => setShowNotifications(false)}
                                                className="text-slate-400 hover:text-slate-600"
                                            >
                                                <X size={18} />
                                            </button>
                                        </div>

                                        <div className="max-h-[60vh] overflow-y-auto">
                                            {notifications.length > 0 ? (
                                                notifications.map((notif) => (
                                                    <Link
                                                        to={notif.link}
                                                        key={notif.id}
                                                        onClick={() => setShowNotifications(false)}
                                                        className="block p-4 border-b border-slate-50 hover:bg-slate-50 transition-colors group"
                                                    >
                                                        <div className="flex gap-3">
                                                            <div className={`mt-0.5 w-8 h-8 rounded-full flex items-center justify-center bg-slate-50 group-hover:bg-white group-hover:shadow-sm transition-all`}>
                                                                {getIcon(notif.type)}
                                                            </div>
                                                            <div className="flex-1">
                                                                <div className="flex justify-between items-start mb-0.5">
                                                                    <p className="text-sm font-bold text-slate-700">{notif.title}</p>
                                                                    <span className="text-[10px] text-slate-400 font-medium">
                                                                        {/* Simple time display */}
                                                                        {new Date(notif.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                                    </span>
                                                                </div>
                                                                <p className="text-xs text-slate-500 leading-relaxed">{notif.message}</p>
                                                            </div>
                                                        </div>
                                                    </Link>
                                                ))
                                            ) : (
                                                <div className="p-8 text-center text-slate-400">
                                                    <Bell size={32} className="mx-auto mb-2 opacity-20" />
                                                    <p className="text-sm">No new notifications</p>
                                                </div>
                                            )}
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>

                        {/* Logout Button */}
                        <button
                            onClick={handleLogout}
                            className="p-2 rounded-full hover:bg-red-50 text-slate-400 hover:text-red-500 transition-colors"
                            title="Logout"
                        >
                            <LogOut size={20} />
                        </button>
                    </div>
                </div>
            </header>
            <main className="max-w-[1600px] mx-auto p-4 md:p-6 fade-in">
                <Outlet />
            </main>
        </div>
    );
};

export default WorkerLayout;
