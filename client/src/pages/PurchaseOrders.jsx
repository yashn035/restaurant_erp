import React, { useState, useEffect } from 'react';
import { getPurchaseOrders, approvePurchaseOrder, rejectPurchaseOrder, getExpiringItems } from '../services/api';
import { useToast } from '../context/ToastContext';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    Clock, CheckCircle, XCircle, AlertTriangle, 
    CalendarX, PackagePlus, Zap, CalendarDays, ThumbsUp, ThumbsDown
} from 'lucide-react';

const SEVERITY_COLORS = {
    critical: 'text-red-400 bg-red-500/10 border-red-500/30',
    high: 'text-orange-400 bg-orange-500/10 border-orange-500/30',
    medium: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/30',
    low: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30'
};

const PurchaseOrders = () => {
    const [activeTab, setActiveTab] = useState('pending'); // 'pending', 'history', 'expiring'
    const [orders, setOrders] = useState([]);
    const [expiringData, setExpiringData] = useState({ expiring: [], expired: [] });
    const [isLoading, setIsLoading] = useState(true);
    const { showToast } = useToast();

    useEffect(() => {
        fetchData();
    }, [activeTab]);

    const fetchData = async () => {
        setIsLoading(true);
        try {
            if (activeTab === 'expiring') {
                const res = await getExpiringItems();
                setExpiringData(res.data);
            } else {
                const statusQuery = activeTab === 'pending' ? 'Pending' : ''; // empty for history (all non-pending or just all)
                const res = await getPurchaseOrders(statusQuery);
                // If history, filter out pending
                let data = res.data;
                if (activeTab === 'history') {
                    data = data.filter(o => o.status !== 'Pending');
                }
                setOrders(data);
            }
        } catch (error) {
            console.error('Fetch error', error);
            showToast('Failed to fetch data', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    const handleAction = async (id, action) => {
        try {
            if (action === 'approve') {
                await approvePurchaseOrder(id, { approvedBy: 'Admin Admin' });
                showToast('Order approved successfully', 'success');
            } else {
                await rejectPurchaseOrder(id, { rejectedBy: 'Admin Admin' });
                showToast('Order rejected', 'info');
            }
            fetchData();
        } catch (error) {
            showToast(`Failed to ${action} order`, 'error');
        }
    };

    return (
        <section className="p-6 md:p-8 space-y-8 min-h-screen bg-slate-950 text-slate-200">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 pb-4 border-b border-white/5 relative z-10">
                <div>
                    <motion.div
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="inline-flex items-center gap-2 px-4 py-1.5 bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 rounded-full text-sm font-bold mb-3"
                    >
                        <PackagePlus size={14} />
                        Automated Procurement
                    </motion.div>
                    <h2 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight flex items-center gap-3">
                        Approvals & Restock
                    </h2>
                    <p className="text-slate-400 mt-2 text-base font-medium">
                        Review ML-generated purchase orders and monitor expiring stock.
                    </p>
                </div>
            </div>

            {/* Tabs */}
            <div className="flex bg-slate-900/50 p-1.5 rounded-2xl w-fit border border-white/5 shadow-xl relative z-10">
                {[
                    { id: 'pending', icon: Clock, label: 'Pending Approvals' },
                    { id: 'history', icon: CheckCircle, label: 'Order History' },
                    { id: 'expiring', icon: CalendarX, label: 'Expiring Items' }
                ].map(t => (
                    <button
                        key={t.id}
                        onClick={() => setActiveTab(t.id)}
                        className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${
                            activeTab === t.id 
                                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20' 
                                : 'text-slate-400 hover:text-white hover:bg-white/5'
                        }`}
                    >
                        <t.icon size={16} />
                        {t.label}
                    </button>
                ))}
            </div>

            {/* Content Area */}
            <div className="relative z-10 bg-slate-900/50 backdrop-blur-xl rounded-[2rem] shadow-xl border border-white/5 p-6 min-h-[500px]">
                {isLoading ? (
                    <div className="flex items-center justify-center h-64 text-slate-500">
                        <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1 }} className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full" />
                    </div>
                ) : (
                    <AnimatePresence mode="wait">
                        {activeTab === 'expiring' ? (
                            <motion.div key="expiring" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                                <div className="space-y-6">
                                    <h3 className="text-xl font-bold flex items-center gap-2 text-white"><CalendarX className="text-orange-500"/> Expiring in 3 Days</h3>
                                    {expiringData.expiring.length === 0 ? <p className="text-slate-500 italic">No items expiring soon.</p> : (
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                            {expiringData.expiring.map(item => (
                                                <div key={item._id} className="bg-slate-800/80 border border-orange-500/20 p-4 rounded-2xl shadow">
                                                    <h4 className="font-bold text-white text-lg">{item.name}</h4>
                                                    <p className="text-sm text-slate-400 mt-1">Stock: {item.quantity} {item.unit}</p>
                                                    <p className="text-sm font-semibold text-orange-400 mt-2 flex items-center gap-1"><CalendarDays size={14}/> {new Date(item.expiryDate).toLocaleDateString()}</p>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    <h3 className="text-xl font-bold flex items-center gap-2 text-white mt-10"><AlertTriangle className="text-red-500"/> Already Expired</h3>
                                    {expiringData.expired.length === 0 ? <p className="text-slate-500 italic">No expired items.</p> : (
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                            {expiringData.expired.map(item => (
                                                <div key={item._id} className="bg-red-500/10 border border-red-500/30 p-4 rounded-2xl shadow">
                                                    <h4 className="font-bold text-red-100 text-lg">{item.name}</h4>
                                                    <p className="text-sm text-red-200/60 mt-1">Stock: {item.quantity} {item.unit}</p>
                                                    <p className="text-sm font-bold text-red-400 mt-2 flex items-center gap-1"><AlertTriangle size={14}/> Expired on {new Date(item.expiryDate).toLocaleDateString()}</p>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </motion.div>
                        ) : (
                            <motion.div key="orders" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-white/5">
                                            <th className="py-4 px-4 text-xs font-bold text-slate-500 uppercase tracking-widest">Item & Context</th>
                                            <th className="py-4 px-4 text-xs font-bold text-slate-500 uppercase tracking-widest">ML Diagnosis</th>
                                            <th className="py-4 px-4 text-xs font-bold text-slate-500 uppercase tracking-widest text-right">Suggested Order</th>
                                            {activeTab === 'pending' && <th className="py-4 px-4 text-xs font-bold text-slate-500 uppercase tracking-widest text-right">Actions</th>}
                                            {activeTab === 'history' && <th className="py-4 px-4 text-xs font-bold text-slate-500 uppercase tracking-widest text-right">Status</th>}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/5">
                                        {orders.length === 0 ? (
                                            <tr>
                                                <td colSpan={4} className="py-10 text-center text-slate-500 font-medium">
                                                    No orders found.
                                                </td>
                                            </tr>
                                        ) : orders.map(order => (
                                            <tr key={order._id} className="hover:bg-white/[0.02] transition-colors">
                                                <td className="py-4 px-4">
                                                    <div className="font-bold text-white text-base">{order.itemName}</div>
                                                    <div className="text-xs text-slate-400 mt-1 flex items-center gap-2">
                                                        <span>Current: <strong className="text-slate-300">{order.currentStock} {order.unit}</strong></span>
                                                        <span>•</span>
                                                        <span>Source: <strong className="text-indigo-400 tracking-wider text-[10px]">{order.createdBy}</strong></span>
                                                    </div>
                                                </td>
                                                <td className="py-4 px-4">
                                                    {order.severity ? (
                                                        <div className="flex flex-col gap-1.5 items-start">
                                                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${SEVERITY_COLORS[order.severity] || SEVERITY_COLORS.low}`}>
                                                                {order.severity} RISK
                                                            </span>
                                                            <div className="text-xs text-slate-400 flex items-center gap-1.5">
                                                                <Clock size={12} className="text-amber-500" />
                                                                {order.daysUntilStockout} days until stockout
                                                            </div>
                                                        </div>
                                                    ) : <span className="text-xs text-slate-500">-</span>}
                                                </td>
                                                <td className="py-4 px-4 text-right">
                                                    <div className="text-xl font-extrabold text-emerald-400 tabular-nums">
                                                        +{order.suggestedQuantity} <span className="text-sm text-slate-500 font-medium">{order.unit}</span>
                                                    </div>
                                                </td>
                                                {activeTab === 'pending' && (
                                                    <td className="py-4 px-4">
                                                        <div className="flex items-center justify-end gap-2">
                                                            <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} onClick={() => handleAction(order._id, 'approve')} className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-lg text-xs font-bold hover:bg-emerald-500/20 transition-all">
                                                                <ThumbsUp size={14} /> Approve
                                                            </motion.button>
                                                            <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} onClick={() => handleAction(order._id, 'reject')} className="flex items-center gap-1.5 px-3 py-1.5 bg-red-500/10 border border-red-500/30 text-red-400 rounded-lg text-xs font-bold hover:bg-red-500/20 transition-all">
                                                                <ThumbsDown size={14} /> Reject
                                                            </motion.button>
                                                        </div>
                                                    </td>
                                                )}
                                                {activeTab === 'history' && (
                                                    <td className="py-4 px-4 text-right">
                                                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${order.status === 'Approved' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}`}>
                                                            {order.status === 'Approved' ? <CheckCircle size={12}/> : <XCircle size={12}/>}
                                                            {order.status}
                                                        </span>
                                                        <div className="text-[10px] text-slate-500 mt-1">by {order.approvedBy || order.rejectedBy}</div>
                                                    </td>
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </motion.div>
                        )}
                    </AnimatePresence>
                )}
            </div>
        </section>
    );
};

export default PurchaseOrders;
