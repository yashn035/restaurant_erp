import React, { useState, useEffect } from 'react';
import { Clock, CheckCircle, Utensils, Receipt } from 'lucide-react'; // Added Receipt icon

const OrderCard = ({ order, onStatusUpdate, onViewBill, onPaymentUpdate }) => { // Added onPaymentUpdate prop
    const [elapsedTime, setElapsedTime] = useState('');
    const [isLate, setIsLate] = useState(false);

    useEffect(() => {
        const updateTimer = () => {
            const now = new Date();
            const created = new Date(order.createdAt);
            const diffInMs = now - created;
            const diffInMinutes = Math.floor(diffInMs / 60000);
            const diffInHours = Math.floor(diffInMinutes / 60);
            const diffInDays = Math.floor(diffInHours / 24);

            if (diffInDays > 0) {
                setElapsedTime(`${diffInDays} day${diffInDays > 1 ? 's' : ''} ago`);
            } else if (diffInHours > 0) {
                setElapsedTime(`${diffInHours} hr${diffInHours > 1 ? 's' : ''} ago`);
            } else {
                setElapsedTime(`${diffInMinutes} min ago`);
            }

            if (diffInMinutes > 20 && order.status !== 'Completed') {
                setIsLate(true);
            }
        };

        updateTimer();
        const interval = setInterval(updateTimer, 60000);
        return () => clearInterval(interval);
    }, [order.createdAt, order.status]);

    const getBorderColor = () => {
        if (order.status === 'Completed') return 'border-l-4 border-green-500';
        if (isLate) return 'border-l-4 border-red-500 bg-red-50';
        if (order.status === 'Preparing') return 'border-l-4 border-blue-500';
        return 'border-l-4 border-yellow-500';
    };

    return (
        <div className={`bg-slate-900 rounded-xl shadow-lg p-4 mb-4 transition-all hover:shadow-xl hover:scale-[1.01] border ${getBorderColor()} border-t-0 border-r-0 border-b-0 border-l-[6px]`}>
            <div className="flex justify-between items-start mb-3">
                <div className="flex items-center">
                    <span className="bg-slate-800 text-slate-200 text-sm font-bold px-2 py-1 rounded border border-white/10">
                        T-{order.tableNumber}
                    </span>
                    {order.orderType === 'Customer' && (
                        <span className="ml-2 text-xs bg-indigo-500/20 text-indigo-300 px-2 py-1 rounded-full border border-indigo-500/30">
                            App Order
                        </span>
                    )}
                </div>
                <div className={`flex items-center text-sm font-medium ${isLate ? 'text-red-400 animate-pulse' : 'text-slate-500'}`}>
                    <Clock size={16} className="mr-1" />
                    {elapsedTime}
                </div>
            </div>

            <div className="space-y-2 mb-4">
                {order.items.map((item, index) => (
                    <div key={index} className="flex justify-between text-base text-slate-300">
                        <span>
                            <span className="font-bold mr-2 text-white">{item.quantity}x</span>
                            {item.name}
                        </span>
                    </div>
                ))}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-white/10">
                <span className="font-bold text-amber-500 text-lg">₹{order.total.toFixed(2)}</span>

                <div className="flex gap-2">
                    {order.status === 'Pending' && (
                        <button
                            onClick={() => onStatusUpdate(order._id, 'Preparing')}
                            className="flex items-center text-sm bg-blue-500/10 text-blue-400 px-3 py-1.5 rounded-lg hover:bg-blue-500/20 border border-blue-500/20 font-medium transition-colors"
                        >
                            Start Cooking <Utensils size={16} className="ml-1" />
                        </button>
                    )}
                    {order.status === 'Preparing' && (
                        <button
                            onClick={() => onStatusUpdate(order._id, 'Completed')}
                            className="flex items-center text-sm bg-green-500/10 text-green-400 px-3 py-1.5 rounded-lg hover:bg-green-500/20 border border-green-500/20 font-medium transition-colors"
                        >
                            Done <CheckCircle size={16} className="ml-1" />
                        </button>
                    )}
                    {/* NEW VIEW BILL BUTTON */}
                    {order.status === 'Completed' && (
                        <button
                            onClick={() => onViewBill(order)}
                            className="flex items-center text-sm bg-slate-800 text-slate-300 px-3 py-1.5 rounded-lg hover:bg-slate-700 border border-white/5 font-medium transition-colors"
                        >
                            View Bill <Receipt size={16} className="ml-1" />
                        </button>
                    )}
                </div>
            </div>

            {/* Payment Status Bar */}
            <div className={`mt-3 pt-2 border-t border-dashed border-white/10 flex justify-between items-center text-xs font-medium`}>
                <div className={`flex items-center ${order.paymentStatus === 'Completed' ? 'text-green-500' : 'text-red-400'}`}>
                    {order.paymentStatus === 'Completed' ? 'Paid' : 'Unpaid'}
                </div>

                {onPaymentUpdate && ( // Check if handler exists
                    <button
                        onClick={() => onPaymentUpdate(order._id, order.paymentStatus === 'Completed' ? 'Pending' : 'Completed')}
                        className={`px-2 py-0.5 rounded border transition-colors ${order.paymentStatus === 'Completed'
                            ? 'text-red-400 border-red-500/30 hover:bg-red-500/10'
                            : 'text-green-500 border-green-500/30 hover:bg-green-500/10'
                            }`}
                    >
                        Mark as {order.paymentStatus === 'Completed' ? 'Unpaid' : 'Paid'}
                    </button>
                )}
            </div>
        </div>
    );
};

export default OrderCard;