import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Download, CheckCircle, Clock, XCircle, Receipt, Printer, Loader2, CreditCard } from 'lucide-react';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

const BillDisplay = ({ isOpen, onClose, bill, paymentStatus }) => {
    const [isDownloading, setIsDownloading] = useState(false);

    if (!isOpen || !bill) return null;

    const formatDate = (date) => {
        return new Date(date).toLocaleString('en-IN', {
            dateStyle: 'medium',
            timeStyle: 'short'
        });
    };

    const getStatusIcon = () => {
        switch (paymentStatus || bill.paymentStatus) {
            case 'Completed':
                return <CheckCircle className="text-emerald-400" size={24} />;
            case 'Pending':
                return <Clock className="text-amber-400" size={24} />;
            case 'Failed':
                return <XCircle className="text-red-400" size={24} />;
            default:
                return <Receipt className="text-slate-400" size={24} />;
        }
    };

    const getStatusColor = () => {
        switch (paymentStatus || bill.paymentStatus) {
            case 'Completed':
                return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
            case 'Pending':
                return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
            case 'Failed':
                return 'bg-red-500/10 text-red-400 border-red-500/20';
            default:
                return 'bg-slate-800 text-slate-400 border-white/10';
        }
    };

    const handleDownloadPDF = async () => {
        const container = document.getElementById('printable-bill-content');
        if (!container) return;

        setIsDownloading(true);

        try {
            // Unconstrain limits for screenshot
            const scrollableContent = container.querySelector('.overflow-y-auto');
            const originalMaxHeight = container.parentElement.style.maxHeight;

            container.parentElement.style.maxHeight = 'none';
            container.style.overflow = 'visible';
            if (scrollableContent) {
                scrollableContent.style.maxHeight = 'none';
                scrollableContent.style.overflow = 'visible';
            }

            // Hide the close button during capture
            const closeBtn = document.getElementById('bill-close-btn');
            if (closeBtn) closeBtn.style.display = 'none';

            await new Promise(resolve => setTimeout(resolve, 100));

            const canvas = await html2canvas(container, {
                scale: 2,
                useCORS: true,
                backgroundColor: '#0f172a'
            });

            const imgData = canvas.toDataURL('image/png');

            const pdf = new jsPDF({
                orientation: 'portrait',
                unit: 'mm',
                format: 'a4'
            });

            // Calculate height keeping aspect ratio to fit width
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

            pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
            pdf.save(`Bill_${bill.billNumber || 'Receipt'}.pdf`);

            // Restore
            container.parentElement.style.maxHeight = originalMaxHeight;
            container.style.overflow = '';
            if (scrollableContent) {
                scrollableContent.style.maxHeight = '';
                scrollableContent.style.overflow = '';
            }
            if (closeBtn) closeBtn.style.display = '';

        } catch (err) {
            console.error("Error generating PDF", err);
        } finally {
            setIsDownloading(false);
        }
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
                        <div className="bg-slate-900 border border-white/10 rounded-3xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-hidden flex flex-col relative z-10">
                            <div id="printable-bill-content" className="flex flex-col flex-1 w-full bg-slate-900 overflow-hidden relative">
                                {/* Header */}
                                <div className="bg-gradient-to-r from-indigo-700 to-purple-800 p-6 text-white relative">
                                    <div className="absolute inset-0 bg-white/5"></div>
                                    <button
                                        id="bill-close-btn"
                                        onClick={onClose}
                                        className="absolute top-4 right-4 p-2 hover:bg-white/20 rounded-full transition-colors relative z-10"
                                    >
                                        <X size={20} />
                                    </button>
                                    <div className="flex items-center gap-3 mb-2 relative z-10">
                                        <div className="w-10 h-10 bg-white/10 rounded-full flex items-center justify-center backdrop-blur-sm border border-white/20">
                                            <Receipt size={20} />
                                        </div>
                                        <div>
                                            <h2 className="text-xl font-bold font-serif text-amber-300 leading-tight">Epicurean</h2>
                                            <p className="text-xs text-indigo-200 uppercase tracking-widest opacity-80">Fine Dining</p>
                                        </div>
                                    </div>
                                    <p className="text-indigo-200 text-sm relative z-10 pl-13">Bill #{bill.billNumber}</p>
                                </div>

                                {/* Content - Scrollable */}
                                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                                    {/* Payment Status */}
                                    <div className={`flex items-center justify-between p-4 rounded-xl border ${getStatusColor()}`}>
                                        <div className="flex items-center gap-3">
                                            {getStatusIcon()}
                                            <div>
                                                <p className="font-bold">Payment Status</p>
                                                <p className="text-sm opacity-80">{paymentStatus || bill.paymentStatus}</p>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Payment Method */}
                                    <div className="bg-slate-800/50 border border-white/5 rounded-xl p-4 flex justify-between items-center">
                                        <div>
                                            <p className="text-xs text-slate-400 mb-1">Payment Method</p>
                                            <p className="font-bold text-white">{bill.paymentMethod || 'Pending'}</p>
                                        </div>
                                        {bill.paymentMethod === 'Online' && <CreditCard className="text-indigo-400" size={24} />}
                                    </div>

                                    {/* Items List */}
                                    <div>
                                        <h3 className="font-bold text-white mb-3 flex items-center gap-2">
                                            <span className="w-1 h-4 bg-amber-500 rounded-full"></span>
                                            Order Items
                                        </h3>
                                        <div className="space-y-3">
                                            {bill.items.map((item, index) => (
                                                <div key={index} className="flex justify-between items-start py-3 border-b border-white/5 last:border-0">
                                                    <div className="flex-1">
                                                        <p className="font-medium text-slate-200">{item.name}</p>
                                                        <p className="text-sm text-slate-500">₹{item.price} × {item.quantity}</p>
                                                    </div>
                                                    <p className="font-bold text-white">₹{item.total}</p>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Billing Summary */}
                                    <div className="bg-slate-800/50 border border-white/5 rounded-xl p-5 space-y-3">
                                        <div className="flex justify-between text-sm">
                                            <span className="text-slate-400">Subtotal</span>
                                            <span className="font-medium text-slate-200">₹{bill.subTotal}</span>
                                        </div>
                                        {bill.taxes?.gst && (
                                            <div className="flex justify-between text-sm">
                                                <span className="text-slate-400">GST ({bill.taxes.gst.rate}%)</span>
                                                <span className="font-medium text-slate-200">₹{bill.taxes.gst.amount.toFixed(2)}</span>
                                            </div>
                                        )}
                                        {bill.serviceCharge > 0 && (
                                            <div className="flex justify-between text-sm">
                                                <span className="text-slate-400">Service Charge</span>
                                                <span className="font-medium text-slate-200">₹{bill.serviceCharge}</span>
                                            </div>
                                        )}
                                        <div className="border-t border-white/10 pt-3 mt-2">
                                            <div className="flex justify-between items-center">
                                                <span className="font-bold text-white">Grand Total</span>
                                                <span className="text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-400 to-orange-400">₹{bill.grandTotal}</span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Timestamps */}
                                    <div className="text-xs text-slate-500 space-y-1 text-center">
                                        <p>Billed at: {formatDate(bill.billedAt)}</p>
                                        {bill.paidAt && <p>Paid at: {formatDate(bill.paidAt)}</p>}
                                    </div>
                                </div>
                            </div>

                            {/* Footer */}
                            <div className="p-6 bg-slate-900 border-t border-white/10 shrink-0">
                                <button
                                    onClick={handleDownloadPDF}
                                    disabled={isDownloading}
                                    className="w-full py-4 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-xl font-bold flex items-center justify-center gap-2 transition-all shadow-lg shadow-indigo-900/20 active:scale-95 disabled:opacity-70 disabled:cursor-not-allowed"
                                >
                                    {isDownloading ? (
                                        <><Loader2 size={20} className="animate-spin" /> Generating PDF...</>
                                    ) : (
                                        <><Download size={20} /> Download PDF Bill</>
                                    )}
                                </button>
                                <p className="text-center text-xs text-slate-500 mt-4">
                                    Thank you for dining with us! 🍽️
                                </p>
                            </div>
                        </div>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
};

export default BillDisplay;
