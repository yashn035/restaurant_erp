import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { getReservations, createReservation, updateReservationStatus, getOrders, checkoutReservation } from '../services/api';
import { useToast } from '../context/ToastContext';
import { motion, AnimatePresence } from 'framer-motion';
import { PlusCircle, Loader2, User, Phone, Users, Clock, Check, X, Calendar, MoreHorizontal, ChefHat, CalendarCheck, Download, Search } from 'lucide-react';
import { jsPDF } from 'jspdf';

const ReservationsPage = () => {
    const { showToast } = useToast();
    const [reservations, setReservations] = useState([]);
    const [orders, setOrders] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    
    // Table Assignment State
    const [isAssignTableOpen, setIsAssignTableOpen] = useState(false);
    const [reservationToSeat, setReservationToSeat] = useState(null);
    
    // View Mode State
    const [viewMode, setViewMode] = useState('list'); // 'list' | 'floor'
    const [selectedTableDetails, setSelectedTableDetails] = useState(null);
    
    // Real-time clock for buffer alerts
    const [currentTime, setCurrentTime] = useState(new Date());
    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 60000);
        return () => clearInterval(timer);
    }, []);

    // Filter states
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

    const [filterType, setFilterType] = useState('daily');
    const [selectedDate, setSelectedDate] = useState(getLocalDateString());
    const [selectedMonth, setSelectedMonth] = useState(getLocalMonthString());
    const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());
    const [searchQuery, setSearchQuery] = useState('');

    const fetchData = useCallback(async () => {
        try {
            setIsLoading(true);
            const [res, ordRes] = await Promise.all([
                getReservations(),
                getOrders()
            ]);
            setReservations(res?.data || []);
            setOrders(ordRes?.data || []);
        } catch (error) {
            console.error(error);
        } finally {
            setIsLoading(false);
        }
    }, []);

    // Silent refresh — no loading spinner, used for polling
    const refreshData = useCallback(async () => {
        try {
            const [res, ordRes] = await Promise.all([
                getReservations(),
                getOrders()
            ]);
            setReservations(res?.data || []);
            setOrders(ordRes?.data || []);
        } catch (error) {
            console.error(error);
        }
    }, []);

    useEffect(() => {
        fetchData();
        // Auto-refresh every 15 seconds in background — no loading flash
        const interval = setInterval(refreshData, 15000);
        return () => clearInterval(interval);
    }, [fetchData, refreshData]);

    const handleSave = async (data) => {
        try {
            await createReservation(data);
            fetchData();
            setIsModalOpen(false);
            showToast('Reservation created successfully', 'success');
        } catch (error) {
            showToast('Failed to save reservation', 'error');
        }
    };

    const handleStatusUpdate = async (id, status, tableNumber = null) => {
        try {
            await updateReservationStatus(id, status, tableNumber);
            fetchData();
            showToast(`Reservation ${status.toLowerCase()}`, 'success');
        } catch (error) {
            showToast('Failed to update status', 'error');
        }
    };

    const handleAssignTableClick = (reservation) => {
        setReservationToSeat(reservation);
        setIsAssignTableOpen(true);
    };

    const handleSeatGuests = async (tableNumber) => {
        if (!reservationToSeat) return;
        await handleStatusUpdate(reservationToSeat._id, 'Seated', tableNumber);
        setIsAssignTableOpen(false);
        setReservationToSeat(null);
    };

    const handleGuestCheckout = async (id) => {
        try {
            await checkoutReservation(id);
            fetchData();
            showToast('Guest checked out. Table is now free!', 'success');
        } catch (error) {
            showToast('Failed to check out guest', 'error');
        }
    };

    const getFilteredReservations = () => {
        let filtered = reservations;

        switch (filterType) {
            case 'daily':
                if (selectedDate) {
                    const selected = new Date(selectedDate + 'T00:00:00');
                    const nextDay = new Date(selected);
                    nextDay.setDate(selected.getDate() + 1);
                    filtered = filtered.filter(res => {
                        const d = new Date(res.reservationTime);
                        return d >= selected && d < nextDay;
                    });
                }
                break;
            case 'monthly':
                if (selectedMonth) {
                    const [year, month] = selectedMonth.split('-').map(Number);
                    filtered = filtered.filter(res => {
                        const d = new Date(res.reservationTime);
                        return d.getMonth() === (month - 1) && d.getFullYear() === year;
                    });
                }
                break;
            case 'yearly':
                if (selectedYear) {
                    const year = parseInt(selectedYear);
                    filtered = filtered.filter(res => new Date(res.reservationTime).getFullYear() === year);
                }
                break;
            case 'all':
            default:
                break;
        }

        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            filtered = filtered.filter(res => 
                (res.customerName && res.customerName.toLowerCase().includes(q)) || 
                (res.phone && res.phone.includes(q))
            );
        }

        return filtered;
    };
    
    const filteredReservations = getFilteredReservations();

    const groupedReservations = useMemo(() => {
        return filteredReservations.reduce((acc, res) => {
            const date = new Date(res.reservationTime).toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
            if (!acc[date]) acc[date] = [];
            acc[date].push(res);
            acc[date].sort((a, b) => new Date(a.reservationTime) - new Date(b.reservationTime));
            return acc;
        }, {});
    }, [filteredReservations]);

    const generateReport = () => {
        const doc = new jsPDF();
        const pageWidth = doc.internal.pageSize.width;
        
        const total = filteredReservations.length;
        const confirmed = filteredReservations.filter(r => r.status === 'Confirmed').length;
        const seated = filteredReservations.filter(r => r.status === 'Seated').length;
        const cancelled = filteredReservations.filter(r => r.status === 'Cancelled').length;
        const pending = filteredReservations.filter(r => r.status === 'Pending').length;

        // Header
        doc.setFillColor(99, 102, 241); // Indigo
        doc.rect(0, 0, pageWidth, 40, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(22);
        doc.setFont(undefined, 'bold');
        doc.text("Reservation Report", 14, 20);
        doc.setFontSize(10);
        doc.setFont(undefined, 'normal');
        doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 30);

        // Metrics
        doc.setTextColor(50);
        doc.setFontSize(12);
        doc.setFont(undefined, 'bold');
        doc.text(`Total Reservations: ${total}`, 14, 55);
        doc.text(`Confirmed: ${confirmed}  |  Seated: ${seated}  |  Pending: ${pending}  |  Cancelled: ${cancelled}`, 14, 65);

        // Table Header
        let y = 80;
        doc.setFillColor(243, 244, 246);
        doc.rect(14, 70, pageWidth - 28, 10, 'F');
        doc.setFontSize(10);
        doc.setFont(undefined, 'bold');
        doc.setTextColor(50);
        doc.text("Date & Time", 20, 76);
        doc.text("Guest", 80, 76);
        doc.text("Party", 130, 76);
        doc.text("Status", 160, 76);

        // Rows
        doc.setFont(undefined, 'normal');
        filteredReservations.forEach((res, i) => {
            if (y > 280) {
                doc.addPage();
                y = 20;
                doc.setFillColor(243, 244, 246);
                doc.rect(14, y-10, pageWidth - 28, 10, 'F');
                doc.setFont(undefined, 'bold');
                doc.text("Date & Time", 20, y-4);
                doc.text("Guest", 80, y-4);
                doc.text("Party", 130, y-4);
                doc.text("Status", 160, y-4);
                doc.setFont(undefined, 'normal');
            }
            if (i % 2 === 1) {
                doc.setFillColor(249, 250, 251);
                doc.rect(14, y - 6, pageWidth - 28, 8, 'F');
            }
            const dt = new Date(res.reservationTime).toLocaleString([], { dateStyle:'short', timeStyle:'short' });
            doc.text(dt, 20, y);
            doc.text(res.customerName, 80, y);
            doc.text(res.partySize.toString(), 130, y);
            doc.text(res.status, 160, y);
            y += 10;
        });

        doc.save(`reservations_report_${new Date().getTime()}.pdf`);
    };

    const containerVariants = {
        hidden: { opacity: 0 },
        visible: { opacity: 1, transition: { staggerChildren: 0.1 } }
    };

    return (
        <section className="p-8 max-w-[1600px] mx-auto min-h-screen bg-slate-950 text-slate-200">
            {/* Ambient Background */}
            <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
                <div className="absolute top-[-10%] right-[-10%] w-[40%] h-[40%] bg-indigo-500/5 rounded-full blur-3xl animate-blob"></div>
                <div className="absolute bottom-[-10%] left-[-10%] w-[40%] h-[40%] bg-amber-500/5 rounded-full blur-3xl animate-blob animation-delay-2000"></div>
            </div>

            <div className="relative z-10 flex justify-between items-end mb-8 border-b border-white/5 pb-6">
                <div>
                    <h2 className="text-4xl font-bold text-white tracking-tight flex items-center gap-3">
                        <CalendarCheck className="text-indigo-500" size={36} />
                        Reservations
                    </h2>
                    <p className="text-slate-400 mt-2 text-lg">Manage bookings and guest flow</p>
                </div>
                <button
                    onClick={() => setIsModalOpen(true)}
                    className="bg-indigo-600 text-white px-6 py-3 rounded-2xl font-bold shadow-lg shadow-indigo-500/20 hover:shadow-xl hover:bg-indigo-500 hover:-translate-y-0.5 transition-all flex items-center gap-2 border border-white/10"
                >
                    <PlusCircle size={20} /> New Request
                </button>
            </div>

            {/* Filter Toolbar */}
            <div className="relative z-10 flex flex-col xl:flex-row justify-between items-start xl:items-center mb-8 gap-4 bg-slate-900/50 p-4 rounded-2xl border border-white/5 shadow-lg backdrop-blur-md">
                <div className="flex flex-wrap items-center gap-3">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4" />
                        <input
                            type="text"
                            placeholder="Search name or phone..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="pl-9 pr-4 py-2 bg-slate-800/80 border border-white/10 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-white placeholder-slate-500 w-48 transition-all focus:w-60"
                        />
                    </div>
                    
                    <div className="h-6 w-px bg-white/10 mx-1 hidden md:block"></div>
                    
                    <select
                        value={filterType}
                        onChange={(e) => setFilterType(e.target.value)}
                        className="px-4 py-2 bg-slate-800 border border-white/10 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-300"
                    >
                        <option value="daily">Daily</option>
                        <option value="monthly">Monthly</option>
                        <option value="yearly">Yearly</option>
                        <option value="all">All Time</option>
                    </select>

                    {filterType === 'daily' && (
                        <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="px-4 py-2 bg-slate-800 border border-white/10 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-300" />
                    )}
                    {filterType === 'monthly' && (
                        <input type="month" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} className="px-4 py-2 bg-slate-800 border border-white/10 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-300" />
                    )}
                    {filterType === 'yearly' && (
                        <select value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)} className="px-4 py-2 bg-slate-800 border border-white/10 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-300">
                            {[...Array(5)].map((_, i) => {
                                const year = new Date().getFullYear() - i;
                                return <option key={year} value={year}>{year}</option>;
                            })}
                        </select>
                    )}
                </div>
                
                <button onClick={generateReport} className="flex items-center gap-2 px-6 py-2.5 bg-slate-800/80 text-indigo-400 border border-indigo-500/30 hover:bg-indigo-500 hover:text-white hover:border-indigo-500/50 rounded-xl font-bold transition-all text-sm shadow-md">
                    <Download size={16} /> Print Full Report
                </button>

                <div className="flex bg-slate-800/80 rounded-xl p-1 border border-white/10 shadow-inner">
                    <button onClick={() => setViewMode('list')} className={`flex items-center gap-2 px-5 py-2 rounded-lg font-bold text-sm transition-all ${viewMode === 'list' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-white'}`}>
                        List
                    </button>
                    <button onClick={() => setViewMode('floor')} className={`flex items-center gap-2 px-5 py-2 rounded-lg font-bold text-sm transition-all ${viewMode === 'floor' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-white'}`}>
                        Floor Plan
                    </button>
                </div>
            </div>

            {isLoading ? <div className="flex justify-center h-64 items-center"><Loader2 className="h-10 w-10 animate-spin text-indigo-500" /></div> : (
                viewMode === 'list' ? (
                    <motion.div
                        variants={containerVariants}
                        initial="hidden"
                        animate="visible"
                        className="relative z-10 space-y-12"
                    >
                        {Object.keys(groupedReservations).length === 0 ? (
                            <div className="text-center py-24 bg-slate-900/40 backdrop-blur-md rounded-3xl border border-white/5">
                                <Calendar size={48} className="mx-auto text-slate-600 mb-4 opacity-50" />
                                <h3 className="text-xl font-bold text-white mb-2">No Reservations Found</h3>
                                <p className="text-slate-400">Try adjusting your filters or date range.</p>
                            </div>
                        ) : (
                            Object.entries(groupedReservations).map(([date, reservationsForDate]) => (
                                <div key={date}>
                                    <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-3">
                                        <div className="h-full w-1.5 bg-indigo-500 rounded-full py-3"></div>
                                        {date}
                                    </h3>
                                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6">
                                        <AnimatePresence>
                                            {reservationsForDate.map(res => (
                                                <ReservationTicket key={res._id} reservation={res} onStatusUpdate={handleStatusUpdate} onAssignTableClick={handleAssignTableClick} onGuestCheckout={handleGuestCheckout} currentTime={currentTime} />
                                            ))}
                                        </AnimatePresence>
                                    </div>
                                </div>
                            ))
                        )}
                    </motion.div>
                ) : (
                    <motion.div variants={containerVariants} initial="hidden" animate="visible" className="relative z-10">
                        <FloorPlanView 
                            orders={orders} 
                            reservations={reservations} 
                            onTableClick={(table, status, activeOrder, seatedReservation) => setSelectedTableDetails({ table, status, activeOrder, seatedReservation })} 
                            onRefresh={refreshData}
                        />
                    </motion.div>
                )
            )}

            <StaffReservationModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onSave={handleSave} />
            <AssignTableModal isOpen={isAssignTableOpen} onClose={() => setIsAssignTableOpen(false)} onAssign={handleSeatGuests} orders={orders} reservations={reservations} reservationDetails={reservationToSeat} />
            
            <AnimatePresence>
                {selectedTableDetails && (
                    <TableDetailsModal 
                        isOpen={!!selectedTableDetails} 
                        onClose={() => setSelectedTableDetails(null)} 
                        data={selectedTableDetails} 
                    />
                )}
            </AnimatePresence>
        </section>
    );
};

const ReservationTicket = ({ reservation, onStatusUpdate, onAssignTableClick, onGuestCheckout, currentTime }) => {
    const statusConfig = {
        Pending: { color: 'bg-amber-500/10 text-amber-400 border-amber-500/20', label: 'Pending', accent: 'bg-amber-500' },
        Confirmed: { color: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20', label: 'Confirmed', accent: 'bg-indigo-500' },
        Seated: { color: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20', label: 'Seated', accent: 'bg-emerald-500' },
        'Checked Out': { color: 'bg-slate-700/30 text-slate-400 border-slate-600/20', label: 'Checked Out', accent: 'bg-slate-500' },
        Cancelled: { color: 'bg-red-500/10 text-red-400 border-red-500/20', label: 'Cancelled', accent: 'bg-red-500' },
        'No-Show': { color: 'bg-slate-800 text-slate-400 border-slate-700', label: 'No Show', accent: 'bg-slate-600' }
    };

    const config = statusConfig[reservation.status] || statusConfig.Pending;
    const timeStr = new Date(reservation.reservationTime).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    const dateStr = new Date(reservation.reservationTime).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

    // Buffer Logic: strictly within [-15, +15] mins
    const resTimeMs = new Date(reservation.reservationTime).getTime();
    const currTimeMs = currentTime ? currentTime.getTime() : Date.now();
    const diffMins = (resTimeMs - currTimeMs) / (1000 * 60);

    const isBufferActive = (reservation.status === 'Pending' || reservation.status === 'Confirmed') && diffMins >= -15 && diffMins <= 15;

    return (
        <motion.div
            layout
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9, rotate: -2 }}
            whileHover={{ y: -4, transition: { duration: 0.2 } }}
            className={`group relative bg-slate-900/40 backdrop-blur-md rounded-3xl overflow-hidden shadow-lg border transition-all duration-300 ${isBufferActive ? 'border-amber-500 shadow-[0_0_20px_rgba(245,158,11,0.2)]' : 'border-white/5 hover:border-white/10'}`}
        >
            {/* Ticket Header Accent */}
            <div className={`absolute top-0 left-0 w-1.5 h-full ${isBufferActive ? 'bg-amber-500 animate-pulse' : config.accent}`}></div>
            
            {/* Visual Buffer Badge */}
            <AnimatePresence>
                {isBufferActive && (
                    <motion.div 
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="absolute top-4 right-4 flex items-center gap-1.5 bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 px-3 py-1 rounded-full text-[9px] font-black tracking-widest uppercase shadow-[0_0_15px_rgba(245,158,11,0.4)] z-20"
                    >
                        <span className="w-1.5 h-1.5 bg-slate-900 rounded-full animate-ping"></span> 
                        Buffer Active
                    </motion.div>
                )}
            </AnimatePresence>

            <div className="p-6 pl-8">
                <div className="flex justify-between items-start mb-4">
                    <div>
                        <span className={`inline-block px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider mb-2 border ${config.color}`}>
                            {config.label}
                        </span>
                        <h4 className="font-bold text-xl text-white leading-tight">{reservation.customerName}</h4>
                    </div>
                    <button className="text-slate-600 hover:text-indigo-400 transition-colors">
                        <MoreHorizontal size={20} />
                    </button>
                </div>

                <div className="space-y-3 mb-6">
                    <div className="flex items-center text-slate-300 font-medium bg-slate-800/30 p-2 rounded-xl border border-white/5">
                        <div className="w-8 h-8 rounded-full bg-indigo-500/10 text-indigo-400 flex items-center justify-center mr-3 border border-indigo-500/20 shadow-inner">
                            <Clock size={16} />
                        </div>
                        <div className="flex flex-col">
                            <span className="text-white font-bold">{timeStr}</span>
                            <span className="text-xs text-slate-400">{dateStr}</span>
                        </div>
                    </div>
                    <div className="flex items-center text-slate-300 font-medium">
                        <div className="w-8 h-8 rounded-full bg-purple-500/10 text-purple-400 flex items-center justify-center mr-3 border border-purple-500/20">
                            <Users size={16} />
                        </div>
                        {reservation.partySize} Guests
                    </div>
                    <div className="flex items-center text-slate-300 font-medium">
                        <div className="w-8 h-8 rounded-full bg-blue-500/10 text-blue-400 flex items-center justify-center mr-3 border border-blue-500/20">
                            <Phone size={16} />
                        </div>
                        {reservation.phone}
                    </div>
                    {reservation.tableNumber && (
                        <div className="flex items-center text-emerald-400 font-medium bg-emerald-500/10 p-2 rounded-xl border border-emerald-500/20 shadow-inner">
                            <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mr-3 border border-emerald-500/30">
                                <span className="font-extrabold text-sm">T</span>
                            </div>
                            <div className="flex flex-col">
                                <span className="text-emerald-400 font-bold">Table {reservation.tableNumber}</span>
                                <span className="text-[10px] text-emerald-400/80 uppercase tracking-widest">Assigned</span>
                            </div>
                        </div>
                    )}
                </div>

                {reservation.notes && (
                    <div className="bg-amber-500/5 border border-amber-500/10 rounded-xl p-3 mb-6 text-sm text-amber-200/80 italic relative">
                        <span className="font-bold not-italic text-amber-500 text-xs uppercase block mb-1">Note</span>
                        "{reservation.notes}"
                    </div>
                )}

                {/* Actions */}
                <div className="grid grid-cols-2 gap-2 mt-auto pt-4 border-t border-white/5">
                    {reservation.status === 'Pending' && (
                        <>
                            <button
                                onClick={() => onStatusUpdate(reservation._id, 'Confirmed')}
                                className="col-span-2 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm hover:bg-indigo-500 hover:shadow-lg shadow-indigo-500/20 transition-all"
                            >
                                <Check size={16} strokeWidth={3} /> Approve
                            </button>
                            <button
                                onClick={() => onStatusUpdate(reservation._id, 'Cancelled')}
                                className="col-span-2 flex items-center justify-center gap-2 py-2 rounded-xl text-red-400 font-bold text-sm hover:bg-red-500/10 transition-all border border-transparent hover:border-red-500/20"
                            >
                                Decline
                            </button>
                        </>
                    )}
                    {reservation.status === 'Confirmed' && (
                        <>
                            <button
                                onClick={() => onAssignTableClick(reservation)}
                                className="col-span-2 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-500 hover:shadow-lg shadow-emerald-500/20 transition-all"
                            >
                                <ChefHat size={18} /> Seat Guests
                            </button>
                            <button
                                onClick={() => onStatusUpdate(reservation._id, 'Cancelled')}
                                className="col-span-2 text-xs font-bold text-slate-500 hover:text-red-400 transition-colors py-1"
                            >
                                Cancel Booking
                            </button>
                        </>
                    )}
                    {reservation.status === 'Seated' && (
                        <div className="col-span-2 flex flex-col gap-2">
                            <div className="text-center py-2 text-emerald-400 font-bold text-sm flex items-center justify-center gap-2 bg-emerald-500/10 rounded-xl border border-emerald-500/20">
                                <Check size={16} /> Guest Seated
                            </div>
                            <button
                                onClick={() => onGuestCheckout(reservation._id)}
                                className="col-span-2 flex items-center justify-center gap-2 py-2 rounded-xl bg-rose-600/80 text-white font-bold text-sm hover:bg-rose-500 transition-all border border-rose-500/30"
                            >
                                <X size={14} strokeWidth={3} /> Guest Checkout
                            </button>
                        </div>
                    )}
                    {reservation.status === 'Cancelled' && (
                        <div className="col-span-2 text-center py-2 text-slate-500 font-bold text-sm bg-slate-800/50 rounded-xl border border-white/5">
                            Cancelled
                        </div>
                    )}
                </div>
            </div>
        </motion.div>
    );
};

const StaffReservationModal = ({ isOpen, onClose, onSave }) => {
    const [formData, setFormData] = useState({
        customerName: '',
        phone: '',
        partySize: 2,
        reservationTime: new Date().toISOString().slice(0, 16),
        notes: ''
    });

    if (!isOpen) return null;

    const handleChange = e => setFormData({ ...formData, [e.target.name]: e.target.value });
    const handleSubmit = e => {
        e.preventDefault();
        onSave(formData);
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm"
                onClick={onClose}
            />
            <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                className="relative bg-slate-900 rounded-2xl shadow-2xl p-8 max-w-md w-full border border-white/10"
            >
                <div className="flex justify-between items-center mb-6">
                    <h3 className="text-2xl font-bold text-white">New Reservation</h3>
                    <button onClick={onClose} className="p-1 text-slate-400 hover:text-white transition-colors">
                        <X size={24} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-sm font-bold text-slate-300 mb-1">Guest Name</label>
                        <input name="customerName" value={formData.customerName} onChange={handleChange} className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-white/10 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-white placeholder-slate-500" required placeholder="Full Name" />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-bold text-slate-300 mb-1">Phone</label>
                            <input name="phone" value={formData.phone} onChange={handleChange} className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-white/10 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-white placeholder-slate-500" required placeholder="Number" />
                        </div>
                        <div>
                            <label className="block text-sm font-bold text-slate-300 mb-1">Guests</label>
                            <input type="number" name="partySize" value={formData.partySize} onChange={handleChange} className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-white/10 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-white" min="1" required />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-bold text-slate-300 mb-1">Date & Time</label>
                        <input type="datetime-local" name="reservationTime" value={formData.reservationTime} onChange={handleChange} className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-white/10 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-white" required />
                    </div>

                    <div>
                        <label className="block text-sm font-bold text-slate-300 mb-1">Notes</label>
                        <textarea name="notes" value={formData.notes} onChange={handleChange} className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-white/10 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-white placeholder-slate-500" rows="3" placeholder="Allergies, Seating preference..."></textarea>
                    </div>

                    <div className="flex justify-end gap-3 pt-4 border-t border-white/5">
                        <button type="button" onClick={onClose} className="px-5 py-2.5 rounded-xl text-slate-400 font-bold hover:bg-slate-800 hover:text-white transition-colors">Cancel</button>
                        <button type="submit" className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 text-white font-bold shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/40 hover:-translate-y-0.5 transition-all">Save Booking</button>
                    </div>
                </form>
            </motion.div>
        </div>
    );
};

const AssignTableModal = ({ isOpen, onClose, onAssign, orders, reservations, reservationDetails }) => {
    const [selectedTable, setSelectedTable] = useState('');
    const TABLES = Array.from({ length: 20 }, (_, i) => `T${i + 1}`);

    // Normalize "5", "T-5", "T5", "t5" all to "T5"
    const normalizeTable = (t) => {
        if (!t) return '';
        const s = t.toString().replace(/[-\s]/g, '').toUpperCase();
        return s.match(/^\d+$/) ? 'T' + s : s;
    };

    if (!isOpen) return null;

    const getTableStatus = (table) => {
        const norm = normalizeTable(table);
        const activeOrder = (orders || []).find(o => normalizeTable(o?.tableNumber) === norm && ['Pending', 'Preparing', 'Ready'].includes(o?.status));
        if (activeOrder) return 'Order Active';

        const seatedReservation = (reservations || []).find(r => normalizeTable(r?.tableNumber) === norm && r?.status === 'Seated');
        if (seatedReservation) return 'Seated';

        return 'Available';
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        onAssign(selectedTable);
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={onClose} />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} className="relative bg-slate-900 rounded-2xl shadow-2xl p-8 max-w-sm w-full border border-white/10">
                <div className="flex justify-between items-center mb-6">
                    <h3 className="text-2xl font-bold text-white pl-2 border-l-4 border-emerald-500">Seat Guests</h3>
                    <button onClick={onClose} className="p-1 text-slate-400 hover:text-white"><X size={24} /></button>
                </div>
                {reservationDetails && (
                    <div className="bg-slate-800/50 p-4 rounded-xl mb-6 border border-white/5">
                        <p className="text-sm text-slate-400 mb-1">Guest</p>
                        <p className="text-lg font-bold text-white mb-3">{reservationDetails.customerName}</p>
                        <p className="text-sm text-slate-400 mb-1">Party Size</p>
                        <p className="text-lg font-bold text-white"><Users size={16} className="inline mr-2 text-emerald-500" />{reservationDetails.partySize} people</p>
                    </div>
                )}
                <form onSubmit={handleSubmit} className="space-y-6">
                    <div>
                        <label className="block text-sm font-bold text-slate-300 mb-3">Select Available Table</label>
                        <div className="grid grid-cols-4 sm:grid-cols-5 gap-3 max-h-56 overflow-y-auto pr-2 custom-scrollbar p-2 bg-slate-800/30 rounded-xl border border-white/5">
                            {TABLES.map(table => {
                                const status = getTableStatus(table);
                                const isAvailable = status === 'Available';
                                const isSelected = selectedTable === table;
                                
                                return (
                                    <button
                                        type="button"
                                        key={table}
                                        disabled={!isAvailable}
                                        onClick={() => setSelectedTable(isSelected ? '' : table)}
                                        className={`
                                            relative flex flex-col items-center justify-center p-2 rounded-xl transition-all aspect-square border-2
                                            ${!isAvailable ? 'bg-slate-800/50 border-slate-700/50 text-slate-500 cursor-not-allowed' : 
                                              isSelected ? 'bg-emerald-500 border-emerald-400 text-white shadow-[0_0_15px_rgba(16,185,129,0.3)] scale-105 z-10' : 
                                              'bg-slate-800 border-white/10 text-slate-300 hover:border-emerald-500/50 hover:bg-slate-700'}
                                        `}
                                    >
                                        <span className="text-sm font-black drop-shadow-sm">{table}</span>
                                        <span className={`text-[8px] font-bold uppercase tracking-widest mt-1 ${isSelected ? 'text-emerald-100' : 'text-slate-500'}`}>
                                            {isAvailable ? (isSelected ? 'Selected' : 'Empty') : status}
                                        </span>
                                        {isSelected && (
                                            <div className="absolute -top-1.5 -right-1.5 bg-white text-emerald-600 rounded-full shadow-sm">
                                                <Check size={12} strokeWidth={4} />
                                            </div>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                    <button type="submit" disabled={!selectedTable} className="w-full py-3 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg shadow-emerald-500/20 flex justify-center items-center gap-2">
                        <Check size={18} /> Confirm Seating
                    </button>
                </form>
            </motion.div>
        </div>
    );
};

const FloorPlanView = ({ orders, reservations, onTableClick, onRefresh }) => {
    const TABLES = Array.from({ length: 20 }, (_, i) => `T${i + 1}`);
    const [isRefreshing, setIsRefreshing] = useState(false);

    // Normalize "5", "T-5", "T5", "t5" all to "T5"
    const normalizeTable = (t) => {
        if (!t) return '';
        const s = t.toString().replace(/[-\s]/g, '').toUpperCase();
        return s.match(/^\d+$/) ? 'T' + s : s;
    };

    const handleRefresh = async () => {
        setIsRefreshing(true);
        if (onRefresh) await onRefresh();
        setTimeout(() => setIsRefreshing(false), 600);
    };

    return (
        <div className="bg-slate-900/40 backdrop-blur-md rounded-3xl p-8 border border-white/5 shadow-2xl">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-10 gap-4">
                <h3 className="text-2xl font-bold text-white tracking-tight">Restaurant Floor Plan</h3>
                <div className="flex items-center gap-4">
                    <button
                        onClick={handleRefresh}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 border border-white/10 text-slate-300 hover:text-white hover:bg-slate-700 transition-all text-sm font-bold ${isRefreshing ? 'opacity-70' : ''}`}
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={isRefreshing ? 'animate-spin' : ''}><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
                        {isRefreshing ? 'Refreshing...' : 'Refresh'}
                    </button>
                    <div className="flex flex-wrap gap-6 text-sm font-bold bg-slate-800/50 px-5 py-3 rounded-xl border border-white/5">
                        <div className="flex items-center gap-2 text-slate-300"><span className="w-3 h-3 rounded-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.8)] animate-pulse"></span> Available</div>
                        <div className="flex items-center gap-2 text-slate-300"><span className="w-3 h-3 rounded-full bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.8)]"></span> Seated</div>
                        <div className="flex items-center gap-2 text-slate-300"><span className="w-3 h-3 rounded-full bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.8)]"></span> Order Active</div>
                    </div>
                </div>
            </div>
            
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-6">
                {TABLES.map(table => {
                const norm = normalizeTable(table);
                    const activeOrder = (orders || []).find(o => normalizeTable(o?.tableNumber) === norm && ['Pending', 'Preparing', 'Ready'].includes(o?.status));
                    const seatedReservation = (reservations || []).find(r => normalizeTable(r?.tableNumber) === norm && r?.status === 'Seated');
                    
                    let status = 'available';
                    let style = { background: '#064e3b', border: '3px solid #34d399', color: '#fff', boxShadow: '0 0 20px rgba(52,211,153,0.4)' };
                    let label = 'Empty';

                    if (activeOrder) {
                        status = 'order';
                        style = { background: '#78350f', border: '3px solid #fbbf24', color: '#fff', boxShadow: '0 0 20px rgba(251,191,36,0.5)' };
                        label = 'Active';
                    } else if (seatedReservation) {
                        status = 'seated';
                        style = { background: '#1e1b4b', border: '3px solid #818cf8', color: '#fff', boxShadow: '0 0 20px rgba(129,140,248,0.5)' };
                        label = seatedReservation?.customerName ? seatedReservation.customerName.split(' ')[0].substring(0, 8) : 'Guest';
                    }

                    return (
                        <motion.button
                            whileHover={{ y: -4, scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                            key={table}
                            onClick={() => onTableClick(table, status, activeOrder, seatedReservation)}
                            className="relative aspect-square rounded-2xl flex flex-col items-center justify-center gap-2 transition-all group cursor-pointer"
                            style={style}
                        >
                            <span className="text-3xl font-black drop-shadow-md">{table}</span>
                            <span className="text-[11px] font-extrabold uppercase tracking-widest text-center w-full px-1 truncate drop-shadow-md">{label}</span>
                            <div className="absolute inset-2 rounded-xl pointer-events-none" style={{ border: '1px solid rgba(255,255,255,0.25)' }}></div>
                        </motion.button>
                    );
                })}
            </div>
        </div>
    );
};

const TableDetailsModal = ({ isOpen, onClose, data }) => {
    if (!isOpen || !data) return null;
    const { table, status, activeOrder, seatedReservation } = data;

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={onClose} />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="relative bg-slate-900 rounded-3xl shadow-2xl p-8 max-w-sm w-full border border-white/10">
                <div className="flex justify-between items-center mb-8">
                    <h3 className="text-3xl font-black text-white">{table} Details</h3>
                    <button onClick={onClose} className="p-2 bg-slate-800 rounded-full text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"><X size={20} /></button>
                </div>

                {status === 'available' && (
                    <div className="text-center py-8 bg-slate-800/30 rounded-2xl border border-emerald-500/20">
                        <div className="w-20 h-20 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto mb-6 border border-emerald-500/30 shadow-inner">
                            <Check size={40} />
                        </div>
                        <h4 className="text-2xl font-bold text-white mb-2">Table is Empty</h4>
                        <p className="text-slate-400">Ready to accept walk-ins or reservations.</p>
                    </div>
                )}

                {status === 'seated' && seatedReservation && (
                    <div className="bg-slate-800/50 p-6 rounded-2xl border border-indigo-500/30 shadow-[0_0_30px_rgba(99,102,241,0.1)]">
                        <div className="flex items-center gap-4 mb-6 border-b border-white/5 pb-6">
                            <div className="w-14 h-14 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-2xl border border-indigo-500/30">
                                {seatedReservation?.customerName?.charAt(0) || 'G'}
                            </div>
                            <div>
                                <p className="text-xl font-bold text-white tracking-tight">{seatedReservation?.customerName || 'Guest'}</p>
                                <p className="text-sm font-bold text-indigo-400 mt-1"><Users size={14} className="inline mr-1" />Party of {seatedReservation?.partySize || 0}</p>
                            </div>
                        </div>
                        <div className="space-y-3">
                            <p className="text-sm text-slate-400 font-medium flex items-center justify-between">Phone <span className="text-white font-bold">{seatedReservation?.phone || 'N/A'}</span></p>
                            <p className="text-sm text-slate-400 font-medium flex items-center justify-between">Seated At <span className="text-white font-bold">{seatedReservation?.updatedAt || seatedReservation?.reservationTime ? new Date(seatedReservation.updatedAt || seatedReservation.reservationTime).toLocaleTimeString([], {timeStyle: 'short'}) : 'N/A'}</span></p>
                        </div>
                    </div>
                )}

                {status === 'order' && activeOrder && (
                     <div className="bg-slate-800/50 p-6 rounded-2xl border border-amber-500/30 shadow-[0_0_30px_rgba(245,158,11,0.1)]">
                        <div className="flex justify-between items-start mb-6 border-b border-white/5 pb-6">
                            <div>
                                <p className="text-[10px] font-black text-amber-500 uppercase tracking-widest mb-1">Active Order</p>
                                <p className="text-white font-black text-2xl tracking-tighter">#{activeOrder?._id?.slice(-6)?.toUpperCase() || 'UNKNOWN'}</p>
                            </div>
                            <span className="bg-amber-500/20 text-amber-500 border border-amber-500/30 text-xs font-black px-3 py-1.5 rounded-lg uppercase tracking-wider">{activeOrder?.status || 'Active'}</span>
                        </div>
                        <div className="space-y-3 mb-6 max-h-40 overflow-y-auto custom-scrollbar pr-2">
                            {(activeOrder?.items || []).map((item, idx) => (
                                <div key={idx} className="flex justify-between text-sm font-medium">
                                    <span className="text-slate-300"><span className="text-amber-500 font-bold mr-2">{item.quantity}x</span> {item.name || 'Item'}</span>
                                    <span className="text-slate-400 font-bold">₹{((item.price || 0) * (item.quantity || 1)).toFixed(2)}</span>
                                </div>
                            ))}
                        </div>
                        <div className="flex justify-between items-center pt-4 border-t border-white/10">
                            <span className="text-slate-400 font-bold uppercase tracking-wider text-xs">Total Bill</span>
                            <span className="text-white font-black text-2xl tracking-tighter">₹{(activeOrder?.total || activeOrder?.totalAmount || 0).toFixed(2)}</span>
                        </div>
                    </div>
                )}
            </motion.div>
        </div>
    );
};

export default ReservationsPage;