import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { workerCheckIn, workerCheckOut, getWorkerAttendanceHistory, getWorkerTodayStatus } from '../services/api';
import { useToast } from '../context/ToastContext';
import { LogIn, LogOut, Clock, Calendar, User, History, CheckCircle, XCircle, Settings } from 'lucide-react';

const WorkerDashboard = () => {
    const { showToast } = useToast();
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(null);
    const [todayStatus, setTodayStatus] = useState(null);
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();

    useEffect(() => {
        const storedUser = localStorage.getItem('workerUser');
        const storedToken = localStorage.getItem('workerToken');

        if (!storedUser || !storedToken) {
            navigate('/worker/login');
            return;
        }

        setUser(JSON.parse(storedUser));
        setToken(storedToken);
        fetchData(storedToken);
    }, [navigate]);

    const fetchData = async (authToken) => {
        try {
            const [statusRes, historyRes] = await Promise.all([
                getWorkerTodayStatus(authToken),
                getWorkerAttendanceHistory(authToken)
            ]);
            setTodayStatus(statusRes.data);
            setHistory(historyRes.data);
        } catch (error) {
            console.error('Error fetching data', error);
            if (error.response && error.response.status === 401) {
                logout();
            }
        } finally {
            setLoading(false);
        }
    };

    const handleCheckIn = async () => {
        try {
            await workerCheckIn(token);
            showToast('Checked in successfully!', 'success');
            fetchData(token);
        } catch (error) {
            showToast(error.response?.data?.message || 'Check-in failed', 'error');
        }
    };

    const handleCheckOut = async () => {
        try {
            await workerCheckOut(token);
            showToast('Checked out successfully!', 'success');
            fetchData(token);
        } catch (error) {
            showToast(error.response?.data?.message || 'Check-out failed', 'error');
        }
    };

    const logout = () => {
        localStorage.removeItem('workerToken');
        localStorage.removeItem('workerUser');
        navigate('/worker/login');
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen bg-slate-950">
                <div className="text-center">
                    <div className="w-16 h-16 border-4 border-slate-800 border-t-amber-500 rounded-full animate-spin mx-auto mb-4"></div>
                    <p className="text-slate-400">Loading your dashboard...</p>
                </div>
            </div>
        );
    }

    const isCheckedIn = todayStatus && todayStatus.checkInTime;
    const isCheckedOut = todayStatus && todayStatus.checkOutTime;

    return (
        <div className="min-h-screen bg-slate-950 text-slate-200 font-sans">
            {/* Premium Header with Glassmorphism */}
            <div className="relative overflow-hidden bg-slate-900/80 backdrop-blur-md border-b border-white/10 z-10">
                <div className="relative max-w-7xl mx-auto px-6 py-6">
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                        <div className="flex items-center gap-4">
                            <div className="w-16 h-16 rounded-full bg-slate-800 flex items-center justify-center text-2xl font-bold shadow-lg border border-white/10 text-amber-500">
                                {user?.name?.charAt(0) || 'U'}
                            </div>
                            <div>
                                <h1 className="text-3xl font-bold mb-1 text-white font-serif">Hello, {user?.name} 👋</h1>
                                <div className="flex items-center gap-3 text-slate-400">
                                    <span className="flex items-center gap-1.5">
                                        <User size={16} className="text-amber-500" />
                                        {user?.role}
                                    </span>
                                    <span className="w-1 h-1 rounded-full bg-slate-600"></span>
                                    <span className="flex items-center gap-1.5">
                                        <Clock size={16} className="text-amber-500" />
                                        {user?.shift} Shift
                                    </span>
                                </div>
                            </div>
                        </div>
                        <div className="flex gap-3">
                            <button
                                onClick={() => navigate('/worker/settings')}
                                className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl font-medium transition-all duration-200 border border-white/5 hover:border-white/20 shadow-lg flex items-center gap-2"
                            >
                                <Settings size={18} />
                                Settings
                            </button>
                            <button
                                onClick={logout}
                                className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl font-medium transition-all duration-200 border border-white/5 hover:border-white/20 shadow-lg"
                            >
                                Sign Out
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Main Content */}
            <div className="max-w-7xl mx-auto px-6 py-8">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Attendance Card */}
                    <div className="bg-slate-900/50 backdrop-blur-sm rounded-2xl shadow-xl border border-white/5 overflow-hidden">
                        <div className="bg-slate-900/80 p-6 border-b border-white/5">
                            <h3 className="text-xl font-bold flex items-center gap-2 text-white">
                                <Clock size={24} className="text-amber-500" />
                                Today's Attendance
                            </h3>
                            <p className="text-slate-400 text-sm mt-1">
                                {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
                            </p>
                        </div>

                        <div className="p-8">
                            {isCheckedOut ? (
                                <div className="text-center space-y-4 animate-fade-in">
                                    <div className="w-20 h-20 bg-green-500/10 text-green-500 rounded-full flex items-center justify-center mx-auto shadow-lg shadow-green-500/10 border border-green-500/20">
                                        <CheckCircle size={40} />
                                    </div>
                                    <div>
                                        <h4 className="text-2xl font-bold text-white mb-2">Shift Completed!</h4>
                                        <p className="text-slate-400">You have checked out for today.</p>
                                    </div>
                                    <div className="bg-white/5 p-4 rounded-xl border border-white/10">
                                        <div className="grid grid-cols-2 gap-4 text-sm">
                                            <div>
                                                <p className="text-slate-500 mb-1">Check In</p>
                                                <p className="font-bold text-slate-200 text-lg">
                                                    {new Date(todayStatus.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                </p>
                                            </div>
                                            <div>
                                                <p className="text-slate-500 mb-1">Check Out</p>
                                                <p className="font-bold text-slate-200 text-lg">
                                                    {new Date(todayStatus.checkOutTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ) : isCheckedIn ? (
                                <div className="text-center space-y-6 animate-fade-in">
                                    <div className="inline-flex items-center gap-2 px-4 py-2 bg-green-500/10 text-green-400 rounded-full font-medium border border-green-500/20">
                                        <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                                        Checked In at {new Date(todayStatus.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </div>
                                    <button
                                        onClick={handleCheckOut}
                                        className="group w-full bg-red-500 hover:bg-red-600 text-slate-900 py-4 rounded-xl font-bold text-lg shadow-lg hover:shadow-red-500/20 transition-all duration-200 flex items-center justify-center gap-3"
                                    >
                                        <LogOut size={24} className="group-hover:scale-110 transition-transform" />
                                        Check Out
                                    </button>
                                </div>
                            ) : (
                                <div className="text-center space-y-6 animate-fade-in">
                                    <div className="w-20 h-20 bg-slate-800 text-slate-500 rounded-full flex items-center justify-center mx-auto border border-white/5">
                                        <XCircle size={40} />
                                    </div>
                                    <div>
                                        <h4 className="text-xl font-bold text-white mb-2">Ready to Start?</h4>
                                        <p className="text-slate-400">You haven't checked in yet today.</p>
                                    </div>
                                    <button
                                        onClick={handleCheckIn}
                                        className="group w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-900 py-4 rounded-xl font-bold text-lg shadow-lg hover:shadow-amber-500/20 transition-all duration-200 flex items-center justify-center gap-3"
                                    >
                                        <LogIn size={24} className="group-hover:scale-110 transition-transform" />
                                        Check In
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Activity Timeline */}
                    <div className="bg-slate-900/50 backdrop-blur-sm rounded-2xl shadow-xl border border-white/5 overflow-hidden">
                        <div className="bg-slate-900/80 p-6 border-b border-white/5 sticky top-0 z-10">
                            <h3 className="text-xl font-bold flex items-center gap-2 text-white">
                                <History size={24} className="text-blue-400" />
                                Recent Activity
                            </h3>
                            <p className="text-slate-400 text-sm mt-1">Your attendance history</p>
                        </div>

                        <div className="p-6 max-h-[500px] overflow-y-auto custom-scrollbar">
                            {history.length === 0 ? (
                                <div className="text-center py-12">
                                    <div className="w-16 h-16 bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-4 border border-white/5">
                                        <Calendar className="text-slate-500" size={32} />
                                    </div>
                                    <p className="text-slate-400 font-medium">No attendance history found</p>
                                    <p className="text-slate-500 text-sm mt-1">Your records will appear here</p>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {history.map((record, index) => (
                                        <div
                                            key={record._id}
                                            className="group relative flex items-center gap-4 p-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/5 hover:border-white/20 transition-all duration-200 hover:shadow-md"
                                            style={{ animationDelay: `${index * 50}ms` }}
                                        >
                                            <div className={`w-3 h-3 rounded-full flex-shrink-0 ${record.status === 'Present' ? 'bg-green-500 shadow-lg shadow-green-500/20' : 'bg-amber-500 shadow-lg shadow-amber-500/20'}`}></div>

                                            <div className="flex-1 min-w-0">
                                                <p className="font-bold text-slate-200">
                                                    {new Date(record.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                                                </p>
                                                <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1">
                                                    <span className={`inline-block w-1.5 h-1.5 rounded-full ${record.status === 'Present' ? 'bg-green-500' : 'bg-amber-500'}`}></span>
                                                    {record.status}
                                                </p>
                                            </div>

                                            <div className="text-right font-mono text-xs text-slate-400 bg-black/20 px-3 py-2 rounded-lg border border-white/5 group-hover:border-white/10 transition-colors">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <LogIn size={12} className="text-green-500" />
                                                    <span>{record.checkInTime ? new Date(record.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--'}</span>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <LogOut size={12} className="text-red-500" />
                                                    <span>{record.checkOutTime ? new Date(record.checkOutTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--'}</span>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default WorkerDashboard;
