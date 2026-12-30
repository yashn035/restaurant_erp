import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CreditCard, Wallet, X, ArrowRight } from 'lucide-react';

const PaymentMethodModal = ({ isOpen, onClose, onSelectMethod, orderTotal }) => {
    if (!isOpen) return null;

    const handleMethodSelect = (method) => {
        onSelectMethod(method);
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 transition-opacity"
                    />

                    {/* Modal */}
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.9, y: 20 }}
                        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                        className="fixed inset-0 z-50 flex items-center justify-center p-4"
                    >
                        <div className="bg-slate-900 border border-white/10 rounded-3xl shadow-2xl max-w-md w-full overflow-hidden relative z-10">
                            {/* Header */}
                            <div className="bg-gradient-to-r from-amber-600 to-orange-700 p-6 text-white relative overflow-hidden">
                                <div className="absolute inset-0 bg-black/10"></div>
                                <button
                                    onClick={onClose}
                                    className="absolute top-4 right-4 p-2 hover:bg-white/20 rounded-full transition-colors relative z-10"
                                >
                                    <X size={20} />
                                </button>
                                <h2 className="text-2xl font-bold mb-1 relative z-10 font-serif">Payment Method</h2>
                                <p className="text-amber-100/90 text-sm relative z-10">Select how you'd like to pay</p>
                            </div>

                            {/* Content */}
                            <div className="p-6 space-y-4">
                                {/* Order Total Display */}
                                <div className="bg-slate-800/50 border border-white/5 rounded-xl p-4 mb-6">
                                    <p className="text-sm text-slate-400 mb-1">Total Amount</p>
                                    <p className="text-3xl font-bold text-white">₹{orderTotal}</p>
                                </div>

                                {/* Pay Here Option */}
                                <motion.button
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                    onClick={() => handleMethodSelect('Pay Here')}
                                    className="w-full bg-slate-800 hover:bg-slate-700 border border-white/10 hover:border-amber-500/50 text-white rounded-xl p-6 flex items-center justify-between shadow-lg transition-all group relative overflow-hidden"
                                >
                                    <div className="absolute inset-0 bg-gradient-to-r from-amber-600/10 to-orange-600/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                    <div className="flex items-center gap-4 relative z-10">
                                        <div className="w-12 h-12 bg-slate-900 rounded-full flex items-center justify-center border border-white/10 group-hover:border-amber-500/50 transition-colors">
                                            <CreditCard size={24} className="text-slate-400 group-hover:text-amber-400 transition-colors" />
                                        </div>
                                        <div className="text-left">
                                            <h3 className="font-bold text-lg group-hover:text-amber-400 transition-colors">Pay Online</h3>
                                            <p className="text-sm text-slate-400">Cards, UPI, Netbanking</p>
                                        </div>
                                    </div>
                                    <ArrowRight className="text-slate-500 group-hover:text-amber-400 group-hover:translate-x-1 transition-all relative z-10" size={24} />
                                </motion.button>

                                {/* Pay at Counter Option */}
                                <motion.button
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                    onClick={() => handleMethodSelect('Pay at Counter')}
                                    className="w-full bg-slate-800 hover:bg-slate-700 border border-white/10 hover:border-indigo-500/50 text-white rounded-xl p-6 flex items-center justify-between shadow-lg transition-all group relative overflow-hidden"
                                >
                                    <div className="absolute inset-0 bg-gradient-to-r from-indigo-600/10 to-blue-600/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                    <div className="flex items-center gap-4 relative z-10">
                                        <div className="w-12 h-12 bg-slate-900 rounded-full flex items-center justify-center border border-white/10 group-hover:border-indigo-500/50 transition-colors">
                                            <Wallet size={24} className="text-slate-400 group-hover:text-indigo-400 transition-colors" />
                                        </div>
                                        <div className="text-left">
                                            <h3 className="font-bold text-lg group-hover:text-indigo-400 transition-colors">Pay at Counter</h3>
                                            <p className="text-sm text-slate-400">Cash or Card at counter</p>
                                        </div>
                                    </div>
                                    <ArrowRight className="text-slate-500 group-hover:text-indigo-400 group-hover:translate-x-1 transition-all relative z-10" size={24} />
                                </motion.button>
                            </div>

                            {/* Footer */}
                            <div className="bg-slate-900/50 border-t border-white/5 px-6 py-4 text-center">
                                <p className="text-xs text-slate-500 flex items-center justify-center gap-1">
                                    <span>🔒</span> Your payment is secure and encrypted
                                </p>
                            </div>
                        </div>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
};

export default PaymentMethodModal;
