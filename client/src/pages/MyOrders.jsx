import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ShoppingBag, Clock, CheckCircle, XCircle, ChevronRight, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getMyOrders, getBillByOrderIdPayment } from '../services/api';
import { useToast } from '../context/ToastContext';
import BillDisplay from '../components/ui/BillDisplay';

const MyOrders = () => {
    const navigate = useNavigate();
    const { showToast } = useToast();
    const [orders, setOrders] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('active'); // 'active' | 'history'
    const [selectedBill, setSelectedBill] = useState(null);
    const [showBillModal, setShowBillModal] = useState(false);

    useEffect(() => {
        fetchOrders();
    }, []);

    const fetchOrders = async () => {
        try {
            const response = await getMyOrders();
            setOrders(response.data);
        } catch (error) {
            console.error("Failed to fetch orders", error);
            showToast('Failed to load your orders', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    const handleViewBill = async (orderId) => {
        try {
            console.log("Fetching bill for order:", orderId);
            const response = await getBillByOrderIdPayment(orderId);
            setSelectedBill(response.data);
            setShowBillModal(true);
        } catch (error) {
            console.error("Failed to fetch bill", error);
            showToast('Bill not generated yet or failed to load', 'error');
        }
    };

    // Filter orders
    const activeOrders = orders.filter(order => ['Pending', 'Preparing'].includes(order.status));
    const pastOrders = orders.filter(order => ['Completed', 'Cancelled'].includes(order.status));

    const getStatusColor = (status) => {
        switch (status) {
            case 'Pending': return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
            case 'Preparing': return 'bg-blue-500/10 text-blue-400 border-blue-500/20';
            case 'Completed': return 'bg-green-500/10 text-green-400 border-green-500/20';
            case 'Cancelled': return 'bg-red-500/10 text-red-400 border-red-500/20';
            default: return 'bg-slate-800 text-slate-400 border-slate-700';
        }
    };

    const ProgressBar = ({ status }) => {
        // Simple progress logic
        let progress = 0;
        if (status === 'Pending') progress = 10;
        if (status === 'Preparing') progress = 60;
        if (status === 'Completed') progress = 100;

        return (
            <div className="mt-3">
                <div className="flex justify-between text-xs text-slate-400 mb-1 font-medium">
                    <span>Received</span>
                    <span>Preparing</span>
                    <span>Ready</span>
                </div>
                <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                    <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${progress}%` }}
                        transition={{ duration: 1, ease: "easeOut" }}
                        className={`h-full rounded-full ${status === 'Cancelled' ? 'bg-red-500' : 'bg-amber-500'}`}
                    />
                </div>
            </div>
        );
    };

    return (
        <div className="min-h-screen bg-slate-950 text-slate-200 font-sans pb-24 md:pb-0">
            {/* Header */}
            <div className="fixed top-0 w-full z-40 bg-slate-950/80 backdrop-blur-md border-b border-white/10 shadow-lg shadow-black/20">
                <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between">
                    <button onClick={() => navigate('/guest/menu')} className="p-2 -ml-2 text-slate-400 hover:text-white transition-colors">
                        <ChevronLeft size={24} />
                    </button>
                    <h1 className="text-lg font-bold text-white font-serif tracking-wide">My Orders</h1>
                    <div className="w-8"></div> {/* Spacer for alignment */}
                </div>
            </div>

            {/* Content */}
            <div className="pt-20 px-4 max-w-3xl mx-auto">

                {/* Tabs */}
                <div className="flex p-1 bg-slate-900 rounded-xl shadow-inner border border-white/5 mb-6">
                    <button
                        onClick={() => setActiveTab('active')}
                        className={`flex-1 py-2 text-sm font-bold rounded-lg transition-all ${activeTab === 'active' ? 'bg-amber-500 text-slate-900 shadow-lg shadow-amber-500/20' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
                    >
                        Active Orders ({activeOrders.length})
                    </button>
                    <button
                        onClick={() => setActiveTab('history')}
                        className={`flex-1 py-2 text-sm font-bold rounded-lg transition-all ${activeTab === 'history' ? 'bg-amber-500 text-slate-900 shadow-lg shadow-amber-500/20' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
                    >
                        History ({pastOrders.length})
                    </button>
                </div>

                {isLoading ? (
                    <div className="flex flex-col items-center justify-center py-20">
                        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-600 mb-4"></div>
                        <p className="text-slate-400">Loading your orders...</p>
                    </div>
                ) : (
                    <AnimatePresence mode="wait">
                        {activeTab === 'active' ? (
                            <motion.div
                                key="active"
                                initial={{ opacity: 0, x: -20 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: 20 }}
                                className="space-y-4"
                            >
                                {activeOrders.length === 0 ? (
                                    <div className="text-center py-16 bg-slate-900/50 rounded-2xl border border-dashed border-white/10 backdrop-blur-sm">
                                        <div className="p-4 bg-slate-800 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-4 text-slate-500">
                                            <ShoppingBag size={32} />
                                        </div>
                                        <h3 className="text-lg font-bold text-white mb-1">No Active Orders</h3>
                                        <p className="text-slate-400 mb-6">Hungry? Check out our menu!</p>
                                        <button
                                            onClick={() => navigate('/guest/menu')}
                                            className="px-6 py-2 bg-amber-500 text-slate-900 rounded-xl font-bold hover:bg-amber-400 transition-colors shadow-lg shadow-amber-500/20"
                                        >
                                            Browse Menu
                                        </button>
                                    </div>
                                ) : (
                                    activeOrders.map(order => (
                                        <div key={order._id} className="bg-slate-900/60 backdrop-blur-md rounded-2xl p-5 shadow-lg border border-white/5 hover:border-amber-500/20 transition-all">
                                            <div className="flex justify-between items-start mb-3">
                                                <div>
                                                    <p className="text-xs text-amber-500 font-bold uppercase tracking-wide">Order #{order._id.slice(-6)}</p>
                                                    <p className="text-sm text-slate-400 mt-1">{new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                                                </div>
                                                <span className={`px-3 py-1 rounded-full text-xs font-bold border ${getStatusColor(order.status)}`}>
                                                    {order.status}
                                                </span>
                                            </div>

                                            <div className="space-y-2 mb-4 bg-black/20 p-3 rounded-xl border border-white/5">
                                                {order.items.map((item, idx) => (
                                                    <div key={idx} className="flex justify-between text-sm">
                                                        <span className="text-slate-300"><span className="font-bold text-white">{item.quantity}x</span> {item.name}</span>
                                                        <span className="text-slate-400">₹{item.price * item.quantity}</span>
                                                    </div>
                                                ))}
                                            </div>

                                            <div className="flex justify-between items-center py-3 border-t border-white/5 mt-2">
                                                <span className="text-sm font-medium text-slate-400">Total Amount</span>
                                                <span className="text-lg font-bold text-amber-500">₹{order.total}</span>
                                            </div>

                                            {/* Live Tracking Bar */}
                                            <ProgressBar status={order.status} />

                                            {order.status !== 'Cancelled' && (
                                                <button
                                                    onClick={() => handleViewBill(order._id)}
                                                    className="w-full mt-4 py-2 flex items-center justify-center gap-2 text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-xl text-sm font-bold transition-all"
                                                >
                                                    <FileText size={16} /> View Bill
                                                </button>
                                            )}
                                        </div>
                                    ))
                                )}
                            </motion.div>
                        ) : (
                            <motion.div
                                key="history"
                                initial={{ opacity: 0, x: 20 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -20 }}
                                className="space-y-4"
                            >
                                {pastOrders.length === 0 ? (
                                    <div className="text-center py-16">
                                        <p className="text-slate-500">No past orders found.</p>
                                    </div>
                                ) : (
                                    pastOrders.map(order => (
                                        <div key={order._id} className="bg-slate-900/40 rounded-2xl p-4 shadow-sm border border-white/5 opacity-75 hover:opacity-100 transition-all hover:bg-slate-900/60">
                                            <div className="flex justify-between items-center mb-3">
                                                <div>
                                                    <p className="font-bold text-slate-300">Order #{order._id.slice(-6)}</p>
                                                    <p className="text-xs text-slate-500">{new Date(order.createdAt).toLocaleDateString()}</p>
                                                </div>
                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStatusColor(order.status)}`}>
                                                    {order.status}
                                                </span>
                                            </div>

                                            <button
                                                onClick={() => handleViewBill(order._id)}
                                                className="w-full py-2 border border-white/10 text-slate-400 rounded-lg text-sm font-medium hover:bg-white/5 hover:text-white flex items-center justify-center gap-1 transition-colors"
                                            >
                                                View Bill <ChevronRight size={14} />
                                            </button>
                                        </div>
                                    ))
                                )}
                            </motion.div>
                        )}
                    </AnimatePresence>
                )}
            </div>

            {/* Bill Modal */}
            <BillDisplay
                isOpen={showBillModal}
                onClose={() => setShowBillModal(false)}
                bill={selectedBill}
            />
        </div>
    );
};

export default MyOrders;
