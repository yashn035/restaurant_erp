import React, { useState, useEffect, useCallback } from 'react';
import { getOrders, createOrder, updateOrderStatus, updateOrderPaymentStatus, getMenuItems } from '../services/api';
import { useToast } from '../context/ToastContext';
import OrderCard from '../components/ui/OrderCard';
import Button from '../components/ui/Button';
import NewOrderModal from '../components/ui/NewOrderModal';
import BillModal from '../components/ui/BillModal';
import { PlusCircle, RefreshCw, ChefHat, CheckCircle2, Clipboard, Download, ShoppingCart } from 'lucide-react';
import { jsPDF } from 'jspdf';

const OrderManagement = () => {
    const { showToast } = useToast();
    const [orders, setOrders] = useState([]);
    const [menuItems, setMenuItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isNewOrderModalOpen, setIsNewOrderModalOpen] = useState(false);
    const [isBillModalOpen, setIsBillModalOpen] = useState(false);
    const [selectedOrder, setSelectedOrder] = useState(null);

    // Helper to get local YYYY-MM-DD
    const getLocalDateString = (date = new Date()) => {
        const offset = date.getTimezoneOffset();
        const localDate = new Date(date.getTime() - (offset * 60 * 1000));
        return localDate.toISOString().split('T')[0];
    };

    const getLocalMonthString = (date = new Date()) => {
        const offset = date.getTimezoneOffset();
        const localDate = new Date(date.getTime() - (offset * 60 * 1000));
        return localDate.toISOString().slice(0, 7);
    };

    // Filtering State
    const [filterType, setFilterType] = useState('daily'); // daily, monthly, yearly
    const [selectedDate, setSelectedDate] = useState(getLocalDateString()); // YYYY-MM-DD
    const [selectedMonth, setSelectedMonth] = useState(getLocalMonthString()); // YYYY-MM
    const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString()); // YYYY
    const [paymentFilter, setPaymentFilter] = useState('all'); // all, paid, unpaid
    const [searchQuery, setSearchQuery] = useState(''); // Search query state

    const fetchData = useCallback(async () => {
        try {
            // Remove loading spinner for background refreshes to avoid UI flicker
            const response = await getOrders();
            setOrders(response.data);

            try {
                const menuRes = await getMenuItems();
                setMenuItems(menuRes.data);
            } catch (err) {
                console.error("Failed to fetch menu items", err);
            }
        } catch (error) {
            console.error("Failed to fetch orders", error);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
        const interval = setInterval(fetchData, 30000);
        return () => clearInterval(interval);
    }, [fetchData]);

    const handleCreateOrder = async (orderData) => {
        try {
            await createOrder(orderData);
            fetchData();
            setIsNewOrderModalOpen(false);
        } catch (err) {
            showToast('Failed to create order', 'error');
        }
    };

    const handleStatusUpdate = async (id, status) => {
        // Optimistic update
        setOrders(prev => prev.map(o => o._id === id ? { ...o, status } : o));
        try {
            await updateOrderStatus(id, status);
            fetchData();
        } catch (err) {
            showToast('Failed to update status', 'error');
            fetchData(); // Revert on failure
        }
    };

    const handlePaymentStatusUpdate = async (id, paymentStatus) => {
        // Optimistic update
        setOrders(prev => prev.map(o => o._id === id ? { ...o, paymentStatus } : o));
        try {
            await updateOrderPaymentStatus(id, { paymentStatus });
            fetchData();
            showToast('Payment status updated', 'success');
        } catch (err) {
            showToast('Failed to update payment status', 'error');
            fetchData();
        }
    };

    const handleViewBill = (order) => {
        setSelectedOrder(order);
        setIsBillModalOpen(true);
    };

    // --- FILTERING LOGIC ---
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [selectedOrderForPayment, setSelectedOrderForPayment] = useState(null);

    // Filter Logic
    const getFilteredOrders = () => {
        let filtered = orders;

        // 1. Payment Filter
        if (paymentFilter === 'paid') {
            filtered = filtered.filter(o => o.paymentStatus === 'Completed');
        } else if (paymentFilter === 'unpaid') {
            filtered = filtered.filter(o => o.paymentStatus !== 'Completed');
        }

        // 2. Date Filter
        switch (filterType) {
            case 'daily':
                if (selectedDate) {
                    // Parse the selected date and create start/end of that day
                    const selected = new Date(selectedDate + 'T00:00:00');
                    const nextDay = new Date(selected);
                    nextDay.setDate(selected.getDate() + 1);

                    filtered = filtered.filter(order => {
                        const orderDate = new Date(order.createdAt);
                        return orderDate >= selected && orderDate < nextDay;
                    });
                }
                break;
            case 'monthly':
                if (selectedMonth) {
                    // selectedMonth is in format "YYYY-MM"
                    const [year, month] = selectedMonth.split('-').map(Number);
                    filtered = filtered.filter(order => {
                        const orderDate = new Date(order.createdAt);
                        return orderDate.getMonth() === (month - 1) && orderDate.getFullYear() === year;
                    });
                }
                break;
            case 'yearly':
                if (selectedYear) {
                    const year = parseInt(selectedYear);
                    filtered = filtered.filter(order => {
                        const orderDate = new Date(order.createdAt);
                        return orderDate.getFullYear() === year;
                    });
                }
                break;
            default:
                break;
        }

        // 3. Search Filter
        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(order =>
                order.orderId?.toLowerCase().includes(query) ||
                order.tableNumber?.toLowerCase().includes(query) ||
                order.customerName?.toLowerCase().includes(query)
            );
        }

        return filtered;
    };

    const filteredOrders = getFilteredOrders();

    // Report Generation
    const generateDailyReport = () => {
        const doc = new jsPDF();
        const pageWidth = doc.internal.pageSize.width;
        const pageHeight = doc.internal.pageSize.height;

        // Metrics Calculation
        const totalOrders = filteredOrders.length;
        const paidOrders = filteredOrders.filter(o => o.paymentStatus === 'Completed');
        const unpaidOrders = filteredOrders.filter(o => o.paymentStatus !== 'Completed');

        const totalRevenue = paidOrders.reduce((sum, o) => sum + o.total, 0);
        const pendingAmount = unpaidOrders.reduce((sum, o) => sum + o.total, 0);

        // --- HEADER ---
        doc.setFillColor(79, 70, 229); // Indigo-600
        doc.rect(0, 0, pageWidth, 40, 'F');

        doc.setTextColor(255, 255, 255);
        doc.setFontSize(22);
        doc.setFont(undefined, 'bold');
        doc.text("Daily Sales Report", 14, 20);

        doc.setFontSize(10);
        doc.setFont(undefined, 'normal');
        doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 30);

        // --- SUMMARY CARDS ---
        const startY = 55;
        const cardWidth = 55;
        const cardHeight = 35;
        const gap = 10;

        // Card 1: Total Orders
        doc.setDrawColor(220);
        doc.setFillColor(245, 247, 255); // Light Blue
        doc.roundedRect(14, startY, cardWidth, cardHeight, 3, 3, 'FD');

        doc.setTextColor(100);
        doc.setFontSize(10);
        doc.text("Total Orders", 20, startY + 10);
        doc.setTextColor(30);
        doc.setFontSize(16);
        doc.setFont(undefined, 'bold');
        doc.text(totalOrders.toString(), 20, startY + 22);

        // Card 2: Revenue
        doc.setFillColor(240, 253, 244); // Light Green
        doc.roundedRect(14 + cardWidth + gap, startY, cardWidth, cardHeight, 3, 3, 'FD');

        doc.setTextColor(100);
        doc.setFontSize(10);
        doc.setFont(undefined, 'normal');
        doc.text("Total Revenue", 20 + cardWidth + gap, startY + 10);
        doc.setTextColor(22, 163, 74); // Green-600
        doc.setFontSize(16);
        doc.setFont(undefined, 'bold');
        doc.text(`Rs. ${totalRevenue.toFixed(0)}`, 20 + cardWidth + gap, startY + 22);

        // Card 3: Pending
        doc.setFillColor(254, 242, 242); // Light Red
        doc.roundedRect(14 + (cardWidth + gap) * 2, startY, cardWidth, cardHeight, 3, 3, 'FD');

        doc.setTextColor(100);
        doc.setFontSize(10);
        doc.setFont(undefined, 'normal');
        doc.text("Pending Amount", 20 + (cardWidth + gap) * 2, startY + 10);
        doc.setTextColor(220, 38, 38); // Red-600
        doc.setFontSize(16);
        doc.setFont(undefined, 'bold');
        doc.text(`Rs. ${pendingAmount.toFixed(0)}`, 20 + (cardWidth + gap) * 2, startY + 22);

        // --- TABLE SECTION ---
        let y = 110;

        // Table Header
        doc.setFillColor(243, 244, 246); // Gray-100
        doc.rect(14, 100, pageWidth - 28, 10, 'F');

        doc.setTextColor(55);
        doc.setFontSize(10);
        doc.setFont(undefined, 'bold');
        doc.text("Order ID", 20, 106);
        doc.text("Table", 60, 106);
        doc.text("Amount", 90, 106);
        doc.text("Payment", 130, 106);
        doc.text("Status", 170, 106);

        // Table Rows
        doc.setFont(undefined, 'normal');
        doc.setTextColor(30);

        filteredOrders.forEach((order, index) => {
            if (y > pageHeight - 20) {
                doc.addPage();
                y = 20; // Reset Y for new page

                // Re-draw header on new page
                doc.setFillColor(243, 244, 246);
                doc.rect(14, y - 10, pageWidth - 28, 10, 'F');
                doc.setFont(undefined, 'bold');
                doc.text("Order ID", 20, y - 4);
                doc.text("Table", 60, y - 4);
                doc.text("Amount", 90, y - 4);
                doc.text("Payment", 130, y - 4);
                doc.text("Status", 170, y - 4);
                doc.setFont(undefined, 'normal');
            }

            // Alternating Row Background
            if (index % 2 === 1) {
                doc.setFillColor(249, 250, 251);
                doc.rect(14, y - 6, pageWidth - 28, 8, 'F');
            }

            const amount = `Rs. ${order.total.toFixed(2)}`;
            const payStatus = order.paymentStatus === 'Completed' ? 'Paid' : 'Unpaid';

            doc.text(order._id.slice(-6).toUpperCase(), 20, y);
            doc.text(order.tableNumber || '-', 60, y);
            doc.text(amount, 90, y);

            // Color for Payment Status
            if (payStatus === 'Paid') doc.setTextColor(22, 163, 74);
            else doc.setTextColor(220, 38, 38);
            doc.text(payStatus, 130, y);

            doc.setTextColor(30); // Reset color
            doc.text(order.status, 170, y);

            y += 10;
        });

        // Footer
        const pageCount = doc.internal.getNumberOfPages();
        for (let i = 1; i <= pageCount; i++) {
            doc.setPage(i);
            doc.setFontSize(8);
            doc.setTextColor(150);
            doc.text(`Page ${i} of ${pageCount}`, pageWidth - 25, pageHeight - 10);
        }

        doc.save(`restaurant_sales_report_${new Date().toISOString().slice(0, 10)}.pdf`);
    };

    const getOrdersByStatus = (status) => filteredOrders.filter(o => o.status === status);

    // Dynamic Title based on selection
    const getFilterTitle = () => {
        if (filterType === 'today') {
            return "Today's Orders";
        } else if (filterType === 'date') {
            const date = new Date(selectedDate);
            return `Orders for ${date.toLocaleDateString()}`;
        } else if (filterType === 'month') {
            return `Orders for ${new Date().toLocaleString('default', { month: 'long', year: 'numeric' })}`;
        } else if (filterType === 'year') {
            return `Orders for ${new Date().getFullYear()}`;
        }
        return "All Orders";
    };

    return (
        <section className="h-[calc(100vh-6rem)] flex flex-col bg-slate-950 text-slate-200">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4 p-4 md:p-0">
                <div>
                    <h2 className="text-4xl font-bold text-white tracking-tight flex items-center gap-3 font-serif">
                        <ShoppingCart className="text-amber-500" size={36} />
                        Kitchen Display
                    </h2>
                    <p className="text-slate-400 mt-2 text-lg">{getFilterTitle()}</p>
                </div>

                <div className="flex flex-col md:flex-row gap-3">
                    {/* Filter Controls */}
                    <div className="flex flex-wrap items-center gap-3 bg-slate-900 p-2 rounded-xl shadow-lg border border-white/5">

                        {/* Search Bar */}
                        <input
                            type="text"
                            placeholder="Search Orders..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="px-3 py-2 border border-white/10 rounded-lg text-sm w-40 md:w-60 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-slate-800 text-white placeholder-slate-500"
                        />

                        <div className="h-6 w-px bg-white/10 mx-1 hidden md:block"></div>

                        {/* Payment Filter */}
                        <select
                            value={paymentFilter}
                            onChange={(e) => setPaymentFilter(e.target.value)}
                            className={`px-3 py-2 border rounded-lg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500
                                ${paymentFilter === 'unpaid' ? 'bg-red-500/10 text-red-400 border-red-500/20' :
                                    paymentFilter === 'paid' ? 'bg-green-500/10 text-green-400 border-green-500/20' :
                                        'bg-slate-800 text-slate-300 border-white/10'}
                            `}
                        >
                            <option value="all">All Payments</option>
                            <option value="paid">Paid Only</option>
                            <option value="unpaid">Unpaid Only</option>
                        </select>

                        <div className="h-6 w-px bg-white/10 mx-1 hidden md:block"></div>

                        <select
                            value={filterType}
                            onChange={(e) => setFilterType(e.target.value)}
                            className="px-3 py-2 bg-slate-800 border border-white/10 rounded-lg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-300"
                        >
                            <option value="daily">Daily</option>
                            <option value="monthly">Monthly</option>
                            <option value="yearly">Yearly</option>
                        </select>

                        {filterType === 'daily' && (
                            <input
                                type="date"
                                value={selectedDate}
                                onChange={(e) => setSelectedDate(e.target.value)}
                                className="px-3 py-2 bg-slate-800 border border-white/10 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-300"
                            />
                        )}

                        {filterType === 'monthly' && (
                            <input
                                type="month"
                                value={selectedMonth}
                                onChange={(e) => setSelectedMonth(e.target.value)}
                                className="px-3 py-2 bg-slate-800 border border-white/10 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-300"
                            />
                        )}

                        {filterType === 'yearly' && (
                            <select
                                value={selectedYear}
                                onChange={(e) => setSelectedYear(e.target.value)}
                                className="px-3 py-2 bg-slate-800 border border-white/10 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-300"
                            >
                                {[...Array(5)].map((_, i) => {
                                    const year = new Date().getFullYear() - i;
                                    return <option key={year} value={year}>{year}</option>;
                                })}
                            </select>
                        )}
                    </div>

                    {/* Action Buttons (Right Aligned) */}
                    <div className="flex items-center gap-2 bg-slate-900 p-2 rounded-xl shadow-lg border border-white/5">
                        <button onClick={() => { setLoading(true); fetchData(); }} className="p-2 text-slate-400 hover:bg-white/5 hover:text-white rounded-lg transition-colors" title="Refresh">
                            <RefreshCw size={20} />
                        </button>
                        <button onClick={generateDailyReport} className="p-2 text-amber-500 hover:bg-amber-500/10 border border-amber-500/20 rounded-lg transition-colors" title="Download Report">
                            <Download size={20} />
                        </button>
                        <Button onClick={() => setIsNewOrderModalOpen(true)} icon={PlusCircle}>
                            Manual Order
                        </Button>
                    </div>
                </div>
            </div>

            {loading && orders.length === 0 ? (
                <div className="flex items-center justify-center h-64 text-slate-500">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-500 mr-3"></div>
                    Loading Kitchen Board...
                </div>
            ) : (
                <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-6 overflow-hidden h-full pb-4 px-4 md:px-0">

                    <KanbanColumn title="Pending" count={getOrdersByStatus('Pending').length} color="bg-amber-500/10 text-amber-500 border-amber-500/20" icon={Clipboard}>
                        {getOrdersByStatus('Pending').length === 0 ? <EmptyState message="No pending orders" /> :
                            getOrdersByStatus('Pending').map(order => (
                                <OrderCard key={order._id} order={order} onStatusUpdate={handleStatusUpdate} onViewBill={handleViewBill} onPaymentUpdate={handlePaymentStatusUpdate} />
                            ))
                        }
                    </KanbanColumn>

                    <KanbanColumn title="Preparing" count={getOrdersByStatus('Preparing').length} color="bg-blue-500/10 text-blue-400 border-blue-500/20" icon={ChefHat}>
                        {getOrdersByStatus('Preparing').length === 0 ? <EmptyState message="Kitchen is clear" /> :
                            getOrdersByStatus('Preparing').map(order => (
                                <OrderCard key={order._id} order={order} onStatusUpdate={handleStatusUpdate} onViewBill={handleViewBill} onPaymentUpdate={handlePaymentStatusUpdate} />
                            ))
                        }
                    </KanbanColumn>

                    <KanbanColumn title="Ready / Served" count={getOrdersByStatus('Completed').length} color="bg-green-500/10 text-green-400 border-green-500/20" icon={CheckCircle2}>
                        {getOrdersByStatus('Completed').length === 0 ? <EmptyState message="No completed orders found" /> :
                            // Remove slice(0, 5) if searching history, or maybe apply pagination, but user asked for "orders from that day", so show all.
                            getOrdersByStatus('Completed').map(order => (
                                <OrderCard key={order._id} order={order} onStatusUpdate={handleStatusUpdate} onViewBill={handleViewBill} onPaymentUpdate={handlePaymentStatusUpdate} />
                            ))
                        }
                    </KanbanColumn>
                </div>
            )}

            {/* RENDER THE MODALS HERE */}
            <NewOrderModal
                isOpen={isNewOrderModalOpen}
                onClose={() => setIsNewOrderModalOpen(false)}
                onSuccess={handleCreateOrder}
                menuItems={menuItems}
            />

            <BillModal
                isOpen={isBillModalOpen}
                onClose={() => setIsBillModalOpen(false)}
                order={selectedOrder}
            />
        </section>
    );
};

// Sub-components for layout
const KanbanColumn = ({ title, count, color, children, icon: Icon }) => (
    <div className="flex flex-col h-full bg-slate-900/50 backdrop-blur-sm rounded-xl border border-white/5 shadow-xl overflow-hidden">
        <div className={`p-4 border-b border-white/5 bg-slate-900/80 flex justify-between items-center sticky top-0 z-10`}>
            <div className="flex items-center gap-2">
                <div className={`p-2 rounded-lg ${color} bg-opacity-10 border border-current bg-opacity-20`}><Icon size={18} /></div>
                <h3 className="font-bold text-slate-200">{title}</h3>
            </div>
            <span className="bg-slate-800 text-slate-300 border border-white/10 text-sm font-bold px-2.5 py-1 rounded-full">{count}</span>
        </div>
        <div className="p-4 overflow-y-auto flex-1 custom-scrollbar space-y-3">{children}</div>
    </div>
);

const EmptyState = ({ message }) => (
    <div className="h-40 flex flex-col items-center justify-center text-slate-500 border-2 border-dashed border-white/10 rounded-lg bg-slate-900/20">
        <div className="bg-slate-800 p-3 rounded-full mb-3 border border-white/5"><Clipboard size={24} className="text-slate-600" /></div>
        <p className="text-base font-medium">{message}</p>
    </div>
);

export default OrderManagement;