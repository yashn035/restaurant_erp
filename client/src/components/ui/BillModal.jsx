import React, { useState, useEffect } from 'react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { getBillByOrderId, sendBillToWhatsApp } from '../../services/api'; // <-- Import the new function
import Modal from './Modal';
import { useToast } from '../../context/ToastContext';
import Button from './Button';
import { Download, Loader2, Send } from 'lucide-react';

const BillModal = ({ isOpen, order, onClose }) => {
    const { showToast } = useToast();
    const [bill, setBill] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isDownloading, setIsDownloading] = useState(false);
    const [error, setError] = useState(null);
    const [phoneNumber, setPhoneNumber] = useState('');
    const [isSending, setIsSending] = useState(false);
    const [sendSuccess, setSendSuccess] = useState(false);

    useEffect(() => {
        if (isOpen && order) {
            setIsLoading(true);
            setBill(null);
            setError(null);
            setPhoneNumber('');
            setSendSuccess(false);
            setIsSending(false);

            getBillByOrderId(order._id)
                .then(response => setBill(response.data))
                .catch(err => setError('Could not load bill. It may not be generated yet.'))
                .finally(() => setIsLoading(false));
        }
    }, [isOpen, order]);

    const handleDownloadPdf = () => {
        const billContent = document.getElementById('bill-content');
        if (!billContent) return;
        setIsDownloading(true);
        html2canvas(billContent, { scale: 2, useCORS: true }).then(canvas => {
            const imgData = canvas.toDataURL('image/png');
            const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: [canvas.width * 0.75, canvas.height * 0.75] });
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = pdf.internal.pageSize.getHeight();
            pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
            pdf.save(`RestauRhythm-Bill-${bill.billNumber}.pdf`);
            setIsDownloading(false);
        }).catch(err => {
            console.error("Error generating PDF:", err);
            showToast("Sorry, we couldn't generate the PDF. Please try again.", 'error');
            setIsDownloading(false);
        });
    };

    // --- UPDATED FUNCTION TO HANDLE SENDING TO WHATSAPP ---
    const handleSendWhatsApp = async () => {
        if (!phoneNumber || !/^\d{10}$/.test(phoneNumber)) {
            showToast('Please enter a valid 10-digit phone number', 'warning');
            return;
        }

        setIsSending(true);
        setSendSuccess(false);

        try {
            // Format number for international use, required by Twilio
            const fullPhoneNumber = `+91${phoneNumber}`;
            // Make the actual API call to our backend
            await sendBillToWhatsApp(bill._id, fullPhoneNumber);

            setIsSending(false);
            setSendSuccess(true);
            // Hide the success message after a few seconds
            setTimeout(() => setSendSuccess(false), 3000);
        } catch (error) {
            console.error("Failed to send WhatsApp message:", error);
            showToast(error.response?.data?.message || 'Could not send the bill', 'error');
            setIsSending(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Tax Invoice / Bill">
            <div id="bill-content" className="printable-area bg-white text-slate-900 p-4">
                {isLoading && (<div className="flex-center flex-col h-48"><Loader2 className="animate-spin h-8 w-8 text-indigo-500" /><p className="mt-4 text-slate-600">Generating Bill...</p></div>)}
                {error && <p className="text-center text-red-500">{error}</p>}
                {bill && (
                    <div className="text-sm">
                        <div className="text-center mb-6"><h3 className="font-bold text-xl">RestauRhythm</h3><p className="text-slate-600">Mumbai, Maharashtra</p></div>
                        <div className="flex justify-between border-b border-slate-200 pb-2 mb-2"><span>Bill No: <strong>{bill.billNumber}</strong></span><span>Date: {new Date(bill.billedAt).toLocaleDateString()}</span></div>
                        <div className="flex justify-between border-b border-slate-200 pb-2 mb-4"><span>Table No: <strong>{order.tableNumber}</strong></span><span>Time: {new Date(bill.billedAt).toLocaleTimeString()}</span></div>
                        <table className="w-full mb-4">
                            <thead><tr className="border-b border-slate-200"><th className="text-left font-semibold py-2">Item</th><th className="text-center font-semibold py-2">Qty</th><th className="text-right font-semibold py-2">Total</th></tr></thead>
                            <tbody>{bill.items.map((item, index) => (<tr key={index}><td className="py-1">{item.name}</td><td className="text-center py-1">{item.quantity}</td><td className="text-right py-1">₹{item.total.toFixed(2)}</td></tr>))}</tbody>
                        </table>
                        <div className="space-y-1 border-t border-slate-200 pt-4">
                            <div className="flex justify-between"><span className="text-slate-600">Subtotal</span><span>₹{bill.subTotal.toFixed(2)}</span></div>
                            <div className="flex justify-between"><span className="text-slate-600">GST ({bill.taxes.gst.rate}%)</span><span>₹{bill.taxes.gst.amount.toFixed(2)}</span></div>
                            <div className="flex justify-between font-bold text-lg border-t border-slate-200 pt-2 mt-2"><span>Grand Total</span><span>₹{bill.grandTotal.toFixed(2)}</span></div>
                        </div>
                        <p className="text-center text-xs text-slate-500 mt-8">Thank you for dining with us!</p>
                    </div>
                )}
            </div>

            <div className="mt-6 border-t border-slate-700/50 pt-4">
                <label className="text-sm font-semibold text-slate-100 mb-2 block">Send Bill to WhatsApp</label>
                <div className="flex gap-2">
                    <div className="relative flex-grow">
                        <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400 text-sm">+91</span>
                        <input
                            type="tel"
                            placeholder="10-digit number"
                            value={phoneNumber}
                            onChange={(e) => setPhoneNumber(e.target.value)}
                            className="w-full pl-10 pr-4 py-2 bg-slate-900 text-slate-100 border border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            disabled={!bill || isSending}
                        />
                    </div>
                    <Button onClick={handleSendWhatsApp} icon={isSending ? Loader2 : Send} disabled={!bill || isSending}>
                        {isSending ? 'Sending...' : 'Send'}
                    </Button>
                </div>
                {sendSuccess && <p className="text-sm text-green-400 mt-2">Bill sent successfully!</p>}
            </div>

            <div className="mt-4 flex justify-end">
                <Button onClick={handleDownloadPdf} variant="secondary" icon={isDownloading ? Loader2 : Download} disabled={!bill || isDownloading}>
                    {isDownloading ? 'Downloading...' : 'Download PDF'}
                </Button>
            </div>
        </Modal>
    );
};

export default BillModal;