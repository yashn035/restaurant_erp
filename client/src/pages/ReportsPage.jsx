import React, { useState, useEffect, useCallback } from 'react';
import { getSalesData, getMenuPerformanceData } from '../services/api';
import { useToast } from '../context/ToastContext';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, AreaChart, Area } from 'recharts';
import { Loader2, TrendingUp, ShoppingCart, DollarSign, Award, Trophy, Medal, AlertCircle } from 'lucide-react';
import { motion } from 'framer-motion';

// Premium Stat Card Component
const StatCard = ({ title, value, icon: Icon, gradient, trend }) => (
    <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className={`relative overflow-hidden p-6 rounded-3xl shadow-2xl border border-white/5 bg-slate-900/50 backdrop-blur-md group`}
    >
        <div className={`absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity transform scale-150 rotate-12 bg-white`}>
            <Icon size={120} />
        </div>

        <div className="relative z-10 flex items-center justify-between">
            <div>
                <p className="text-slate-400 text-sm font-medium mb-1">{title}</p>
                <h3 className="text-3xl font-bold text-white tracking-tight">{value}</h3>
                {trend && (
                    <div className="flex items-center gap-1 mt-2 text-sm font-medium">
                        <span className="text-emerald-400 flex items-center bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                            <TrendingUp size={12} className="mr-1" /> {trend}
                        </span>
                        <span className="text-slate-500 text-xs ml-1">vs last week</span>
                    </div>
                )}
            </div>
            <div className={`p-4 rounded-2xl bg-gradient-to-br ${gradient} shadow-lg text-white`}>
                <Icon size={24} />
            </div>
        </div>
    </motion.div>
);

// Enhanced Chart Card Component
const ChartCard = ({ title, children, icon: Icon }) => (
    <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
        className="bg-slate-900/50 backdrop-blur-md p-6 rounded-3xl shadow-xl border border-white/5 flex flex-col h-full"
    >
        <div className="flex items-center gap-3 mb-6">
            <div className="bg-slate-800 p-2.5 rounded-xl border border-white/5 text-indigo-400">
                <Icon size={20} />
            </div>
            <h3 className="text-xl font-bold text-white">{title}</h3>
        </div>
        <div className="flex-1 w-full min-h-[350px]">
            {children}
        </div>
    </motion.div>
);

// Custom Tooltip Component
const CustomTooltip = ({ active, payload, label, formatter }) => {
    if (active && payload && payload.length) {
        return (
            <div className="bg-slate-900/90 backdrop-blur-xl px-4 py-3 rounded-xl shadow-2xl border border-white/10">
                <p className="text-sm font-bold text-slate-300 mb-1 border-b border-white/5 pb-1">{label}</p>
                {payload.map((entry, index) => (
                    <p key={index} className="text-sm text-slate-400 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }}></span>
                        {entry.name}: <span className="font-bold text-white">
                            {formatter ? formatter(entry.value) : entry.value}
                        </span>
                    </p>
                ))}
            </div>
        );
    }
    return null;
};

const ReportsPage = () => {
    const { showToast } = useToast();
    const [salesData, setSalesData] = useState([]);
    const [menuData, setMenuData] = useState([]);
    const [isLoading, setIsLoading] = useState(true);

    const fetchData = useCallback(async () => {
        try {
            setIsLoading(true);
            const [salesRes, menuRes] = await Promise.all([
                getSalesData(7),
                getMenuPerformanceData()
            ]);
            setSalesData(salesRes.data);
            setMenuData(menuRes.data);
        } catch (error) {
            console.error("Failed to fetch report data:", error);
            showToast('Failed to load reports. Please try again later.', 'error');
        } finally {
            setIsLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // Calculate summary stats
    const totalRevenue = salesData.reduce((sum, day) => sum + (day.revenue || 0), 0);
    const totalOrders = salesData.reduce((sum, day) => sum + (day.orders || 0), 0);
    const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
    const topItem = menuData[0]?.name || 'N/A';

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-screen bg-slate-950">
                <div className="text-center">
                    <Loader2 className="h-16 w-16 animate-spin text-indigo-500 mx-auto mb-4" />
                    <p className="text-slate-400 font-medium tracking-wide">Gathering Analytics...</p>
                </div>
            </div>
        );
    }

    return (
        <section className="p-8 max-w-[1600px] mx-auto min-h-screen bg-slate-950 text-slate-200 space-y-8">
            {/* Ambient Background */}
            <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
                <div className="absolute top-[-10%] left-[20%] w-[30%] h-[30%] bg-indigo-600/5 rounded-full blur-[100px] animate-blob"></div>
                <div className="absolute bottom-[10%] right-[10%] w-[40%] h-[40%] bg-purple-600/5 rounded-full blur-[120px] animate-blob animation-delay-4000"></div>
            </div>

            {/* Header */}
            <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4 border-b border-white/5 pb-6">
                <div>
                    <h2 className="text-4xl font-bold text-white tracking-tight flex items-center gap-3">
                        <TrendingUp className="text-indigo-500" size={36} />
                        Reports & Analytics
                    </h2>
                    <p className="text-slate-400 mt-2 text-lg">Performance insights and key metrics</p>
                </div>
            </div>

            {/* Stat Cards */}
            <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <StatCard
                    title="Total Revenue"
                    value={`₹${totalRevenue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`}
                    icon={DollarSign}
                    gradient="from-emerald-500 to-teal-600"
                    trend="+12%"
                />
                <StatCard
                    title="Total Orders"
                    value={totalOrders.toLocaleString()}
                    icon={ShoppingCart}
                    gradient="from-blue-500 to-indigo-600"
                    trend="+8%"
                />
                <StatCard
                    title="Avg Order Value"
                    value={`₹${avgOrderValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`}
                    icon={TrendingUp}
                    gradient="from-amber-500 to-orange-600"
                    trend="+5%"
                />
                <StatCard
                    title="Top Selling Item"
                    value={topItem}
                    icon={Award}
                    gradient="from-purple-500 to-pink-600"
                />
            </div>

            {/* Charts */}
            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-2 gap-6">
                <ChartCard title="Revenue Trend" icon={DollarSign}>
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={salesData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                            <defs>
                                <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                            <XAxis
                                dataKey="date"
                                stroke="#94a3b8"
                                style={{ fontSize: '12px' }}
                                tickLine={false}
                                axisLine={false}
                                dy={10}
                            />
                            <YAxis
                                stroke="#94a3b8"
                                style={{ fontSize: '12px' }}
                                tickLine={false}
                                axisLine={false}
                                tickFormatter={(value) => `₹${value}`}
                            />
                            <Tooltip content={<CustomTooltip formatter={(value) => `₹${value.toLocaleString()}`} />} />
                            <Area
                                type="monotone"
                                dataKey="revenue"
                                stroke="#818cf8"
                                strokeWidth={3}
                                fill="url(#revenueGradient)"
                                activeDot={{ r: 6, strokeWidth: 0, fill: '#a5b4fc' }}
                                animationDuration={1000}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </ChartCard>

                <ChartCard title="Orders Volume" icon={ShoppingCart}>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={salesData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                            <defs>
                                <linearGradient id="ordersGradient" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#f59e0b" stopOpacity={1} />
                                    <stop offset="100%" stopColor="#d97706" stopOpacity={0.8} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                            <XAxis
                                dataKey="date"
                                stroke="#94a3b8"
                                style={{ fontSize: '12px' }}
                                tickLine={false}
                                axisLine={false}
                                dy={10}
                            />
                            <YAxis
                                stroke="#94a3b8"
                                style={{ fontSize: '12px' }}
                                tickLine={false}
                                axisLine={false}
                            />
                            <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.05)' }} />
                            <Bar
                                dataKey="orders"
                                fill="url(#ordersGradient)"
                                radius={[6, 6, 0, 0]}
                                animationDuration={1000}
                                barSize={40}
                            />
                        </BarChart>
                    </ResponsiveContainer>
                </ChartCard>
            </div>

            {/* Top Selling Items Table */}
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.2 }}
                className="relative z-10"
            >
                <div className="bg-slate-900/50 backdrop-blur-md p-6 rounded-3xl shadow-xl border border-white/5 overflow-hidden">
                    <div className="flex items-center gap-3 mb-6">
                        <div className="bg-slate-800 p-2.5 rounded-xl border border-white/5 text-amber-500">
                            <Trophy size={20} />
                        </div>
                        <h3 className="text-xl font-bold text-white">Top Performance Menu Items</h3>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="border-b border-white/10">
                                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Rank</th>
                                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Item Name</th>
                                    <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Quantity Sold</th>
                                    <th className="px-6 py-4 text-right text-xs font-bold text-slate-500 uppercase tracking-wider">Revenue</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {menuData.map((item, index) => (
                                    <motion.tr
                                        key={item.id}
                                        initial={{ opacity: 0, x: -20 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        transition={{ duration: 0.3, delay: index * 0.05 }}
                                        className="hover:bg-white/5 transition-colors duration-200 group"
                                    >
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div className="flex items-center gap-3">
                                                <div className={`
                                                    w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm
                                                    ${index === 0 ? 'bg-amber-500/20 text-amber-500 border border-amber-500/30' :
                                                        index === 1 ? 'bg-slate-400/20 text-slate-400 border border-slate-400/30' :
                                                            index === 2 ? 'bg-orange-700/20 text-orange-700 border border-orange-700/30' :
                                                                'bg-slate-800 text-slate-500'}
                                                `}>
                                                    {index === 0 ? <Trophy size={14} /> : index + 1}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 font-semibold text-slate-200 group-hover:text-white transition-colors">{item.name}</td>
                                        <td className="px-6 py-4">
                                            <span className="bg-slate-800 text-slate-300 px-3 py-1 rounded-full text-xs font-medium border border-white/5">
                                                {item.quantitySold} orders
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-right font-bold text-emerald-400">
                                            ₹{item.revenueGenerated.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                                        </td>
                                    </motion.tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </motion.div>
        </section>
    );
};

export default ReportsPage;
