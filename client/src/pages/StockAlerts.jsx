import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    AlertTriangle, Package, TrendingDown, RefreshCw,
    CheckCircle2, Clock, Zap, ShieldAlert, ArrowRight,
    Activity, Wifi, WifiOff, Search, Filter, ChevronDown
} from 'lucide-react';

// ── ML Service API Base ─────────────────────────────────────────
const ML_API = '/ml-api';

// ── Severity Config ─────────────────────────────────────────────
const SEVERITY_CONFIG = {
    critical: {
        label: 'CRITICAL',
        color: 'text-red-400',
        bg: 'bg-red-500/10',
        border: 'border-red-500/30',
        glow: 'shadow-red-500/20',
        gradient: 'from-red-500 to-red-600',
        icon: ShieldAlert,
        pulse: true,
    },
    high: {
        label: 'HIGH',
        color: 'text-orange-400',
        bg: 'bg-orange-500/10',
        border: 'border-orange-500/30',
        glow: 'shadow-orange-500/20',
        gradient: 'from-orange-500 to-orange-600',
        icon: AlertTriangle,
        pulse: false,
    },
    medium: {
        label: 'MEDIUM',
        color: 'text-yellow-400',
        bg: 'bg-yellow-500/10',
        border: 'border-yellow-500/30',
        glow: 'shadow-yellow-500/20',
        gradient: 'from-yellow-500 to-yellow-600',
        icon: Clock,
        pulse: false,
    },
    low: {
        label: 'LOW',
        color: 'text-emerald-400',
        bg: 'bg-emerald-500/10',
        border: 'border-emerald-500/30',
        glow: 'shadow-emerald-500/20',
        gradient: 'from-emerald-500 to-emerald-600',
        icon: CheckCircle2,
        pulse: false,
    },
};

// ═════════════════════════════════════════════════════════════════
//  MAIN COMPONENT
// ═════════════════════════════════════════════════════════════════
const StockAlerts = () => {
    const [predictions, setPredictions] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);
    const [lastUpdated, setLastUpdated] = useState(null);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [wsConnected, setWsConnected] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [filterSeverity, setFilterSeverity] = useState('all');
    const [showFilterDropdown, setShowFilterDropdown] = useState(false);
    const wsRef = useRef(null);

    // ── Fetch predictions from ML service ───────────────────────
    const fetchPredictions = useCallback(async (showRefresh = false) => {
        try {
            if (showRefresh) setIsRefreshing(true);
            else setIsLoading(true);
            setError(null);

            const res = await fetch(`${ML_API}/predict`, { method: 'POST' });
            if (!res.ok) throw new Error(`ML service responded with ${res.status}`);

            const data = await res.json();
            setPredictions(data);
            setLastUpdated(new Date());
        } catch (err) {
            console.error('Failed to fetch predictions:', err);
            setError(err.message);
        } finally {
            setIsLoading(false);
            setIsRefreshing(false);
        }
    }, []);

    // ── Trigger batch job ───────────────────────────────────────
    const triggerBatch = async () => {
        try {
            setIsRefreshing(true);
            const res = await fetch(`${ML_API}/trigger-batch`, { method: 'POST' });
            if (!res.ok) throw new Error(`Batch trigger failed: ${res.status}`);

            const data = await res.json();
            // Refresh predictions after batch
            await fetchPredictions(true);
        } catch (err) {
            console.error('Batch trigger failed:', err);
            setError(err.message);
            setIsRefreshing(false);
        }
    };

    // ── WebSocket connection for real-time alerts ───────────────
    useEffect(() => {
        const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
        const wsUrl = `${protocol}://${window.location.hostname}:8500/ws/alerts`;

        const connect = () => {
            try {
                const ws = new WebSocket(wsUrl);
                wsRef.current = ws;

                ws.onopen = () => {
                    setWsConnected(true);
                    console.log('📡 WebSocket connected to ML alert service');
                };

                ws.onmessage = (event) => {
                    try {
                        const payload = JSON.parse(event.data);
                        if (payload.event === 'low_stock_alert' && payload.alerts) {
                            // Merge real-time alerts into predictions
                            setPredictions(prev => {
                                const updated = [...prev];
                                payload.alerts.forEach(alert => {
                                    const idx = updated.findIndex(p => p.ingredient_id === alert.ingredient_id);
                                    if (idx >= 0) updated[idx] = alert;
                                    else updated.push(alert);
                                });
                                return updated;
                            });
                            setLastUpdated(new Date());
                        }
                    } catch (e) {
                        console.warn('WebSocket parse error:', e);
                    }
                };

                ws.onclose = () => {
                    setWsConnected(false);
                    // Reconnect after 5s
                    setTimeout(connect, 5000);
                };

                ws.onerror = () => {
                    setWsConnected(false);
                };
            } catch (e) {
                setWsConnected(false);
            }
        };

        connect();

        return () => {
            if (wsRef.current) wsRef.current.close();
        };
    }, []);

    // ── Initial fetch ───────────────────────────────────────────
    useEffect(() => {
        fetchPredictions();
    }, [fetchPredictions]);

    // ── Filtering + Search ──────────────────────────────────────
    const filtered = predictions.filter(p => {
        const matchesSearch = !searchQuery ||
            p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            p.category.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesSeverity = filterSeverity === 'all' || p.severity === filterSeverity;
        return matchesSearch && matchesSeverity;
    });

    // Sort: reorder items first, then by days_until_stockout ascending
    const sorted = [...filtered].sort((a, b) => {
        if (a.reorder_needed !== b.reorder_needed) return a.reorder_needed ? -1 : 1;
        return a.days_until_stockout - b.days_until_stockout;
    });

    // ── Stats ───────────────────────────────────────────────────
    const stats = {
        total: predictions.length,
        critical: predictions.filter(p => p.severity === 'critical').length,
        high: predictions.filter(p => p.severity === 'high').length,
        reorderNeeded: predictions.filter(p => p.reorder_needed).length,
        healthy: predictions.filter(p => !p.reorder_needed).length,
    };

    // ── Loading State ───────────────────────────────────────────
    if (isLoading) {
        return (
            <div className="min-h-[80vh] flex flex-col items-center justify-center relative overflow-hidden">
                <div className="absolute inset-0 bg-slate-950">
                    <motion.div
                        animate={{ scale: [1, 1.2, 1], opacity: [0.05, 0.15, 0.05] }}
                        transition={{ duration: 4, repeat: Infinity }}
                        className="absolute top-1/4 left-1/4 w-96 h-96 bg-amber-500 rounded-full blur-[120px]"
                    />
                    <motion.div
                        animate={{ scale: [1, 1.5, 1], opacity: [0.05, 0.1, 0.05] }}
                        transition={{ duration: 5, repeat: Infinity, delay: 1 }}
                        className="absolute bottom-1/4 right-1/4 w-64 h-64 bg-red-500 rounded-full blur-[100px]"
                    />
                </div>
                <div className="relative z-10 flex flex-col items-center">
                    <div className="relative w-24 h-24 mb-8">
                        <motion.div className="absolute inset-0 border-4 border-slate-800 rounded-full" />
                        <motion.div
                            className="absolute inset-0 border-4 border-amber-500 rounded-full border-t-transparent"
                            animate={{ rotate: 360 }}
                            transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                        />
                        <div className="absolute inset-0 flex items-center justify-center">
                            <Zap className="text-amber-500" size={28} />
                        </div>
                    </div>
                    <p className="text-slate-400 font-bold animate-pulse text-lg">Running ML Predictions...</p>
                </div>
            </div>
        );
    }

    return (
        <section className="p-4 sm:p-8 max-w-[1600px] mx-auto space-y-8 relative bg-slate-950 min-h-screen">
            {/* Background Ambient */}
            <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
                <motion.div
                    animate={{ x: [0, 80, 0], y: [0, -40, 0], opacity: [0.05, 0.1, 0.05] }}
                    transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
                    className="absolute -top-[20%] -right-[10%] w-[600px] h-[600px] bg-red-500/10 rounded-full blur-[120px]"
                />
                <motion.div
                    animate={{ x: [0, -80, 0], y: [0, 40, 0], opacity: [0.05, 0.12, 0.05] }}
                    transition={{ duration: 25, repeat: Infinity, ease: "linear", delay: 2 }}
                    className="absolute top-[50%] -left-[10%] w-[500px] h-[500px] bg-amber-500/10 rounded-full blur-[100px]"
                />
            </div>

            {/* ── Header ─────────────────────────────────────── */}
            <header className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6 relative z-10">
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
                        Predictive Intelligence
                    </motion.div>
                    <motion.h2
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.1 }}
                        className="text-3xl md:text-4xl font-extrabold text-white tracking-tight flex items-center gap-3"
                    >
                        <span>Stock</span>
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-200 to-amber-500">Alerts</span>
                        <Zap className="text-amber-500" size={28} />
                    </motion.h2>
                    <motion.p
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.2 }}
                        className="text-slate-400 mt-2 text-base font-medium"
                    >
                        XGBoost-powered demand forecasting & proactive reorder alerts.
                    </motion.p>
                </div>

                <div className="flex items-center gap-3">
                    {/* WebSocket Status */}
                    <div className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border ${wsConnected
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        : 'bg-slate-800 text-slate-500 border-white/5'
                        }`}
                    >
                        {wsConnected ? <Wifi size={14} /> : <WifiOff size={14} />}
                        {wsConnected ? 'Live' : 'Offline'}
                    </div>

                    {/* Refresh Button */}
                    <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => fetchPredictions(true)}
                        disabled={isRefreshing}
                        className="flex items-center gap-2 px-5 py-2.5 bg-slate-900/80 border border-white/10 text-slate-300 rounded-xl text-sm font-bold hover:bg-slate-800 hover:border-amber-500/30 transition-all disabled:opacity-50"
                    >
                        <RefreshCw size={16} className={isRefreshing ? 'animate-spin' : ''} />
                        Refresh
                    </motion.button>

                    {/* Batch Trigger */}
                    <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={triggerBatch}
                        disabled={isRefreshing}
                        className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 text-slate-900 rounded-xl text-sm font-bold shadow-lg shadow-amber-900/20 hover:shadow-amber-500/30 transition-all disabled:opacity-50"
                    >
                        <Activity size={16} />
                        Run Batch
                    </motion.button>
                </div>
            </header>

            {/* ── Error Banner ────────────────────────────────── */}
            <AnimatePresence>
                {error && (
                    <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="relative z-10 flex items-center gap-3 p-4 bg-red-500/10 border border-red-500/20 rounded-2xl text-red-400"
                    >
                        <AlertTriangle size={20} />
                        <div>
                            <p className="font-bold text-sm">ML Service Error</p>
                            <p className="text-xs text-red-400/80">{error}. Make sure the ML service is running on port 8500.</p>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ── Stats Cards ────────────────────────────────── */}
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.2 }}
                className="grid grid-cols-2 md:grid-cols-4 gap-4 relative z-10"
            >
                <StatMiniCard
                    label="Total Items" value={stats.total}
                    icon={Package} gradient="from-slate-400 to-slate-500"
                />
                <StatMiniCard
                    label="Reorder Needed" value={stats.reorderNeeded}
                    icon={AlertTriangle} gradient="from-orange-400 to-orange-600"
                    alert={stats.reorderNeeded > 0}
                />
                <StatMiniCard
                    label="Critical" value={stats.critical}
                    icon={ShieldAlert} gradient="from-red-400 to-red-600"
                    alert={stats.critical > 0}
                />
                <StatMiniCard
                    label="Healthy" value={stats.healthy}
                    icon={CheckCircle2} gradient="from-emerald-400 to-emerald-600"
                />
            </motion.div>

            {/* ── Search & Filter Bar ────────────────────────── */}
            <div className="flex flex-col sm:flex-row gap-3 relative z-10">
                <div className="flex-1 relative">
                    <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                        type="text"
                        placeholder="Search by ingredient or category..."
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        className="w-full pl-11 pr-4 py-3 bg-slate-900/50 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-500/40 transition-colors"
                    />
                </div>
                <div className="relative">
                    <button
                        onClick={() => setShowFilterDropdown(!showFilterDropdown)}
                        className="flex items-center gap-2 px-5 py-3 bg-slate-900/50 border border-white/10 rounded-xl text-sm font-medium text-slate-300 hover:border-amber-500/30 transition-colors"
                    >
                        <Filter size={16} />
                        {filterSeverity === 'all' ? 'All Severities' : SEVERITY_CONFIG[filterSeverity]?.label}
                        <ChevronDown size={14} />
                    </button>
                    <AnimatePresence>
                        {showFilterDropdown && (
                            <motion.div
                                initial={{ opacity: 0, y: -5 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -5 }}
                                className="absolute right-0 top-full mt-2 bg-slate-900 border border-white/10 rounded-xl shadow-2xl shadow-black/50 overflow-hidden z-50 min-w-[180px]"
                            >
                                {['all', 'critical', 'high', 'medium', 'low'].map(s => (
                                    <button
                                        key={s}
                                        onClick={() => { setFilterSeverity(s); setShowFilterDropdown(false); }}
                                        className={`w-full text-left px-4 py-2.5 text-sm font-medium transition-colors ${filterSeverity === s
                                            ? 'bg-amber-500/10 text-amber-400'
                                            : 'text-slate-400 hover:bg-white/5 hover:text-white'
                                            }`}
                                    >
                                        {s === 'all' ? 'All Severities' : SEVERITY_CONFIG[s]?.label}
                                    </button>
                                ))}
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>

            {/* ── Predictions Table ──────────────────────────── */}
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="relative z-10 bg-slate-900/50 backdrop-blur-md rounded-[2rem] border border-white/5 shadow-xl overflow-hidden"
            >
                {/* Table Header */}
                <div className="px-6 py-5 border-b border-white/5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div>
                        <h3 className="text-lg font-bold text-white flex items-center gap-2">
                            Ingredient Predictions
                            <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-xs font-bold border border-white/5">
                                {sorted.length} items
                            </span>
                        </h3>
                    </div>
                    {lastUpdated && (
                        <span className="text-xs text-slate-500 font-medium">
                            Last updated: {lastUpdated.toLocaleTimeString()}
                        </span>
                    )}
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead>
                            <tr className="text-xs font-bold text-slate-500 uppercase tracking-wider border-b border-white/5">
                                <th className="text-left px-6 py-4">Ingredient</th>
                                <th className="text-left px-4 py-4">Category</th>
                                <th className="text-right px-4 py-4">Current Stock</th>
                                <th className="text-right px-4 py-4">Predicted Usage/Day</th>
                                <th className="text-right px-4 py-4">Days Until Stockout</th>
                                <th className="text-center px-4 py-4">Severity</th>
                                <th className="text-center px-4 py-4">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            <AnimatePresence>
                                {sorted.map((item, idx) => (
                                    <PredictionRow key={item.ingredient_id} item={item} index={idx} />
                                ))}
                            </AnimatePresence>
                            {sorted.length === 0 && (
                                <tr>
                                    <td colSpan={7} className="text-center py-16 text-slate-500">
                                        {searchQuery || filterSeverity !== 'all'
                                            ? 'No items match your filters.'
                                            : 'No prediction data available. Run a batch job to get started.'
                                        }
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </motion.div>
        </section>
    );
};

// ═════════════════════════════════════════════════════════════════
//  SUB-COMPONENTS
// ═════════════════════════════════════════════════════════════════

const StatMiniCard = ({ label, value, icon: Icon, gradient, alert = false }) => (
    <motion.div
        whileHover={{ y: -4, scale: 1.02 }}
        className="relative bg-slate-900/50 backdrop-blur-md rounded-2xl p-5 border border-white/5 overflow-hidden group cursor-default"
    >
        <div className={`absolute -right-4 -top-4 w-20 h-20 rounded-full bg-gradient-to-br ${gradient} opacity-10 blur-xl group-hover:opacity-20 transition-all`} />
        <div className="relative z-10 flex items-center justify-between">
            <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">{label}</p>
                <p className="text-2xl font-extrabold text-white tabular-nums">{value}</p>
            </div>
            <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center text-white shadow-lg`}>
                <Icon size={20} />
            </div>
        </div>
        {alert && (
            <div className="absolute top-2 right-2 w-2.5 h-2.5 bg-red-500 rounded-full animate-pulse" />
        )}
    </motion.div>
);

const PredictionRow = ({ item, index }) => {
    const sev = SEVERITY_CONFIG[item.severity] || SEVERITY_CONFIG.low;
    const SevIcon = sev.icon;

    // Stock level bar (visual indicator)
    const maxStock = 20; // reasonable visual max
    const stockPercent = Math.min((item.current_stock / maxStock) * 100, 100);
    const barColor = item.reorder_needed
        ? 'bg-gradient-to-r from-red-500 to-orange-500'
        : 'bg-gradient-to-r from-emerald-500 to-emerald-400';

    return (
        <motion.tr
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.03 }}
            className={`border-b border-white/5 transition-colors hover:bg-white/[0.02] group ${item.reorder_needed ? 'bg-red-500/[0.03]' : ''
                }`}
        >
            {/* Ingredient Name */}
            <td className="px-6 py-4">
                <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-lg bg-gradient-to-br ${sev.gradient} flex items-center justify-center text-white shrink-0 ${sev.pulse ? 'animate-pulse' : ''}`}>
                        <Package size={16} />
                    </div>
                    <div>
                        <p className="text-sm font-bold text-white group-hover:text-amber-400 transition-colors">{item.name}</p>
                        <p className="text-xs text-slate-500">{item.ingredient_id}</p>
                    </div>
                </div>
            </td>

            {/* Category */}
            <td className="px-4 py-4">
                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-800 text-slate-400 border border-white/5">
                    {item.category}
                </span>
            </td>

            {/* Current Stock + Bar */}
            <td className="px-4 py-4 text-right">
                <div className="flex flex-col items-end gap-1.5">
                    <span className="text-sm font-bold text-white tabular-nums">
                        {item.current_stock} <span className="text-slate-500 font-medium text-xs">{item.unit}</span>
                    </span>
                    <div className="w-20 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${stockPercent}%` }}
                            transition={{ duration: 1, delay: index * 0.05 }}
                            className={`h-full rounded-full ${barColor}`}
                        />
                    </div>
                </div>
            </td>

            {/* Predicted Usage */}
            <td className="px-4 py-4 text-right">
                <span className="text-sm font-bold text-slate-300 tabular-nums">
                    {item.predicted_daily_usage.toFixed(2)}
                    <span className="text-slate-500 text-xs font-medium"> /{item.unit}/day</span>
                </span>
            </td>

            {/* Days Until Stockout */}
            <td className="px-4 py-4 text-right">
                <span className={`text-sm font-extrabold tabular-nums ${item.days_until_stockout <= 1 ? 'text-red-400' :
                    item.days_until_stockout <= 3 ? 'text-orange-400' :
                        item.days_until_stockout <= 7 ? 'text-yellow-400' : 'text-emerald-400'
                    }`}>
                    {item.days_until_stockout.toFixed(1)}
                    <span className="text-slate-500 font-medium text-xs"> days</span>
                </span>
            </td>

            {/* Severity Badge */}
            <td className="px-4 py-4 text-center">
                <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold tracking-wider ${sev.bg} ${sev.color} ${sev.border} border`}>
                    <SevIcon size={12} />
                    {sev.label}
                </span>
            </td>

            {/* Status */}
            <td className="px-4 py-4 text-center">
                {item.reorder_needed ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold tracking-wider bg-red-500/10 text-red-400 border border-red-500/20">
                        <ArrowRight size={12} />
                        REORDER
                    </span>
                ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        <CheckCircle2 size={12} />
                        OK
                    </span>
                )}
            </td>
        </motion.tr>
    );
};

export default StockAlerts;
