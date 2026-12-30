import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import axios from 'axios';
import QRCode from 'qrcode';
import { getInventoryItems, createInventoryItem, updateInventoryItem, deleteInventoryItem } from '../services/api';
import { useToast } from '../context/ToastContext';
import ConfirmModal from '../components/ui/ConfirmModal';
import {
    Plus, Edit2, Trash2, X, Search, Filter,
    AlertTriangle, Package, CheckCircle, TrendingUp,
    Download, RefreshCw, MoreVertical, DollarSign, Camera, QrCode,
    Zap, ShieldAlert, ArrowRight, CheckCircle2, Clock, Activity, Wifi, WifiOff, ChevronDown
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { motion, AnimatePresence } from 'framer-motion';

const ML_API = '/ml-api';

const SEVERITY_CONFIG = {
    critical: { label: 'CRITICAL', color: 'text-red-400', bg: 'bg-red-500/10', border: 'border-red-500/30', gradient: 'from-red-500 to-red-600', icon: ShieldAlert, pulse: true },
    high: { label: 'HIGH', color: 'text-orange-400', bg: 'bg-orange-500/10', border: 'border-orange-500/30', gradient: 'from-orange-500 to-orange-600', icon: AlertTriangle, pulse: false },
    medium: { label: 'MEDIUM', color: 'text-yellow-400', bg: 'bg-yellow-500/10', border: 'border-yellow-500/30', gradient: 'from-yellow-500 to-yellow-600', icon: Clock, pulse: false },
    low: { label: 'LOW', color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', gradient: 'from-emerald-500 to-emerald-600', icon: CheckCircle2, pulse: false },
};

// --- Mini Stats Card Component (From Stock Alerts) ---
const StatMiniCard = ({ label, value, icon: Icon, gradient, alert = false }) => (
    <motion.div
        whileHover={{ y: -4, scale: 1.02 }}
        className="relative bg-slate-900/50 backdrop-blur-md rounded-2xl p-5 border border-white/5 overflow-hidden group cursor-default shadow-xl"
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
            <div className="absolute top-2 right-2 w-2.5 h-2.5 bg-red-500 rounded-full animate-pulse shadow-[0_0_10px_rgba(239,68,68,0.8)]" />
        )}
    </motion.div>
);


// --- Status Badge ---
const StockBadge = ({ quantity, reorderLevel }) => {
    let status = 'In Stock';
    let colorClass = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
    let Icon = CheckCircle;

    if (quantity === 0) {
        status = 'Out of Stock';
        colorClass = 'bg-red-500/10 text-red-400 border-red-500/20';
        Icon = X;
    } else if (quantity <= reorderLevel) {
        status = 'Low Stock';
        colorClass = 'bg-amber-500/10 text-amber-400 border-amber-500/20';
        Icon = AlertTriangle;
    }

    return (
        <span className={`px-3 py-1 rounded-full text-xs font-semibold border flex items-center gap-1.5 w-fit ${colorClass}`}>
            <Icon size={12} />
            {status}
        </span>
    );
};

// --- Main Component ---
const InventoryManagement = () => {
    const { showToast } = useToast();
    const [items, setItems] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [currentItem, setCurrentItem] = useState(null);
    const [itemToDelete, setItemToDelete] = useState(null);
    const [isScannerOpen, setIsScannerOpen] = useState(false);
    
    // ML Alerts State
    const [mlPredictions, setMlPredictions] = useState({});

    // Filters
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('All');
    const [filterSeverity, setFilterSeverity] = useState('all');
    const [showFilterDropdown, setShowFilterDropdown] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [wsConnected, setWsConnected] = useState(false);

    // Trigger ML logic
    const triggerBatch = async () => {
        try {
            setIsRefreshing(true);
            const res = await fetch(`${ML_API}/trigger-batch`, { method: 'POST' });
            if (!res.ok) throw new Error(`Batch trigger failed: ${res.status}`);
            await fetchData(true);
            showToast('ML Batch processing complete', 'success');
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            setIsRefreshing(false);
        }
    };

    const fetchData = useCallback(async (silent = false) => {
        try {
            if (!silent) setIsLoading(true);
            
            // Fetch both static DB inventory and dynamic ML predictions
            const mlFetch = axios.post(`${ML_API}/predict`)
                .then(res => res.data)
                .catch(e => {
                    console.error("ML FETCH EXCEPTION (Axios):", e);
                    return [];
                });

            const [invResponse, mlResponse] = await Promise.all([
                getInventoryItems(),
                mlFetch
            ]);
            
            console.log("Axios ML Response Length:", mlResponse.length);
            setItems(invResponse.data);
            
            // Map ML predictions by object ID
            const mlMap = {};
            if (Array.isArray(mlResponse)) {
                mlResponse.forEach(p => {
                    mlMap[p.ingredient_id] = p;
                });
            }
            console.log("Populated ML MAP Keys:", Object.keys(mlMap).length);
            setMlPredictions(mlMap);
            
        } catch (err) {
            if (!silent) showToast('Failed to fetch inventory or ML predictions', 'error');
        } finally {
            setIsLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        fetchData();
        
        // --- Real-time Inventory Polling via WebSocket ---
        const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
        const wsUrl = `${protocol}://${window.location.host}${ML_API}/ws/alerts`;
        
        const ws = new WebSocket(wsUrl);
        
        ws.onopen = () => setWsConnected(true);
        ws.onclose = () => setWsConnected(false);
        ws.onerror = () => setWsConnected(false);

        ws.onmessage = (event) => {
            try {
                const payload = JSON.parse(event.data);
                if (payload.event === 'low_stock_alert') {
                    // Update predictions purely in ML map to show smart targets
                    setMlPredictions(prev => {
                        const updated = { ...prev };
                        if (payload.alerts) {
                            payload.alerts.forEach(alert => {
                                updated[alert.ingredient_id] = alert;
                            });
                        }
                        return updated;
                    });
                    
                    // Also refresh DB to catch actual quantity changes
                    fetchData(true);
                }
            } catch (err) {}
        };
        
        return () => ws.close();
    }, [fetchData]);

    // Stats Calculations
    const stats = useMemo(() => {
        const totalItems = items.length;
        const lowStock = items.filter(i => i.quantity <= i.reorderLevel).length;
        const totalValue = items.reduce((acc, item) => acc + (item.quantity * (item.price || 0)), 0);
        const categories = new Set(items.map(i => i.category)).size;
        return { totalItems, lowStock, totalValue, categories };
    }, [items]);

    const filteredItems = useMemo(() => {
        let debugFirstItem = true;
        return items.filter(item => {
            const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase());
            const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
            
            let matchesSeverity = true;
            if (filterSeverity !== 'all') {
                const mlData = mlPredictions[item._id];
                if (debugFirstItem && filterSeverity !== 'low') {
                    console.log(`Checking item ${item._id} (${item.name}). ML Data present?`, !!mlData);
                    if (mlData) console.log(`  -> ML Severity: ${mlData.severity}, Target Filter: ${filterSeverity}`);
                    debugFirstItem = false;
                }
                const itemSeverity = mlData ? mlData.severity : 'low';
                matchesSeverity = itemSeverity === filterSeverity;
            }
            
            return matchesSearch && matchesCategory && matchesSeverity;
        }).sort((a, b) => {
            // Sort to automatically bubble items requiring reorder to the top
            const aReorder = mlPredictions[a._id]?.reorder_needed || (a.quantity <= a.reorderLevel);
            const bReorder = mlPredictions[b._id]?.reorder_needed || (b.quantity <= b.reorderLevel);
            if (aReorder && !bReorder) return -1;
            if (!aReorder && bReorder) return 1;
            return 0;
        });
    }, [items, searchQuery, selectedCategory, filterSeverity, mlPredictions]);

    useEffect(() => {
        let html5QrCode;
        
        // Helper: Parses scanned text for embedded dates
        const parseBarcodeData = (text) => {
            let extracted = { idOrBarcode: text, name: null, category: null, mfgDate: null, expiryDate: null };

            // 1. Try to parse as JSON (Custom QR)
            try {
                const data = JSON.parse(text);
                if (data.id || data.name) {
                    extracted.idOrBarcode = data.id || text;
                    if (data.name) extracted.name = data.name;
                    if (data.cat) extracted.category = data.cat;
                    if (data.mfg) extracted.mfgDate = new Date(data.mfg);
                    if (data.exp) extracted.expiryDate = new Date(data.exp);
                    return extracted;
                }
            } catch (e) { /* Not JSON, ignore */ }

            // 2. Try to parse as GS1-128 standard (AI 11 for mfg, 17 for expiry)
            const mfgMatch = text.match(/11(\d{6})/);
            const expMatch = text.match(/17(\d{6})/);
            
            if (mfgMatch || expMatch) {
                const gtinMatch = text.match(/01(\d{14})/);
                if (gtinMatch) extracted.idOrBarcode = gtinMatch[1];

                const parseYYMMDD = (str) => {
                    const year = parseInt(str.substring(0, 2), 10);
                    const fullYear = year < 50 ? 2000 + year : 1900 + year;
                    return new Date(fullYear, parseInt(str.substring(2, 4), 10) - 1, parseInt(str.substring(4, 6), 10));
                };

                if (mfgMatch) extracted.mfgDate = parseYYMMDD(mfgMatch[1]);
                if (expMatch) extracted.expiryDate = parseYYMMDD(expMatch[1]);
            }

            return extracted;
        };

        const stopScanner = async () => {
            if (html5QrCode && html5QrCode.isScanning) {
                try {
                    await html5QrCode.stop();
                    console.log("Scanner stopped successfully");
                } catch (err) {
                    console.error("Failed to stop scanner", err);
                }
            }
        };

        const startScanner = async () => {
            if (!window.isSecureContext) {
                showToast("Camera access requires a secure context (HTTPS) on mobile.", "error", 5000);
                setIsScannerOpen(false);
                return;
            }
            const element = document.getElementById("qr-reader");
            if (!element) return;

            html5QrCode = new Html5Qrcode("qr-reader");
            
            const config = { 
                fps: 10, 
                qrbox: { width: 250, height: 250 },
                aspectRatio: 1.0
            };

            try {
                await html5QrCode.start(
                    { facingMode: "environment" }, 
                    config,
                    async (decodedText) => {
                        console.log("Scanned text:", decodedText);
                        await stopScanner();
                        setIsScannerOpen(false);
                        setIsLoading(true);
                        
                        try {
                            const parsedData = parseBarcodeData(decodedText);
                            const res = await getInventoryItems(); // Ideally would use getInventoryItemByBarcode if available
                            const items = res.data;
                            const existingItem = items.find(i => i.barcode === parsedData.idOrBarcode || i._id === parsedData.idOrBarcode);

                            if (existingItem) {
                                setCurrentItem(existingItem);
                            } else {
                                // Default new item structure
                                setCurrentItem({
                                    name: parsedData.name || '',
                                    category: parsedData.category || 'Produce',
                                    barcode: parsedData.idOrBarcode,
                                    mfgDate: parsedData.mfgDate ? parsedData.mfgDate.toISOString().split('T')[0] : '',
                                    expiryDate: parsedData.expiryDate ? parsedData.expiryDate.toISOString().split('T')[0] : '',
                                    quantity: 0
                                });
                            }
                            setIsModalOpen(true);
                        } catch (err) {
                            console.error("Error processing scan", err);
                            showToast("Error processing scan", "error");
                        } finally {
                            setIsLoading(false);
                        }
                    },
                    (error) => {
                        // Scan failed, usually ignore
                    }
                );
            } catch (err) {
                console.error("Detailed Camera Start Error:", err);
                if (err.name === 'NotAllowedError') {
                    showToast("Camera access denied. Please enable permissions.", "error");
                } else if (err.name === 'NotFoundError') {
                    showToast("No camera found on this device.", "error");
                } else {
                    showToast("Failed to start camera. Try again.", "error");
                }
                setIsScannerOpen(false);
            }
        };

        if (isScannerOpen) {
            startScanner();
        }

        return () => {
            stopScanner();
        };
    }, [isScannerOpen, showToast]);

    const handleSave = async (itemData) => {
        try {
            if (currentItem) {
                await updateInventoryItem(currentItem._id, itemData);
                showToast('Item updated successfully', 'success');
            } else {
                await createInventoryItem(itemData);
                showToast('Item added successfully', 'success');
            }
            fetchData();
            setIsModalOpen(false);
        } catch (err) {
            showToast(err.response?.data?.message || 'Failed to save item', 'error');
        }
    };

    const handleDelete = async () => {
        if (!itemToDelete) return;
        try {
            await deleteInventoryItem(itemToDelete._id);
            fetchData();
            showToast('Item deleted successfully', 'success');
        } catch (err) {
            showToast('Failed to delete item', 'error');
        } finally {
            setItemToDelete(null);
        }
    };

    const exportData = () => {
        const headers = ["Name", "Category", "Quantity", "Unit", "Reorder Level", "Supplier"];
        const csvContent = "data:text/csv;charset=utf-8,"
            + headers.join(",") + "\n"
            + items.map(e => `${e.name},${e.category},${e.quantity},${e.unit},${e.reorderLevel},${e.supplier}`).join("\n");

        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", "inventory_report.csv");
        document.body.appendChild(link);
        link.click();
    };

    return (
        <section className="p-6 space-y-8 min-h-screen bg-slate-950 text-slate-200">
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
            <header className="flex flex-col xl:flex-row justify-between items-start xl:items-end gap-6 relative z-10">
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
                        className="text-3xl md:text-4xl font-extrabold text-white tracking-tight flex flex-wrap items-center gap-3"
                    >
                        <span>Smart</span>
                        <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-200 to-amber-500">Inventory Hub</span>
                        <Zap className="text-amber-500" size={28} />
                    </motion.h2>
                    <motion.p
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.2 }}
                        className="text-slate-400 mt-2 text-base font-medium"
                    >
                        Manage stock, track usage, and monitor AI-driven reorder alerts.
                    </motion.p>
                </div>

                <div className="flex flex-wrap items-center gap-3 w-full xl:w-auto mt-4 xl:mt-0">
                    <div className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold border ${wsConnected ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-slate-800 text-slate-500 border-white/5'}`}>
                        {wsConnected ? <Wifi size={14} /> : <WifiOff size={14} />}
                        {wsConnected ? 'Live' : 'Offline'}
                    </div>

                    <motion.button onClick={() => fetchData(true)} disabled={isRefreshing} whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="flex items-center gap-2 px-4 py-2.5 bg-slate-900/80 border border-white/10 text-slate-300 rounded-xl text-sm font-bold hover:bg-slate-800 hover:border-amber-500/30 transition-all">
                        <RefreshCw size={16} className={isRefreshing ? 'animate-spin' : ''} />
                    </motion.button>

                    <button onClick={() => setIsScannerOpen(true)} className="flex items-center gap-2 px-4 py-2.5 bg-slate-900 border border-indigo-500/30 text-indigo-400 rounded-xl hover:bg-indigo-500/10 font-bold transition-all text-sm">
                        <Camera size={16} /> Scan
                    </button>
                    
                    <button onClick={exportData} className="flex items-center gap-2 px-4 py-2.5 bg-slate-900 border border-white/10 text-emerald-400 rounded-xl hover:bg-emerald-500/10 font-bold transition-all text-sm">
                        <Download size={16} /> Export
                    </button>

                    <button onClick={() => { setCurrentItem(null); setIsModalOpen(true); }} className="flex items-center gap-2 px-4 py-2.5 bg-blue-600/20 text-blue-400 border border-blue-500/30 rounded-xl hover:bg-blue-600/30 font-bold transition-all text-sm">
                        <Plus size={16} /> Add 
                    </button>

                    <motion.button onClick={triggerBatch} disabled={isRefreshing} whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 text-slate-900 rounded-xl text-sm font-extrabold shadow-lg shadow-amber-900/20 hover:shadow-amber-500/30 transition-all transform ml-auto xl:ml-0">
                        <Activity size={16} /> Run ML Batch
                    </motion.button>
                </div>
            </header>

            {/* ── Stats Cards ────────────────────────────────── */}
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.2 }}
                className="grid grid-cols-2 lg:grid-cols-4 gap-4 relative z-10"
            >
                <StatMiniCard
                    label="Total Items" value={stats.totalItems}
                    icon={Package} gradient="from-slate-400 to-slate-500"
                />
                <StatMiniCard
                    label="Reorder Needed" value={stats.lowStock}
                    icon={AlertTriangle} gradient="from-orange-400 to-orange-600"
                    alert={stats.lowStock > 0}
                />
                <StatMiniCard
                    label="ML Critical Items" value={Object.values(mlPredictions).filter(p => p.severity === 'critical').length}
                    icon={ShieldAlert} gradient="from-red-400 to-red-600"
                    alert={Object.values(mlPredictions).filter(p => p.severity === 'critical').length > 0}
                />
                <StatMiniCard
                    label="Stock Value" value={stats.totalValue >= 1000 ? `₹${(stats.totalValue/1000).toFixed(1)}k` : `₹${stats.totalValue.toFixed(0)}`}
                    icon={DollarSign} gradient="from-emerald-400 to-emerald-600"
                />
            </motion.div>

            {/* Controls & Table */}
            <div className="relative z-10 bg-slate-900/50 backdrop-blur-xl rounded-[2rem] shadow-xl border border-white/5 overflow-hidden">
                {/* Filters */}
                <div className="p-5 border-b border-white/5 flex flex-col xl:flex-row gap-4 justify-between items-center bg-slate-900/30">
                    <div className="relative w-full xl:w-96">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={20} />
                        <input
                            type="text"
                            placeholder="Search by ingredient name..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-10 pr-4 py-2.5 bg-slate-800/80 border border-white/5 rounded-xl focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition-all text-white placeholder-slate-500 text-sm"
                        />
                    </div>
                    
                    <div className="flex flex-col sm:flex-row items-center gap-3 w-full xl:w-auto">
                        <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto no-scrollbar">
                            {['All', 'Produce', 'Meat', 'Dairy', 'Dry Goods', 'Beverage'].map(cat => (
                                <button
                                    key={cat}
                                    onClick={() => setSelectedCategory(cat)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors border ${selectedCategory === cat
                                        ? 'bg-amber-500/20 text-amber-400 border-amber-500/50'
                                        : 'bg-slate-800 text-slate-400 border-white/5 hover:bg-slate-700 hover:text-white'
                                        }`}
                                >
                                    {cat}
                                </button>
                            ))}
                        </div>

                        {/* ML Severity Filter */}
                        <div className="relative w-full sm:w-auto">
                            <button
                                onClick={() => setShowFilterDropdown(!showFilterDropdown)}
                                className="w-full sm:w-48 flex items-center justify-between gap-2 px-4 py-2 bg-slate-800 border border-white/5 rounded-xl text-sm font-bold text-slate-300 hover:border-amber-500/30 transition-colors"
                            >
                                <span className="flex items-center gap-2">
                                    <Filter size={16} className="text-amber-500" />
                                    {filterSeverity === 'all' ? 'All Severities' : SEVERITY_CONFIG[filterSeverity]?.label}
                                </span>
                                <ChevronDown size={14} />
                            </button>
                            <AnimatePresence>
                                {showFilterDropdown && (
                                    <motion.div
                                        initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }}
                                        className="absolute right-0 top-full mt-2 w-full sm:w-48 bg-slate-900 border border-white/10 rounded-xl shadow-2xl shadow-black/50 overflow-hidden z-50"
                                    >
                                        {['all', 'critical', 'high', 'medium', 'low'].map(s => (
                                            <button
                                                key={s}
                                                onClick={() => { setFilterSeverity(s); setShowFilterDropdown(false); }}
                                                className={`w-full text-left px-4 py-2.5 text-xs font-bold transition-colors ${filterSeverity === s ? 'bg-amber-500/10 text-amber-400' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}
                                            >
                                                {s === 'all' ? 'All Severities' : SEVERITY_CONFIG[s]?.label}
                                            </button>
                                        ))}
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    </div>
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead className="bg-slate-900/50 border-b border-white/5">
                            <tr>
                                <th className="px-4 md:px-8 py-4 md:py-5 text-left text-xs font-bold text-slate-500 uppercase tracking-widest whitespace-nowrap">Item details</th>
                                <th className="px-4 md:px-6 py-4 md:py-5 text-left text-xs font-bold text-slate-500 uppercase tracking-widest whitespace-nowrap">Category</th>
                                <th className="px-4 md:px-6 py-4 md:py-5 text-left text-xs font-bold text-slate-500 uppercase tracking-widest whitespace-nowrap">Stock Level</th>
                                <th className="px-4 md:px-6 py-4 md:py-5 text-left text-xs font-bold text-slate-500 uppercase tracking-widest whitespace-nowrap">Status</th>
                                <th className="px-4 md:px-8 py-4 md:py-5 text-right text-xs font-bold text-slate-500 uppercase tracking-widest whitespace-nowrap">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {isLoading ? (
                                <tr>
                                    <td colSpan="5" className="p-12 text-center text-slate-500">
                                        <RefreshCw className="animate-spin mx-auto mb-3 opacity-50" size={32} />
                                        <span className="text-sm font-medium">Synced with inventory...</span>
                                    </td>
                                </tr>
                            ) : isScannerOpen ? (
                                <tr>
                                    <td colSpan="5" className="p-12 text-center text-slate-500">
                                        <div id="qr-reader" className="rounded-2xl overflow-hidden border-2 border-dashed border-white/20"></div>
                                        <p className="text-center text-sm text-slate-400 mt-4">Point your camera at the product's Barcode or QR code</p>
                                        <button
                                            onClick={() => setIsScannerOpen(false)}
                                            className="mt-4 flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-xl hover:bg-red-700 transition-colors mx-auto"
                                        >
                                            <X size={18} /> Close Scanner
                                        </button>
                                    </td>
                                </tr>
                            ) : filteredItems.length === 0 ? (
                                <tr>
                                    <td colSpan="5" className="p-12 text-center text-slate-500">
                                        <Package className="mx-auto mb-3 opacity-20" size={48} />
                                        <p className="font-medium">No items found</p>
                                        <p className="text-sm opacity-60">Try adjusting your filters</p>
                                    </td>
                                </tr>
                            ) : (
                                filteredItems.map(item => (
                                    <motion.tr
                                        layout
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        exit={{ opacity: 0 }}
                                        key={item._id}
                                        className="hover:bg-white/5 transition-colors group cursor-default"
                                    >
                                        <td className="px-4 md:px-8 py-4 md:py-5">
                                            <div className="flex items-center gap-3 md:gap-4">
                                                <div className="w-10 h-10 md:w-12 md:h-12 rounded-xl md:rounded-2xl bg-slate-800 border border-white/5 flex items-center justify-center text-indigo-400 font-bold text-lg md:text-xl shadow-lg shadow-black/20 group-hover:scale-110 transition-transform duration-300 shrink-0">
                                                    {item.name.charAt(0)}
                                                </div>
                                                <div>
                                                    <p className="font-bold text-white text-lg leading-tight">{item.name}</p>
                                                    <p className="text-xs text-slate-500 font-medium flex items-center gap-1 mt-0.5">
                                                        {item.barcode ? (
                                                            <><QrCode size={10} /> {item.barcode}</>
                                                        ) : item.supplier ? (
                                                            <><Package size={10} /> {item.supplier}</>
                                                        ) : 'No Supplier / Barcode'}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 md:px-6 py-4 md:py-5">
                                            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-slate-800 text-slate-300 border border-white/5 whitespace-nowrap">
                                                {item.category}
                                            </span>
                                        </td>
                                        <td className="px-4 md:px-6 py-4 md:py-5 w-1/4">
                                            {(() => {
                                                const mlData = mlPredictions[item._id];
                                                // Intelligent ML metrics if available, fallback to static defaults
                                                const safeStockTarget = mlData ? Math.ceil(mlData.predicted_daily_usage * 14) : item.reorderLevel * 3;
                                                const daysLeft = mlData ? mlData.days_until_stockout.toFixed(1) : null;
                                                const barColor = mlData && mlData.reorder_needed 
                                                    ? 'bg-gradient-to-r from-red-500 to-orange-600 shadow-red-500/50'
                                                    : 'bg-gradient-to-r from-emerald-500 to-teal-600 shadow-emerald-500/50';

                                                return (
                                                    <div className="space-y-2">
                                                        <div className="flex justify-between text-xs font-bold items-end">
                                                            <div>
                                                                <span className="text-slate-300 text-sm">{item.quantity}</span>
                                                                <span className="text-slate-500 font-normal ml-1">{item.unit}</span>
                                                            </div>
                                                            <div className="text-right flex flex-col items-end">
                                                                {mlData ? (
                                                                    <span className={`px-2 py-0.5 rounded flex items-center gap-1 ${mlData.reorder_needed ? 'bg-red-500/10 text-red-500' : 'bg-emerald-500/10 text-emerald-400'}`}>
                                                                        <Clock size={10} /> 
                                                                        {daysLeft} days left
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-slate-500">Target: {safeStockTarget}</span>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden shadow-inner border border-white/5 relative">
                                                            <motion.div
                                                                initial={{ width: 0 }}
                                                                animate={{ width: `${Math.min((item.quantity / (safeStockTarget || 1)) * 100, 100)}%` }}
                                                                transition={{ duration: 1, ease: "easeOut" }}
                                                                className={`h-full rounded-full ${barColor}`}
                                                            />
                                                        </div>
                                                        {mlData && (
                                                            <p className="text-[10px] text-slate-500 font-medium">
                                                                ML Req: <span className="text-amber-500">{mlData.predicted_daily_usage.toFixed(2)} {item.unit}/day</span>
                                                            </p>
                                                        )}
                                                    </div>
                                                );
                                            })()}
                                        </td>
                                        <td className="px-4 md:px-6 py-4 md:py-5">
                                            {mlPredictions[item._id] && mlPredictions[item._id].reorder_needed ? (
                                                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-red-500/10 text-red-400 border border-red-500/20 shadow-[0_0_10px_rgba(239,68,68,0.2)] animate-pulse">
                                                    <ShieldAlert size={12} /> ML ACTION REQ
                                                </span>
                                            ) : (
                                                <StockBadge quantity={item.quantity} reorderLevel={item.reorderLevel} />
                                            )}
                                        </td>
                                        <td className="px-4 md:px-8 py-4 md:py-5 text-right">
                                            <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-all duration-200 transform translate-x-2 group-hover:translate-x-0">
                                                <button
                                                    onClick={() => { setCurrentItem(item); setIsModalOpen(true); }}
                                                    className="p-2 text-indigo-400 hover:bg-indigo-500/10 hover:text-indigo-300 rounded-xl transition-colors"
                                                    title="Edit"
                                                >
                                                    <Edit2 size={18} />
                                                </button>
                                                <button
                                                    onClick={() => setItemToDelete(item)}
                                                    className="p-2 text-red-400 hover:bg-red-500/10 hover:text-red-300 rounded-xl transition-colors"
                                                    title="Delete"
                                                >
                                                    <Trash2 size={18} />
                                                </button>
                                            </div>
                                        </td>
                                    </motion.tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Modals */}
            <AnimatePresence>
                {isModalOpen && (
                    <InventoryModal
                        item={currentItem}
                        onClose={() => setIsModalOpen(false)}
                        onSave={handleSave}
                    />
                )}
            </AnimatePresence>

            <ConfirmModal
                isOpen={!!itemToDelete}
                onClose={() => setItemToDelete(null)}
                onConfirm={handleDelete}
                title="Delete Item"
                message={`Are you sure you want to remove ${itemToDelete?.name} from inventory?`}
                confirmText="Delete Permanently"
            />
        </section>
    );
};

// --- Modal Component ---
const InventoryModal = ({ item, onClose, onSave }) => {
    const [generatedQR, setGeneratedQR] = useState(null);
    const [formData, setFormData] = useState({
        name: item?.name || '',
        category: item?.category || 'Produce',
        quantity: item?.quantity || 0,
        unit: item?.unit || 'kg',
        supplier: item?.supplier || '',
        reorderLevel: item?.reorderLevel || 10,
        price: item?.price || 0,
        barcode: item?.barcode || '',
        mfgDate: item?.mfgDate ? new Date(item.mfgDate).toISOString().split('T')[0] : '',
        expiryDate: item?.expiryDate ? new Date(item.expiryDate).toISOString().split('T')[0] : ''
    });

    const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

    const generateQR = async () => {
        try {
            const qrData = { 
                id: item._id,
                name: item.name,
                cat: item.category
            };
            if (item.mfgDate) qrData.mfg = new Date(item.mfgDate).toISOString().split('T')[0];
            if (item.expiryDate) qrData.exp = new Date(item.expiryDate).toISOString().split('T')[0];
            
            const url = await QRCode.toDataURL(JSON.stringify(qrData), { width: 300, margin: 2 });
            setGeneratedQR(url);
        } catch(e) {
            console.error(e);
        }
    };

    useEffect(() => {
        const handleEsc = (e) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', handleEsc);
        return () => window.removeEventListener('keydown', handleEsc);
    }, [onClose]);

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="bg-slate-900 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden border border-white/10"
            >
                <div className="px-8 py-6 border-b border-white/5 flex justify-between items-center bg-slate-800/50">
                    <div>
                        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                            {item ? 'Edit Item' : 'Add New Item'}
                        </h2>
                        <p className="text-sm text-slate-400 mt-1">Enter product details below</p>
                    </div>
                    <div className="flex items-center gap-3">
                        {item && (
                            <button 
                                type="button"
                                onClick={generateQR}
                                className="p-2 text-indigo-400 hover:text-white hover:bg-indigo-600 rounded-xl transition-colors flex items-center gap-2 text-sm font-bold bg-indigo-500/10"
                            >
                                <QrCode size={18} /> Generate QR
                            </button>
                        )}
                        <button type="button" onClick={onClose} className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-full transition-colors">
                            <X size={24} />
                        </button>
                    </div>
                </div>

                <form onSubmit={(e) => { e.preventDefault(); onSave(formData); }} className="p-4 md:p-8 space-y-4 md:space-y-6 overflow-y-auto max-h-[70vh] custom-scrollbar">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                        <div className="md:col-span-2">
                            <label className="block text-sm font-bold text-slate-300 mb-2">Item Name</label>
                            <input
                                name="name"
                                value={formData.name}
                                onChange={handleChange}
                                className="w-full px-5 py-3 bg-slate-800 border border-white/10 rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all font-medium text-white placeholder-slate-500"
                                placeholder="e.g. Fresh Tomatoes"
                                autoFocus
                                required
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-bold text-slate-300 mb-2">Category</label>
                            <div className="relative">
                                <select
                                    name="category"
                                    value={formData.category}
                                    onChange={handleChange}
                                    className="w-full px-5 py-3 bg-slate-800 border border-white/10 rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all appearance-none font-medium text-white"
                                >
                                    {['Produce', 'Meat', 'Dairy', 'Dry Goods', 'Beverage', 'Other'].map(cat => (
                                        <option key={cat} value={cat} className="bg-slate-800 text-white">{cat}</option>
                                    ))}
                                </select>
                                <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                                    <MoreVertical size={16} />
                                </div>
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-bold text-slate-300 mb-2">Supplier</label>
                            <input
                                name="supplier"
                                value={formData.supplier}
                                onChange={handleChange}
                                className="w-full px-5 py-3 bg-slate-800 border border-white/10 rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all font-medium text-white placeholder-slate-500"
                                placeholder="Vendor Name"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-bold text-slate-300 mb-2">Quantity</label>
                            <div className="flex">
                                <input
                                    type="number"
                                    name="quantity"
                                    value={formData.quantity}
                                    onChange={handleChange}
                                    className="w-full px-5 py-3 bg-slate-800 border border-white/10 rounded-l-2xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all font-medium text-white placeholder-slate-500"
                                    required
                                />
                                <select
                                    name="unit"
                                    value={formData.unit}
                                    onChange={handleChange}
                                    className="px-4 py-3 border-y border-r border-white/10 rounded-r-2xl bg-slate-700 text-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none font-medium"
                                >
                                    {['kg', 'g', 'l', 'ml', 'unit(s)'].map(u => <option key={u} value={u} className="bg-slate-800">{u}</option>)}
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-bold text-slate-300 mb-2">Reorder Level</label>
                            <input
                                type="number"
                                name="reorderLevel"
                                value={formData.reorderLevel}
                                onChange={handleChange}
                                className="w-full px-5 py-3 bg-slate-800 border border-white/10 rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all font-medium text-white placeholder-slate-500"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-bold text-slate-300 mb-2">Barcode (Optional)</label>
                            <input
                                name="barcode"
                                value={formData.barcode}
                                onChange={handleChange}
                                className="w-full px-5 py-3 bg-slate-800 border border-white/10 rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all font-medium text-white placeholder-slate-500"
                                placeholder="Scan or type barcode"
                            />
                        </div>

                        <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/5">
                            <div className="space-y-2">
                                <label className="block text-sm font-bold text-slate-300 mb-2">Mfg Date</label>
                                <input
                                    type="date"
                                    name="mfgDate"
                                    value={formData.mfgDate}
                                    onChange={handleChange}
                                    className="w-full bg-slate-800 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all [color-scheme:dark]"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="block text-sm font-bold text-slate-300 mb-2">Expiry Date</label>
                                <input
                                    type="date"
                                    name="expiryDate"
                                    value={formData.expiryDate}
                                    onChange={handleChange}
                                    className="w-full bg-slate-800 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all [color-scheme:dark]"
                                />
                            </div>
                        </div>
                    </div>

                    {generatedQR && (
                        <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            className="mt-6 p-6 bg-slate-950/50 border border-white/5 rounded-2xl flex flex-col items-center justify-center space-y-4"
                        >
                            <h3 className="text-sm font-bold text-slate-300">Generated QR Code</h3>
                            <div className="bg-white p-2 rounded-xl">
                                <img src={generatedQR} alt="Product QR Code" className="w-48 h-48 object-contain rounded-lg" />
                            </div>
                            <a
                                href={generatedQR}
                                download={`QR_${formData.name.replace(/\s+/g, '_')}.png`}
                                className="flex items-center gap-2 px-6 py-2 bg-indigo-500 text-white rounded-xl hover:bg-indigo-600 font-semibold transition-colors shadow-lg shadow-indigo-500/20"
                            >
                                <Download size={16} /> Download Image
                            </a>
                        </motion.div>
                    )}
                    <div className="px-8 py-4 border-t border-white/5 bg-slate-800/50 flex justify-end gap-3 flex-shrink-0">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-6 py-2.5 rounded-xl text-sm font-bold text-slate-300 hover:text-white hover:bg-white/5 transition-colors border border-transparent"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-sm font-bold rounded-xl hover:shadow-lg hover:shadow-indigo-500/20 transition-all transform hover:-translate-y-0.5 active:scale-95 border border-white/10"
                        >
                            {item ? 'Save Changes' : 'Add Item'}
                        </button>
                    </div>
                </form>
            </motion.div>
        </div>
    );
};

export default InventoryManagement;
