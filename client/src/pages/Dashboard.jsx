import React, { useState, useEffect, useCallback } from 'react';
import { getDashboardStats } from '../services/api'; // Ensure this is correctly implemented in api.js or use axios directly if needed
import { useToast } from '../context/ToastContext';
import { motion, AnimatePresence } from 'framer-motion';
import {
    DollarSign, ClipboardList, Archive, Users,
    TrendingUp, Calendar, AlertCircle, ShoppingBag,
    ArrowUpRight, ArrowDownRight, Activity, Clock,
    Sun, Moon // Added for dynamic greeting icons
} from 'lucide-react';

const Dashboard = () => {
    const { showToast } = useToast();
    const [stats, setStats] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [greeting, setGreeting] = useState('');
    const [timeframe, setTimeframe] = useState('Weekly');
    const [currentTime, setCurrentTime] = useState(new Date());

    // Real-time clock effect
    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    const fetchData = useCallback(async () => {
        try {
            setIsLoading(true);
            const response = await getDashboardStats(timeframe);
            setStats(response.data);
        } catch (error) {
            console.error("Failed to fetch dashboard stats:", error);
            showToast('Failed to load live data. Showing fallback data.', 'warning');
            setStats({
                todaysRevenue: 12450,
                todaysOrders: 45,
                reservedTables: 8,
                lowStockItems: 3,
                recentActivity: [
                    { text: "System Update", sub: "Dashboard features enhanced", time: new Date().toISOString(), type: "alert", color: "bg-indigo-500" },
                    { text: "New Order #1234", sub: "Table 5 • ₹1,200", time: new Date(Date.now() - 1000 * 60 * 5).toISOString(), type: "order", color: "bg-emerald-500" }
                ],
                revenueChart: {
                    labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
                    data: [4500, 5200, 4800, 6100, 8500, 12000, 9500]
                }
            });
        } finally {
            setIsLoading(false);
        }
    }, [timeframe]);

    useEffect(() => {
        fetchData();
        const hour = new Date().getHours();
        if (hour < 12) setGreeting('Good Morning');
        else if (hour < 18) setGreeting('Good Afternoon');
        else setGreeting('Good Evening');
    }, [fetchData]);

    if (isLoading) {
        return (
            <div className="min-h-[80vh] flex flex-col items-center justify-center relative overflow-hidden">
                {/* Loading Background Animation */}
                <div className="absolute inset-0 bg-slate-50">
                    <motion.div
                        animate={{ scale: [1, 1.2, 1], opacity: [0.1, 0.2, 0.1] }}
                        transition={{ duration: 4, repeat: Infinity }}
                        className="absolute top-1/4 left-1/4 w-96 h-96 bg-indigo-200 rounded-full blur-3xl"
                    />
                    <motion.div
                        animate={{ scale: [1, 1.5, 1], opacity: [0.1, 0.2, 0.1] }}
                        transition={{ duration: 5, repeat: Infinity, delay: 1 }}
                        className="absolute bottom-1/4 right-1/4 w-64 h-64 bg-purple-200 rounded-full blur-3xl"
                    />
                </div>

                <div className="relative z-10 flex flex-col items-center">
                    <div className="relative w-24 h-24 mb-8">
                        <motion.div
                            className="absolute inset-0 border-4 border-indigo-100 rounded-full"
                        />
                        <motion.div
                            className="absolute inset-0 border-4 border-indigo-600 rounded-full border-t-transparent"
                            animate={{ rotate: 360 }}
                            transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                        />
                        <div className="absolute inset-0 flex items-center justify-center">
                            <span className="text-xl font-bold text-indigo-600">R</span>
                        </div>
                    </div>
                    <p className="text-slate-500 font-bold animate-pulse text-lg">Gathering Insights...</p>
                </div>
            </div>
        );
    }

    const statCards = stats ? [
        {
            title: "Total Revenue",
            value: stats.todaysRevenue,
            prefix: "₹",
            icon: DollarSign,
            gradient: "from-amber-400 to-amber-600",
            shadow: "shadow-amber-900/20",
            trend: "+12.5%",
            trendUp: true,
            chartData: [40, 30, 45, 50, 49, 60, 70, 91] // Dummy sparkline data
        },
        {
            title: "Active Orders",
            value: stats.todaysOrders,
            icon: ShoppingBag,
            gradient: "from-blue-400 to-blue-600",
            shadow: "shadow-blue-900/20",
            trend: "+5.2%",
            trendUp: true,
            chartData: [20, 25, 30, 28, 35, 40, 38, 45]
        },
        {
            title: "Reservations",
            value: stats.reservedTables,
            icon: Users,
            gradient: "from-emerald-400 to-emerald-600",
            shadow: "shadow-emerald-900/20",
            trend: "-2.1%",
            trendUp: false,
            chartData: [10, 12, 11, 14, 10, 8, 9, 8]
        },
        {
            title: "Low Stock",
            value: stats.lowStockItems,
            icon: Archive,
            gradient: "from-rose-400 to-rose-600",
            shadow: "shadow-rose-900/20",
            trend: "Action Needed",
            trendUp: false,
            isAlert: true,
            chartData: [5, 5, 4, 4, 3, 3, 2, 3]
        },
    ] : [];

    const containerVariants = {
        hidden: { opacity: 0 },
        visible: {
            opacity: 1,
            transition: {
                staggerChildren: 0.1,
                delayChildren: 0.2
            }
        }
    };

    return (
        <section className="p-8 max-w-[1600px] mx-auto space-y-10 relative bg-slate-950 min-h-screen">
            {/* Background Ambient Blobs */}
            <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
                <motion.div
                    animate={{
                        x: [0, 100, 0],
                        y: [0, -50, 0],
                        opacity: [0.1, 0.2, 0.1]
                    }}
                    transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
                    className="absolute -top-[20%] -right-[10%] w-[600px] h-[600px] bg-amber-500/10 rounded-full blur-[100px]"
                />
                <motion.div
                    animate={{
                        x: [0, -100, 0],
                        y: [0, 50, 0],
                        opacity: [0.1, 0.2, 0.1]
                    }}
                    transition={{ duration: 25, repeat: Infinity, ease: "linear", delay: 2 }}
                    className="absolute top-[40%] -left-[10%] w-[500px] h-[500px] bg-slate-800/50 rounded-full blur-[100px]"
                />
            </div>

            {/* Header */}
            <header className="flex flex-col md:flex-row justify-between items-start sm:items-end gap-6 relative z-10">
                <div>
                    <motion.div
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="inline-flex items-center gap-2 px-4 py-1.5 bg-slate-900/60 backdrop-blur-md border border-white/10 text-amber-500 rounded-full text-sm font-bold mb-3 shadow-sm"
                    >
                        <span className="relative flex h-2.5 w-2.5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500"></span>
                        </span>
                        Live Dashboard
                    </motion.div>
                    <motion.h2
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.1 }}
                        className="text-4xl md:text-5xl font-extrabold text-white tracking-tight flex items-center gap-3"
                    >
                        <span>{greeting},</span>
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-200 to-amber-500">Chef Antonio</span>
                        <motion.span
                            animate={{ rotate: [0, 14, -8, 14, -4, 10, 0, 0] }}
                            transition={{ duration: 2.5, repeat: Infinity, repeatDelay: 5 }}
                            className="inline-block origin-bottom-right text-4xl"
                        >
                            👋
                        </motion.span>
                    </motion.h2>
                    <motion.p
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.2 }}
                        className="text-slate-400 mt-2 text-lg font-medium"
                    >
                        Here's what's happening in your kitchen today.
                    </motion.p>
                </div>

                <div className="flex gap-4">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 0.3 }}
                        className="h-14 px-6 bg-slate-900/80 backdrop-blur-md border border-white/10 text-slate-200 rounded-2xl font-bold shadow-lg shadow-black/20 flex items-center gap-3"
                    >
                        <div className="bg-slate-800 p-2 rounded-xl text-amber-500">
                            <Clock size={20} />
                        </div>
                        <div className="flex flex-col leading-none">
                            <span className="text-xs text-slate-500 font-bold uppercase tracking-wider">Local Time</span>
                            <span className="text-lg font-mono font-bold">
                                {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                        </div>
                    </motion.div>

                    <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        className="h-14 w-14 bg-gradient-to-br from-amber-500 to-amber-600 text-slate-900 rounded-2xl flex items-center justify-center shadow-lg shadow-amber-900/20 hover:shadow-amber-500/30 transition-all"
                    >
                        <Activity size={24} />
                    </motion.button>
                </div>
            </header>

            {/* Stat Cards Grid */}
            <motion.div
                variants={containerVariants}
                initial="hidden"
                animate="visible"
                className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 relative z-10"
            >
                {statCards.map((stat, idx) => (
                    <PremiumStatCard key={idx} {...stat} index={idx} />
                ))}
            </motion.div>

            {/* Main Content Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 relative z-10">
                {/* Revenue Chart */}
                <motion.div
                    initial={{ opacity: 0, y: 30 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.4 }}
                    className="lg:col-span-2 bg-slate-900/50 backdrop-blur-md rounded-[2.5rem] p-8 shadow-xl border border-white/5 relative overflow-hidden group"
                >
                    {/* Interactive Background Gradient */}
                    <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-br from-slate-800/30 to-slate-900/30 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 opacity-0 group-hover:opacity-100 group-hover:scale-110 transition-all duration-1000" />

                    <div className="relative z-10 flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
                        <div>
                            <h3 className="text-2xl font-bold text-white flex items-center gap-2">
                                Revenue Analytics
                                <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-bold flex items-center gap-1 border border-emerald-500/20">
                                    <TrendingUp size={12} /> Live
                                </span>
                            </h3>
                            <div className="flex items-center gap-2 mt-1">
                                <span className="text-emerald-400 font-bold text-lg">+24.5%</span>
                                <span className="text-slate-500 font-medium">vs last week</span>
                            </div>
                        </div>
                        <div className="flex bg-slate-950/50 p-1.5 rounded-xl border border-white/5">
                            {['Weekly', 'Monthly', 'Yearly'].map((t) => (
                                <button
                                    key={t}
                                    onClick={() => setTimeframe(t)}
                                    className={`px-4 py-2 rounded-lg text-sm font-bold transition-all relative ${timeframe === t
                                        ? 'text-slate-900 shadow-sm'
                                        : 'text-slate-500 hover:text-slate-300'
                                        }`}
                                >
                                    {timeframe === t && (
                                        <motion.div
                                            layoutId="timeframe-pill"
                                            className="absolute inset-0 bg-amber-500 rounded-lg shadow-sm"
                                            transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                                        />
                                    )}
                                    <span className="relative z-10">{t}</span>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Dynamic Bar Chart */}
                    <div className="h-72 flex justify-between gap-3 md:gap-6 px-2 items-end">
                        {(stats?.revenueChart?.labels || []).map((label, i) => {
                            const revenue = stats?.revenueChart?.data ? stats.revenueChart.data[i] : 0;
                            const maxRevenue = stats?.revenueChart?.data ? Math.max(...stats.revenueChart.data, 1000) : 1000;
                            const heightPercent = Math.max(Math.min(((revenue || 0) / maxRevenue) * 100, 100), 5); // Min 5% height

                            return (
                                <div key={i} className="flex-1 flex flex-col items-center gap-3 group/bar h-full justify-end">
                                    <div className="relative w-full rounded-2xl bg-slate-800/50 h-full flex items-end overflow-hidden group-hover/bar:bg-slate-800 transition-colors duration-300">
                                        <motion.div
                                            initial={{ height: 0 }}
                                            animate={{ height: `${heightPercent}%` }}
                                            transition={{ duration: 1.5, delay: 0.2 + (i * 0.05), type: "spring", bounce: 0, damping: 15 }}
                                            className="w-full bg-gradient-to-t from-amber-600 to-amber-400 relative transition-all duration-300 group-hover/bar:brightness-110 group-hover/bar:shadow-[0_0_20px_rgba(245,158,11,0.4)] rounded-t-xl"
                                        >
                                            {/* Glossy overlay */}
                                            <div className="absolute top-0 w-full h-[30%] bg-white/20" />

                                            {/* Tooltip */}
                                            <div className="absolute -top-14 left-1/2 -translate-x-1/2 opacity-0 group-hover/bar:opacity-100 transition-all duration-300 transform scale-75 group-hover/bar:scale-100 pointer-events-none z-20">
                                                <div className="bg-slate-900 text-white text-sm font-bold py-2 px-3 rounded-xl shadow-xl border border-white/10 whitespace-nowrap">
                                                    ₹{revenue.toLocaleString()}
                                                </div>
                                                <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[8px] border-t-slate-900 mx-auto mt-[-1px]" />
                                            </div>
                                        </motion.div>
                                    </div>
                                    <span className="text-xs font-bold text-slate-500 group-hover/bar:text-amber-500 transition-colors">{label}</span>
                                </div>
                            );
                        })}
                    </div>
                </motion.div>

                {/* Live Activity Feed */}
                <motion.div
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.5 }}
                    className="bg-slate-900/50 backdrop-blur-md rounded-[2.5rem] p-8 shadow-xl border border-white/5 flex flex-col h-full"
                >
                    <div className="flex justify-between items-center mb-8">
                        <h3 className="text-xl font-bold text-white">Live Activity</h3>
                        <div className="flex items-center gap-2 px-3 py-1 bg-red-500/10 text-red-400 rounded-full text-xs font-bold border border-red-500/20">
                            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                            REAL-TIME
                        </div>
                    </div>

                    <div className="space-y-0 relative flex-1 overflow-visible">
                        {/* Dotted Line */}
                        <div className="absolute left-[19px] top-2 bottom-2 w-0.5 border-l-2 border-dotted border-slate-700" />

                        <AnimatePresence>
                            {(stats?.recentActivity || []).length > 0 ? (
                                (stats.recentActivity).map((item, i) => (
                                    <ActivityItem key={i} item={item} index={i} />
                                ))
                            ) : (
                                <p className="text-slate-500 text-center py-10 italic">No recent activity.</p>
                            )}
                        </AnimatePresence>
                    </div>

                    <button className="w-full mt-6 py-4 rounded-xl border border-white/10 text-slate-400 font-bold hover:bg-white/5 hover:border-amber-500/30 hover:text-amber-500 transition-all active:scale-95">
                        View All Activity
                    </button>
                </motion.div>
            </div>
        </section>
    );
};

const ActivityItem = ({ item, index }) => {
    const timeAgo = (dateStr) => {
        const diff = (new Date() - new Date(dateStr)) / 1000 / 60; // minutes
        if (diff < 1) return `Just now`;
        if (diff < 60) return `${Math.floor(diff)}m ago`;
        if (diff < 1440) return `${Math.floor(diff / 60)}h ago`;
        return `${Math.floor(diff / 1440)}d ago`;
    };

    return (
        <motion.div
            initial={{ opacity: 0, x: 20, height: 0 }}
            animate={{ opacity: 1, x: 0, height: 'auto' }}
            transition={{ delay: 0.1 * index }}
            className="relative flex gap-4 items-start pb-8 group last:pb-0"
        >
            <div className={`relative w-10 h-10 rounded-2xl ${item.color || 'bg-slate-700'} shrink-0 flex items-center justify-center text-white shadow-lg z-10 ring-4 ring-slate-900 transition-transform group-hover:scale-110 group-hover:rotate-6`}>
                {item.type === 'reservation' ? <Users size={18} /> :
                    item.type === 'order' ? <ShoppingBag size={18} /> :
                        item.type === 'alert' ? <AlertCircle size={18} /> : <ClipboardList size={18} />}
            </div>
            <div className="pt-1 flex-1">
                <div className="flex justify-between items-start">
                    <p className="text-sm font-bold text-slate-300 group-hover:text-amber-500 transition-colors leading-tight">{item.text}</p>
                    <span className="text-[10px] font-bold text-slate-500 bg-slate-800 px-2 py-0.5 rounded-full">{timeAgo(item.time)}</span>
                </div>
                <p className="text-xs text-slate-500 mt-1 font-medium">{item.sub}</p>
            </div>
        </motion.div>
    );
};

const PremiumStatCard = ({ title, value, prefix = "", icon: Icon, gradient, shadow, trend, trendUp, isAlert, index }) => {
    return (
        <motion.div
            variants={{
                hidden: { opacity: 0, y: 30 },
                visible: { opacity: 1, y: 0 }
            }}
            whileHover={{ y: -8, scale: 1.02 }}
            className="relative bg-slate-900/50 backdrop-blur-md rounded-[2.5rem] p-6 shadow-xl border border-white/5 overflow-hidden group cursor-pointer transition-all duration-300"
        >
            {/* Background Gradient Blob */}
            <div className={`absolute -right-6 -top-6 w-32 h-32 rounded-full bg-gradient-to-br ${gradient} opacity-10 blur-2xl group-hover:opacity-20 transition-all duration-500 group-hover:scale-150`} />

            <div className="relative z-10">
                <div className="flex justify-between items-start mb-6">
                    <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${gradient} flex items-center justify-center text-white ${shadow} shadow-lg transform group-hover:rotate-12 transition-transform duration-300`}>
                        <Icon size={28} />
                    </div>
                    <div className={`flex items-center gap-1 text-xs font-bold px-2.5 py-1.5 rounded-full ${isAlert ? 'bg-red-500/10 text-red-400 border border-red-500/20' : trendUp ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'}`}>
                        {trendUp ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                        {trend}
                    </div>
                </div>

                <div>
                    <h3 className="text-slate-500 font-bold text-xs uppercase tracking-wider mb-1">{title}</h3>
                    <div className="flex items-baseline gap-1">
                        {prefix && <span className="text-xl font-bold text-slate-500">{prefix}</span>}
                        <Counter value={value} />
                    </div>
                </div>
            </div>
        </motion.div>
    );
};

// Animated Number Counter
// ... from line 448
const Counter = ({ value }) => {
    const [count, setCount] = useState(0);

    useEffect(() => {
        let start = 0;
        const end = parseInt(value, 10) || 0;
        if (start === end) return;

        const duration = 2000;
        const stepTime = Math.abs(Math.floor(duration / end));
        // Fallback for very large numbers to avoid blocking UI
        if (end > 200) {
            let current = 0;
            const step = Math.ceil(end / 40);
            const timer = setInterval(() => {
                current += step;
                if (current >= end) {
                    setCount(end);
                    clearInterval(timer);
                } else {
                    setCount(current);
                }
            }, 30);
            return () => clearInterval(timer);
        }

        const timer = setInterval(() => {
            start += 1;
            setCount(start);
            if (start === end) clearInterval(timer);
        }, Math.max(stepTime, 10));

        return () => clearInterval(timer);
    }, [value]);

    return (
        <span className="text-4xl font-extrabold text-white tracking-tight tabular-nums">
            {count.toLocaleString()}
        </span>
    );
};

export default Dashboard;