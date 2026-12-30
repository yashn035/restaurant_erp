import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronRight, Star, Utensils, Clock, MapPin, Coffee, X, Menu, Check, Loader2, Calendar, Users, Phone, User, Minus, Plus, Settings, Instagram, Facebook, Twitter, ChevronDown, UserCircle, Briefcase, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getMenuItems, createReservation, getStats, getOrders, getReservations } from '../services/api';
import { useToast } from '../context/ToastContext'; // Import Hook
import logo from '../assets/logo_dark.png';
import Experience from '../components/3d/Experience';

const GuestLanding = () => {
    const navigate = useNavigate();
    const { showToast } = useToast(); // Use Hook
    const [highlightItems, setHighlightItems] = useState([]);
    const [loadingHighlights, setLoadingHighlights] = useState(true);
    const [isScrolled, setIsScrolled] = useState(false);
    const [isLogoAnimating, setIsLogoAnimating] = useState(true);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

    // Logo Transition Effect
    useEffect(() => {
        // Lock scroll during animation
        if (isLogoAnimating) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }

        const timer = setTimeout(() => {
            setIsLogoAnimating(false);
        }, 2200); // Animation duration

        return () => {
            clearTimeout(timer);
            document.body.style.overflow = 'unset';
        };
    }, [isLogoAnimating]);

    // Set flag that user has visited landing page and handle QR Redirects
    useEffect(() => {
        sessionStorage.setItem('hasVisitedLanding', 'true');

        // --- NEW: Robust QR Recovery Logic ---
        const params = new URLSearchParams(window.location.search);
        const urlTable = params.get('table');
        const storageTable = localStorage.getItem('guestTable');

        // If we have a table ID (from URL or storage), prioritize the Menu page
        if (urlTable || storageTable) {
            const tableToUse = urlTable || storageTable;
            console.log(`🚀 QR/Persistence detected! Sending user to table ${tableToUse}`);
            
            // If it came from URL, ensure it's saved for recovery
            if (urlTable) localStorage.setItem('guestTable', urlTable);
            
            navigate(`/guest/menu?table=${tableToUse}`, { replace: true });
        }
    }, [navigate]);

    const [stats, setStats] = useState({
        totalCustomers: 0,
        reviewsCount: 1200,
        todayReservations: 0,
        activeOrders: 0
    });

    // Reservation State
    const [isReservationModalOpen, setIsReservationModalOpen] = useState(false);
    const [reservationStatus, setReservationStatus] = useState('idle'); // idle, submitting, success, error
    const [reservationForm, setReservationForm] = useState({
        customerName: '',
        phone: '',
        partySize: 2,
        reservationTime: '',
        notes: '',
        tableNumber: ''
    });

    // Auto-fill form if user is logged in
    useEffect(() => {
        const userStr = localStorage.getItem('guestUser');
        if (userStr) {
            const user = JSON.parse(userStr);
            setReservationForm(prev => ({
                ...prev,
                customerName: user.name || '',
                phone: user.phone || '',
                email: user.email || '' // Add email to state if needed for backend
            }));
        }
    }, [isReservationModalOpen]); // Update when modal opens

    const handleReservationChange = (e) => {
        setReservationForm({ ...reservationForm, [e.target.name]: e.target.value });
    };

    const handleReservationSubmit = async (e) => {
        e.preventDefault();
        setReservationStatus('submitting');
        try {
            await createReservation(reservationForm);
            setReservationStatus('success');
            // Reset after 2 seconds
            setTimeout(() => {
                setIsReservationModalOpen(false);
                setReservationStatus('idle');
                setReservationForm({
                    customerName: '',
                    phone: '',
                    email: '',
                    partySize: 2,
                    reservationTime: '',
                    notes: '',
                    tableNumber: ''
                });
            }, 2000);
        } catch (error) {
            console.error("Reservation failed", error);
            showToast(error.response?.data?.message || 'Reservation failed. Please try again.', 'error'); // Show Toast
            setReservationStatus('error');
        }
    };

    // Table Status Logic
    const [tableStatuses, setTableStatuses] = useState({});
    const tables = Array.from({ length: 20 }, (_, i) => `T${i + 1}`);
    // Normalize "5", "T-5", "T5", "t5" all to "T5"
    const normalizeTable = (t) => {
        if (!t) return '';
        const s = t.toString().replace(/[-\s]/g, '').toUpperCase();
        return s.match(/^\d+$/) ? 'T' + s : s;
    };

    useEffect(() => {
        if (isReservationModalOpen) {
            const fetchTableStatus = async () => {
                try {
                    const [ordersRes, resRes] = await Promise.all([getOrders(), getReservations()]);
                    const statuses = {};
                    tables.forEach(t => statuses[t] = 'Available');

                    resRes.data.forEach(res => {
                        if (res.status === 'Seated' && res.tableNumber) {
                            statuses[normalizeTable(res.tableNumber)] = 'Seated';
                        }
                    });
                    ordersRes.data.forEach(order => {
                        if (['Pending', 'Preparing', 'Ready'].includes(order.status) && order.tableNumber) {
                            statuses[normalizeTable(order.tableNumber)] = 'Order Active';
                        }
                    });
                    setTableStatuses(statuses);
                } catch (error) {
                    console.error("Failed to fetch table statuses", error);
                }
            };
            fetchTableStatus();
            // Poll every 15s while modal is open to catch newly placed orders
            const interval = setInterval(fetchTableStatus, 15000);
            return () => clearInterval(interval);
        }
    }, [isReservationModalOpen]);

    useEffect(() => {
        const fetchHighlights = async () => {
            try {
                const response = await getMenuItems();
                const allItems = response.data || [];
                // Pick 3 random items efficiently
                // If API returns no items, we might want to fallback or just show nothing.
                // Assuming backend has data as verified before.
                const shuffled = [...allItems].sort(() => 0.5 - Math.random());
                setHighlightItems(shuffled.slice(0, 3));
            } catch (error) {
                console.error("Failed to load menu highlights", error);
            } finally {
                setLoadingHighlights(false);
            }
        };

        fetchHighlights();
    }, []);

    // Fetch real-time statistics
    useEffect(() => {
        const fetchStats = async () => {
            try {
                const response = await getStats();
                setStats(response.data);
            } catch (error) {
                console.error('Failed to fetch stats', error);
            }
        };

        fetchStats();
        // Refresh stats every 30 seconds
        const interval = setInterval(fetchStats, 30000);
        return () => clearInterval(interval);
    }, []);

    // Scroll effect for navbar
    useEffect(() => {
        const handleScroll = () => {
            setIsScrolled(window.scrollY > 20);
        };
        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const onGetStarted = () => {
        // Navigate to the dynamic menu page, preserving table if it was previously set
        const savedTable = localStorage.getItem('guestTable');
        const targetUrl = savedTable ? `/guest/menu?table=${savedTable}` : '/guest/menu';
        navigate(targetUrl);
    };

    return (
        <div className="font-sans text-slate-200 bg-slate-950 min-h-screen relative overflow-x-hidden">
            {/* Cinematic Noise Overlay */}
            <div className="fixed inset-0 z-[100] pointer-events-none opacity-[0.03] mix-blend-overlay" 
                 style={{ backgroundImage: `url('https://grainy-gradients.vercel.app/noise.svg')` }}></div>

            {/* Logo Transition Overlay */}
            <AnimatePresence>
                {isLogoAnimating && (
                    <motion.div
                        initial={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.8, ease: "easeInOut" }}
                        className="fixed inset-0 z-[100] bg-slate-950 flex items-center justify-center"
                    >
                        <motion.div
                            initial={{ scale: 0.8, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 1.2, opacity: 0 }}
                            transition={{ duration: 1.2, ease: "easeOut" }}
                            className="flex flex-col items-center gap-6"
                        >
                            <img src={logo} alt="Epicurean" className="w-32 h-32 md:w-48 md:h-48 object-contain drop-shadow-[0_0_30px_rgba(245,158,11,0.2)]" />
                            <motion.h1
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.4, duration: 0.8 }}
                                className="text-4xl md:text-6xl font-serif font-bold text-white tracking-[0.2em]"
                            >
                                EPICUREAN
                            </motion.h1>
                            <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: "80px" }}
                                transition={{ delay: 0.8, duration: 0.8 }}
                                className="h-[1px] bg-amber-500"
                            />
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Navbar - Dark Luxury */}
            <nav className={`fixed w-full z-50 transition-all duration-300 ${isScrolled
                ? 'bg-slate-950/80 backdrop-blur-xl shadow-lg border-b border-white/10'
                : 'bg-transparent'
                }`}>
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex justify-between items-center h-20">
                        <div className="flex items-center gap-3">
                            <img src={logo} alt="Epicurean Logo" className="w-20 h-20 object-contain" />
                            <span className="text-2xl font-bold tracking-tight text-white font-serif">Epicurean</span>
                        </div>
                        <div className="hidden md:flex items-center gap-8">
                            <button onClick={() => navigate('/guest/experience')} className="text-slate-300 hover:text-amber-400 font-medium transition-colors text-sm uppercase tracking-wide">Experience</button>
                            <a href="#menu" className="text-slate-300 hover:text-amber-400 font-medium transition-colors text-sm uppercase tracking-wide">Menu</a>
                            <a href="#testimonials" className="text-slate-300 hover:text-amber-400 font-medium transition-colors text-sm uppercase tracking-wide">Stories</a>

                            <button
                                onClick={() => setIsReservationModalOpen(true)}
                                className="text-amber-400 hover:text-amber-300 font-medium transition-colors text-sm uppercase tracking-wide"
                            >
                                Book a Table
                            </button>

                            {localStorage.getItem('guestUser') ? (
                                <div className="flex items-center gap-4">
                                    <span className="text-sm font-medium text-amber-200">
                                        Hi, {JSON.parse(localStorage.getItem('guestUser')).name.split(' ')[0]}
                                    </span>
                                    <button
                                        onClick={() => navigate('/guest/orders')}
                                        className="text-slate-400 hover:text-amber-400 transition-colors"
                                        title="My Orders"
                                    >
                                        <Utensils size={18} />
                                    </button>
                                    <button
                                        onClick={() => navigate('/guest/settings')}
                                        className="text-slate-400 hover:text-amber-400 transition-colors"
                                        title="Settings"
                                    >
                                        <Settings size={18} />
                                    </button>
                                </div>
                            ) : (
                                <div className="relative group">
                                    <button
                                        className="flex items-center gap-2 px-6 py-2 rounded-full border border-white/20 text-white text-sm font-medium hover:bg-white/10 transition-all"
                                    >
                                        Log In <ChevronDown size={16} className="text-slate-400 group-hover:text-white transition-colors" />
                                    </button>

                                    {/* Dropdown - Dark Luxury */}
                                    <div className="absolute right-0 top-full mt-2 w-56 bg-slate-900 border border-white/10 rounded-xl shadow-2xl overflow-hidden opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-300 transform origin-top-right z-50">
                                        <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950"></div>
                                        <div className="relative z-10">
                                            <div className="px-4 py-3 border-b border-white/5 bg-slate-950/50">
                                                <span className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">Select Portal</span>
                                            </div>

                                            <button
                                                onClick={() => navigate('/guest/login')}
                                                className="w-full text-left px-4 py-3 text-sm text-slate-300 hover:bg-white/5 hover:text-amber-400 transition-colors flex items-center gap-3 group/item border-b border-white/5 last:border-0"
                                            >
                                                <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center text-amber-500 group-hover/item:scale-110 transition-transform">
                                                    <UserCircle size={16} />
                                                </div>
                                                <div>
                                                    <div className="font-bold text-white group-hover/item:text-amber-400 transition-colors">Guest</div>
                                                    <div className="text-[10px] text-slate-500">Order & Reservations</div>
                                                </div>
                                            </button>

                                            <button
                                                onClick={() => navigate('/worker/login')}
                                                className="w-full text-left px-4 py-3 text-sm text-slate-300 hover:bg-white/5 hover:text-indigo-400 transition-colors flex items-center gap-3 group/item border-b border-white/5 last:border-0"
                                            >
                                                <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center text-indigo-500 group-hover/item:scale-110 transition-transform">
                                                    <Briefcase size={16} />
                                                </div>
                                                <div>
                                                    <div className="font-bold text-white group-hover/item:text-indigo-400 transition-colors">Staff</div>
                                                    <div className="text-[10px] text-slate-500">Portal Access</div>
                                                </div>
                                            </button>

                                            <button
                                                onClick={() => navigate('/worker/apply')}
                                                className="w-full text-left px-4 py-3 text-sm text-slate-300 hover:bg-white/5 hover:text-emerald-400 transition-colors flex items-center gap-3 group/item"
                                            >
                                                <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center text-emerald-500 group-hover/item:scale-110 transition-transform">
                                                    <FileText size={16} />
                                                </div>
                                                <div>
                                                    <div className="font-bold text-white group-hover/item:text-emerald-400 transition-colors">Careers</div>
                                                    <div className="text-[10px] text-slate-500">Join our Team</div>
                                                </div>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}

                        </div>

                        {/* Mobile Menu Toggle */}
                        <div className="md:hidden flex items-center">
                            <button
                                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                                className="text-slate-300 hover:text-white p-2"
                            >
                                {isMobileMenuOpen ? <X size={28} /> : <Menu size={28} />}
                            </button>
                        </div>
                    </div>

                    {/* Mobile Dropdown Menu */}
                    <AnimatePresence>
                        {isMobileMenuOpen && (
                            <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                className="md:hidden border-t border-white/10 bg-slate-950/95 backdrop-blur-xl absolute top-20 left-0 w-full shadow-2xl overflow-hidden"
                            >
                                <div className="flex flex-col px-4 py-6 space-y-4">
                                    <button onClick={() => { navigate('/guest/experience'); setIsMobileMenuOpen(false); }} className="text-left text-slate-300 hover:text-amber-400 font-medium py-2 border-b border-white/5 uppercase tracking-wide">Experience</button>
                                    <a href="#menu" onClick={() => setIsMobileMenuOpen(false)} className="text-slate-300 hover:text-amber-400 font-medium py-2 border-b border-white/5 uppercase tracking-wide">Menu Preview</a>
                                    <a href="#testimonials" onClick={() => setIsMobileMenuOpen(false)} className="text-slate-300 hover:text-amber-400 font-medium py-2 border-b border-white/5 uppercase tracking-wide">Stories</a>
                                    <button
                                        onClick={() => { setIsReservationModalOpen(true); setIsMobileMenuOpen(false); }}
                                        className="text-left text-amber-500 font-bold py-2 border-b border-white/5 uppercase tracking-wide"
                                    >
                                        Book a Table
                                    </button>

                                    {localStorage.getItem('guestUser') ? (
                                        <div className="flex flex-col space-y-2 pt-2">
                                            <button onClick={() => { navigate('/guest/orders'); setIsMobileMenuOpen(false); }} className="text-left text-amber-500 font-bold py-2 uppercase tracking-wide">
                                                My Orders
                                            </button>
                                            <button onClick={() => { navigate('/guest/settings'); setIsMobileMenuOpen(false); }} className="text-left text-indigo-400 font-bold py-2 uppercase tracking-wide">
                                                My Profile & Settings
                                            </button>
                                            <button
                                                onClick={() => {
                                                    setIsLogoutModalOpen(true);
                                                }}
                                                className="w-full py-3 bg-red-500/10 rounded-xl text-red-500 hover:bg-red-500/20 font-medium border border-red-500/20"
                                            >
                                                Log Out
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="flex flex-col space-y-2 pt-2">
                                            <button onClick={() => { navigate('/guest/login'); setIsMobileMenuOpen(false); }} className="w-full py-3 bg-white/5 rounded-xl text-slate-300 hover:text-amber-400 font-medium border border-white/10">Log In</button>
                                        </div>
                                    )}
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </nav>

            {/* Premium Reservation Modal */}
            {isReservationModalOpen && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-md transition-opacity" onClick={() => setIsReservationModalOpen(false)} />
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.9, y: 20 }}
                        className="relative bg-white/90 backdrop-blur-xl border border-white/20 rounded-[2.5rem] shadow-2xl p-0 max-w-lg w-full overflow-hidden"
                    >
                        {/* Interactive Background Elements */}
                        <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3 pointer-events-none" />
                        <div className="absolute bottom-0 left-0 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl translate-y-1/2 -translate-x-1/3 pointer-events-none" />

                        <div className="relative p-8 md:p-10">
                            <button
                                onClick={() => setIsReservationModalOpen(false)}
                                className="absolute top-6 right-6 p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100/50 rounded-full transition-all"
                            >
                                <X size={24} />
                            </button>

                            <div className="text-center mb-10">
                                <span className="inline-block py-1 px-3 rounded-full bg-indigo-50 text-indigo-600 font-bold text-xs uppercase tracking-wider mb-4 border border-indigo-100">
                                    Book a Table
                                </span>
                                <h3 className="text-3xl md:text-4xl font-bold text-slate-900 leading-tight">Reserve Your Spot</h3>
                                <p className="text-slate-500 mt-2 text-lg">Experience dining redefined.</p>
                            </div>

                            {reservationStatus === 'success' ? (
                                <div className="flex flex-col items-center justify-center py-12 text-center animate-fadeIn">
                                    <div className="w-24 h-24 bg-gradient-to-tr from-green-400 to-green-600 text-white rounded-full flex items-center justify-center mb-6 shadow-green-200 shadow-xl scale-110">
                                        <Check size={48} strokeWidth={3} />
                                    </div>
                                    <h4 className="text-2xl font-bold text-slate-900 mb-2">Reservation Confirmed!</h4>
                                    <p className="text-slate-500">We've sent a confirmation to your phone.</p>
                                    <p className="text-slate-400 text-sm mt-8">Redirecting...</p>
                                </div>
                            ) : (
                                <form onSubmit={handleReservationSubmit} className="space-y-6">
                                    {/* Name Input */}
                                    <div className="group relative">
                                        <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors">
                                            <User size={20} />
                                        </div>
                                        <input
                                            type="text"
                                            name="customerName"
                                            required
                                            value={reservationForm.customerName}
                                            onChange={handleReservationChange}
                                            className="w-full pl-12 pr-4 py-4 rounded-2xl bg-slate-50/50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all outline-none text-slate-900 font-medium placeholder:text-slate-400"
                                            placeholder="Your Name"
                                        />
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        {/* Phone Input */}
                                        <div className="group relative">
                                            <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors">
                                                <Phone size={20} />
                                            </div>
                                            <input
                                                type="tel"
                                                name="phone"
                                                required
                                                value={reservationForm.phone}
                                                onChange={handleReservationChange}
                                                className="w-full pl-12 pr-4 py-4 rounded-2xl bg-slate-50/50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all outline-none text-slate-900 font-medium placeholder:text-slate-400"
                                                placeholder="Phone"
                                            />
                                        </div>

                                        {/* Guests Custom Selector */}
                                        <div className="bg-slate-50/50 border border-slate-200 rounded-2xl p-1 flex items-center justify-between">
                                            <button
                                                type="button"
                                                onClick={() => setReservationForm(prev => ({ ...prev, partySize: Math.max(1, prev.partySize - 1) }))}
                                                className="w-10 h-full flex items-center justify-center text-slate-400 hover:text-indigo-600 hover:bg-white rounded-xl transition-all"
                                            >
                                                <Minus size={18} />
                                            </button>
                                            <span className="font-bold text-slate-900 flex items-center gap-2 text-sm">
                                                <Users size={16} className="text-indigo-500" />
                                                {reservationForm.partySize} Guests
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setReservationForm(prev => ({ ...prev, partySize: Math.min(20, prev.partySize + 1) }))}
                                                className="w-10 h-full flex items-center justify-center text-slate-400 hover:text-indigo-600 hover:bg-white rounded-xl transition-all"
                                            >
                                                <Plus size={18} />
                                            </button>
                                        </div>
                                    </div>

                                    {/* Date Time */}
                                    <div className="group relative">
                                        <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors">
                                            <Calendar size={20} />
                                        </div>
                                        <input
                                            type="datetime-local"
                                            name="reservationTime"
                                            required
                                            value={reservationForm.reservationTime}
                                            onChange={handleReservationChange}
                                            className="w-full pl-12 pr-4 py-4 rounded-2xl bg-slate-50/50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all outline-none text-slate-900 font-medium placeholder:text-slate-400"
                                        />
                                    </div>

                                    {/* Visual Floor Plan Table Selection */}
                                    <div>
                                        <label className="block text-sm font-bold text-slate-700 mb-3 ml-2 flex items-center gap-2">
                                            <MapPin size={16} className="text-indigo-500" /> Select a Table <span className="text-slate-400 font-normal text-xs">(Optional)</span>
                                        </label>
                                        <div className="grid grid-cols-4 sm:grid-cols-5 gap-3 bg-slate-50/50 p-4 rounded-2xl border border-slate-200 h-48 overflow-y-auto custom-scrollbar">
                                            {tables.map(table => {
                                                const status = tableStatuses[table] || 'Available';
                                                const isAvailable = status === 'Available';
                                                const isSelected = reservationForm.tableNumber === table;
                                                
                                                return (
                                                    <button
                                                        type="button"
                                                        key={table}
                                                        disabled={!isAvailable}
                                                        onClick={() => setReservationForm({ ...reservationForm, tableNumber: isSelected ? '' : table })}
                                                        className={`
                                                            relative flex flex-col items-center justify-center p-2 rounded-xl transition-all aspect-square border-2
                                                            ${!isAvailable ? 'bg-slate-200/50 border-slate-200 text-slate-400 cursor-not-allowed opacity-60' : 
                                                              isSelected ? 'bg-indigo-500 border-indigo-600 text-white shadow-lg shadow-indigo-500/30 scale-105 z-10' : 
                                                              'bg-white border-slate-200 text-slate-600 hover:border-indigo-300 hover:text-indigo-600 hover:shadow-md'}
                                                        `}
                                                    >
                                                        <span className={`text-base font-black ${isSelected ? 'text-white' : ''}`}>{table}</span>
                                                        <span className={`text-[9px] font-bold uppercase tracking-wider ${isSelected ? 'text-indigo-100' : 'text-slate-400'}`}>
                                                            {isAvailable ? (isSelected ? 'Selected' : 'Empty') : status}
                                                        </span>
                                                        {isSelected && (
                                                            <div className="absolute -top-1.5 -right-1.5 bg-white text-indigo-600 rounded-full shadow-sm border border-indigo-100">
                                                                <Check size={12} strokeWidth={4} />
                                                            </div>
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {/* Notes */}
                                    <textarea
                                        name="notes"
                                        value={reservationForm.notes}
                                        onChange={handleReservationChange}
                                        rows="2"
                                        className="w-full px-4 py-4 rounded-2xl bg-slate-50/50 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all outline-none text-slate-900 font-medium placeholder:text-slate-400 resize-none"
                                        placeholder="Special requests (optional)..."
                                    ></textarea>

                                    {reservationStatus === 'error' && (
                                        <div className="p-4 bg-red-50 text-red-600 rounded-2xl text-sm font-medium text-center border border-red-100">
                                            Unable to complete reservation. Please try again.
                                        </div>
                                    )}

                                    <button
                                        type="submit"
                                        disabled={reservationStatus === 'submitting'}
                                        style={{ background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' }}
                                        className="w-full text-white font-bold py-5 rounded-2xl shadow-xl shadow-indigo-300 hover:shadow-2xl hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-3 text-lg"
                                    >
                                        {reservationStatus === 'submitting' ? (
                                            <>
                                                <Loader2 size={24} className="animate-spin" /> Confirming...
                                            </>
                                        ) : (
                                            <>Confirm Reservation <ChevronRight size={20} /></>
                                        )}
                                    </button>
                                </form>
                            )}
                        </div>
                    </motion.div>
                </div>
            )}

            {/* Hero Section - Dark Luxury */}
            <section className="relative min-h-screen flex items-center pt-20 overflow-hidden">
                {/* Background Imagery */}
                <div className="absolute inset-0 z-0">
                    <img
                        src="https://images.unsplash.com/photo-1544148103-0773bf10d330?q=80&w=2670&auto=format&fit=crop"
                        alt="Background"
                        className="w-full h-full object-cover opacity-40"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-slate-950/80 to-transparent"></div>
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-slate-950/50"></div>
                </div>

                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 w-full">
                    <div className="grid lg:grid-cols-2 gap-12 items-center">
                        <motion.div
                            initial={{ opacity: 0, x: -50 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 1, ease: 'easeOut' }}
                        >
                            <div className="flex items-center gap-4 mb-8">
                                <div className="h-[1px] w-12 bg-amber-500/50"></div>
                                <span className="text-amber-400 font-medium tracking-[0.2em] text-sm uppercase">Est. 2024</span>
                                {stats && stats.tablesAvailable !== undefined && (
                                    <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-green-500/10 border border-green-500/20 animate-pulse">
                                        <div className="w-2 h-2 rounded-full bg-green-500"></div>
                                        <span className="text-green-400 text-xs font-bold tracking-wider uppercase">
                                            {stats.tablesAvailable > 0 ? `${stats.tablesAvailable} Tables Available` : 'Fully Booked'}
                                        </span>
                                    </div>
                                )}
                            </div>

                            <h1 className="text-7xl lg:text-9xl font-bold text-white leading-[0.9] mb-8 font-serif tracking-tighter">
                                Pure <br />
                                <span className="text-gold italic pr-4">Gastronomy</span>
                            </h1>

                            <p className="text-xl text-slate-300 mb-10 leading-relaxed max-w-lg font-light border-l-2 border-amber-500/50 pl-6 backdrop-blur-sm bg-white/5 py-4 rounded-r-2xl">
                                Elevating the art of dining through precision, passion, and the world's finest seasonal ingredients.
                            </p>

                            <div className="flex flex-col sm:flex-row gap-6">
                                <button
                                    onClick={onGetStarted}
                                    className="btn-primary btn-shine group flex items-center justify-center gap-3 px-10"
                                >
                                    Explore Menu
                                    <span className="w-8 h-8 rounded-full bg-slate-950/20 flex items-center justify-center group-hover:bg-slate-950/40 transition-colors">
                                        <ChevronRight size={16} className="text-slate-950" />
                                    </span>
                                </button>
                                <button
                                    onClick={() => setIsReservationModalOpen(true)}
                                    className="btn-outline group flex items-center justify-center gap-3 backdrop-blur-md"
                                >
                                    Book a Table
                                    <Calendar size={18} className="text-amber-400 group-hover:text-amber-200 transition-colors" />
                                </button>
                            </div>
                        </motion.div>

                        {/* 3D Visual Element */}
                        <motion.div
                            initial={{ opacity: 0, scale: 0.8 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ duration: 1.5, delay: 0.5 }}
                            className="hidden lg:block relative h-[600px] w-full"
                        >
                            <div className="absolute inset-0 z-0">
                                <Experience />
                            </div>

                            {/* Floating Overlay Cards (Interactive with 3D background) */}
                            <motion.div
                                animate={{ y: [0, -20, 0] }}
                                transition={{ repeat: Infinity, duration: 6, ease: "easeInOut" }}
                                className="absolute top-20 right-10 glass-card p-4 max-w-xs z-20 border-amber-500/10 backdrop-blur-md"
                            >
                                <div className="flex items-center gap-4">
                                    <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-amber-500/30">
                                        <img src="https://i.pravatar.cc/100?img=33" alt="Chef" />
                                    </div>
                                    <div>
                                        <p className="text-white font-bold font-serif">Chef Antoine</p>
                                        <p className="text-xs text-amber-400 uppercase tracking-wider">Executive Chef</p>
                                    </div>
                                </div>
                            </motion.div>

                            <motion.div
                                animate={{ y: [0, 20, 0] }}
                                transition={{ repeat: Infinity, duration: 7, ease: "easeInOut", delay: 1 }}
                                className="absolute bottom-20 -left-10 glass-card p-6 max-w-xs z-20 backdrop-blur-md"
                            >
                                <p className="font-serif text-2xl text-white italic mb-2">"Exquisite."</p>
                                <div className="flex text-amber-500 gap-1">
                                    <Star size={14} fill="currentColor" />
                                    <Star size={14} fill="currentColor" />
                                    <Star size={14} fill="currentColor" />
                                    <Star size={14} fill="currentColor" />
                                    <Star size={14} fill="currentColor" />
                                </div>
                            </motion.div>
                        </motion.div>
                    </div>
                </div>

                {/* Scroll Indicator */}
                <motion.div
                    animate={{ y: [0, 10, 0] }}
                    transition={{ repeat: Infinity, duration: 2 }}
                    className="absolute bottom-10 left-1/2 -translate-x-1/2 text-white/30 flex flex-col items-center gap-2"
                >
                    <span className="text-[10px] uppercase tracking-widest">Scroll</span>
                    <div className="w-[1px] h-12 bg-gradient-to-b from-white/30 to-transparent"></div>
                </motion.div>
            </section>

            {/* Features Section - Bento Grid Layout */}
            <section id="features" className="py-32 relative">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        className="text-center max-w-2xl mx-auto mb-20"
                    >
                        <span className="text-amber-400 font-bold tracking-widest uppercase text-xs mb-4 block">The Experience</span>
                        <h2 className="text-4xl md:text-5xl font-bold text-white mb-6">Crafted for the <span className="text-gold italic">Senses</span></h2>
                        <p className="text-slate-400 text-lg font-light leading-relaxed">
                            Every detail, from the ambient lighting to the plated masterpiece, is curated to transport you.
                        </p>
                    </motion.div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-6 auto-rows-[300px]">
                        {/* Large Feature 1 */}
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            whileInView={{ opacity: 1, scale: 1 }}
                            viewport={{ once: true }}
                            className="md:col-span-2 md:row-span-2 relative group overflow-hidden rounded-[2rem] border border-white/10"
                        >
                            <img src="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?q=80&w=2070&auto=format&fit=crop" alt="Ambiance" className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent p-10 flex flex-col justify-end">
                                <h3 className="text-3xl font-bold text-white mb-2">Immersive Ambiance</h3>
                                <p className="text-slate-300">Designed by award-winning architects to create an atmosphere of intimacy and wonder.</p>
                            </div>
                        </motion.div>

                        {/* Tall Feature */}
                        <motion.div
                            initial={{ opacity: 0, y: 30 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.1 }}
                            viewport={{ once: true }}
                            className="md:col-span-1 md:row-span-2 glass-card p-8 flex flex-col justify-between border-t border-amber-500/20 relative overflow-hidden group"
                        >
                            <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 group-hover:bg-amber-500/20 transition-colors"></div>

                            <div className="w-14 h-14 rounded-full bg-slate-800/50 border border-white/10 flex items-center justify-center text-amber-400 mb-6">
                                <Star size={24} fill="currentColor" />
                            </div>

                            <div>
                                <h3 className="text-2xl font-bold text-white mb-4">Michelin Rated</h3>
                                <p className="text-slate-400 leading-relaxed mb-6">Recognized for culinary excellence three years in a row. Our chefs define modern gastronomy.</p>
                                <button
                                    onClick={() => alert("🏆 Epicurean Awards:\n\n• Michelin Star (2024)\n• Best Fine Dining - City Guide\n• Chef Antoine - James Beard Nominee")}
                                    className="text-amber-400 hover:text-amber-300 transition-colors text-sm font-bold uppercase tracking-wider flex items-center gap-2"
                                >
                                    View Awards <ChevronRight size={14} />
                                </button>
                            </div>
                        </motion.div>

                        {/* Small Feature */}
                        <motion.div
                            initial={{ opacity: 0, x: 30 }}
                            whileInView={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.2 }}
                            viewport={{ once: true }}
                            onClick={() => {
                                setReservationForm(prev => ({ ...prev, notes: "Inquiry for PRIVATE EVENT" }));
                                setIsReservationModalOpen(true);
                            }}
                            className="md:col-span-1 bg-slate-900 rounded-[2rem] p-8 border border-white/5 flex flex-col justify-center items-center text-center group hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                            <Calendar size={32} className="text-amber-500 mb-4 group-hover:scale-110 transition-transform" />
                            <h3 className="text-xl font-bold text-white mb-2">Private Events</h3>
                            <p className="text-slate-400 text-sm">Exclusive spaces for your special moments.</p>
                        </motion.div>

                        {/* Wide Feature */}
                        <motion.div
                            initial={{ opacity: 0, y: 30 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.3 }}
                            viewport={{ once: true }}
                            className="md:col-span-2 bg-gradient-to-br from-indigo-900/20 to-purple-900/20 rounded-[2rem] p-10 border border-white/10 flex items-center gap-8 relative overflow-hidden cursor-pointer hover:border-white/20 transition-colors"
                            onClick={() => navigate('/guest/menu?category=Main Course')}
                        >
                            <div className="absolute -right-20 -bottom-20 w-64 h-64 bg-indigo-600/20 rounded-full blur-3xl"></div>
                            <div className="flex-1 relative z-10">
                                <h3 className="text-2xl font-bold text-white mb-3 flex items-center gap-3">
                                    Farm to Table
                                    <span className="px-2 py-0.5 rounded-full bg-green-500/20 text-green-400 text-[10px] uppercase tracking-wide border border-green-500/30">Fresh Today</span>
                                </h3>
                                <p className="text-slate-400">We partner with local organic farms to ensure every ingredient tells a story of freshness and sustainability.</p>
                            </div>
                            <div className="hidden sm:block w-32 h-32 rounded-full overflow-hidden border-4 border-white/5 shrink-0 group-hover:scale-105 transition-transform">
                                <img src="https://images.unsplash.com/photo-1615937657715-bc7b4b7960c7?q=80&w=200&auto=format&fit=crop" alt="Fresh" className="w-full h-full object-cover" />
                            </div>
                        </motion.div>

                        {/* Last Small Feature */}
                        <motion.div
                            initial={{ opacity: 0, scale: 0.9 }}
                            whileInView={{ opacity: 1, scale: 1 }}
                            transition={{ delay: 0.4 }}
                            viewport={{ once: true }}
                            className="md:col-span-1 md:row-span-1 relative rounded-[2rem] overflow-hidden group cursor-pointer"
                            onClick={() => navigate('/guest/menu?category=Drinks')}
                        >
                            <img src="https://images.unsplash.com/photo-1550966871-3ed3c6221741?q=80&w=800&auto=format&fit=crop" alt="Cocktails" className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110 group-hover:rotate-2" />
                            <div className="absolute inset-0 bg-black/40 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                                <span className="font-serif italic text-3xl text-white drop-shadow-lg group-hover:scale-110 transition-transform">Mixology</span>
                            </div>
                        </motion.div>
                    </div>
                </div>
            </section>

            {/* Menu Preview Section */}
            <section id="menu" className="py-24 bg-slate-950/80">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex flex-col md:flex-row justify-between items-end mb-16">
                        <div>
                            <span className="text-gold font-bold tracking-widest uppercase text-sm">Our Specialties</span>
                            <h2 className="text-4xl md:text-5xl font-bold text-white mt-2 font-serif">A Taste of <span className="italic text-slate-400">Paradise</span></h2>
                        </div>
                        <button onClick={onGetStarted} className="hidden md:flex items-center text-white hover:text-amber-400 transition-colors font-medium gap-2">
                            View Full Menu <div className="w-8 h-[1px] bg-amber-500"></div>
                        </button>
                    </div>

                    <div className="grid md:grid-cols-3 gap-8">
                        {loadingHighlights ? (
                            [1, 2, 3].map(i => (
                                <div key={i} className="bg-slate-900 rounded-3xl overflow-hidden shadow-sm h-[400px] animate-pulse border border-white/5">
                                    <div className="h-48 bg-slate-800" />
                                    <div className="p-8 space-y-3">
                                        <div className="h-6 bg-slate-800 rounded w-3/4" />
                                        <div className="h-4 bg-slate-800 rounded w-1/4" />
                                    </div>
                                </div>
                            ))
                        ) : highlightItems.length > 0 ? (
                            highlightItems.map((item, idx) => (
                                <motion.div
                                    key={item._id || idx}
                                    initial={{ opacity: 0, scale: 0.9 }}
                                    whileInView={{ opacity: 1, scale: 1 }}
                                    transition={{ delay: idx * 0.1 }}
                                    viewport={{ once: true }}
                                    className="group relative h-[450px] rounded-[2rem] overflow-hidden cursor-pointer"
                                    onClick={onGetStarted}
                                >
                                    <img
                                        src={item.imageUrl || "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?q=80&w=800"}
                                        alt={item.name}
                                        className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent opacity-90 transition-opacity"></div>

                                    <div className="absolute bottom-0 inset-x-0 p-8 transform translate-y-4 group-hover:translate-y-0 transition-transform duration-300">
                                        <div className="flex justify-between items-start mb-2">
                                            <h3 className="text-2xl font-bold text-white font-serif">{item.name}</h3>
                                            <span className="text-amber-400 font-bold bg-black/50 px-3 py-1 rounded-full backdrop-blur-sm">₹{item.price}</span>
                                        </div>
                                        <p className="text-slate-300 line-clamp-2 text-sm mb-6 opacity-0 group-hover:opacity-100 transition-opacity duration-300 delay-100">
                                            {item.description || 'A curated masterpiece of flavors.'}
                                        </p>
                                        <div className="flex items-center gap-2 text-white font-bold text-sm uppercase tracking-wider opacity-0 group-hover:opacity-100 transition-opacity duration-300 delay-200">
                                            Order Now <div className="w-8 h-[1px] bg-amber-500"></div>
                                        </div>
                                    </div>
                                </motion.div>
                            ))
                        ) : (
                            <div className="col-span-3 text-center py-10 text-slate-500">
                                <p>Menu loading...</p>
                            </div>
                        )}
                    </div>
                    <div className="text-center mt-12 md:hidden">
                        <button onClick={onGetStarted} className="btn-outline">
                            View Full Menu
                        </button>
                    </div>
                </div>
            </section>

            {/* Testimonials Section - Dark Luxury */}
            <section id="testimonials" className="py-32 bg-slate-950 relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-full opacity-10 pointer-events-none">
                    <div className="absolute top-10 left-10 w-64 h-64 bg-amber-500 rounded-full blur-3xl mix-blend-screen"></div>
                    <div className="absolute bottom-10 right-10 w-64 h-64 bg-indigo-500 rounded-full blur-3xl mix-blend-screen"></div>
                </div>

                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
                    <div className="text-center mb-16">
                        <span className="text-amber-500 font-bold uppercase tracking-widest text-xs mb-2 block">Testimonials</span>
                        <h2 className="text-4xl font-bold text-white font-serif">Stories from our <span className="text-amber-400 italic">Guests</span></h2>
                    </div>

                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
                        {[
                            { text: "The best dining experience I've had in years. The truffle pasta is to die for!", author: "Sarah Johnson", role: "Food Critic" },
                            { text: "Impeccable service and a breathtaking ambiance. perfect for anniversary dates.", author: "Michael Chen", role: "Regular Guest" },
                            { text: "Finally, a place that understands the art of coffee roasting. A remote worker's paradise.", author: "Emily Davis", role: "Coffee Lover" }
                        ].map((testimonial, i) => (
                            <div key={i} className="glass-card p-8 border border-white/5 hover:border-amber-500/30 transition-colors bg-slate-900/40">
                                <div className="flex text-amber-500 mb-6 gap-1">
                                    {[1, 2, 3, 4, 5].map(star => <Star key={star} size={14} fill="currentColor" />)}
                                </div>
                                <p className="text-slate-300 italic mb-8 font-serif text-lg leading-relaxed">"{testimonial.text}"</p>
                                <div className="flex items-center gap-4 border-t border-white/5 pt-6">
                                    <div className="w-10 h-10 rounded-full overflow-hidden border border-white/10">
                                        <img src={`https://i.pravatar.cc/100?img=${i + 20}`} alt={testimonial.author} />
                                    </div>
                                    <div>
                                        <p className="font-bold text-white text-sm">{testimonial.author}</p>
                                        <p className="text-xs text-amber-500/80">{testimonial.role}</p>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Logout Confirmation Modal */}
            <AnimatePresence>
                {isLogoutModalOpen && (
                    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setIsLogoutModalOpen(false)}
                            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="bg-slate-900 border border-white/10 rounded-2xl shadow-2xl p-6 max-w-sm w-full relative z-10"
                        >
                            <h3 className="text-xl font-bold text-white mb-2">Confirm Logout</h3>
                            <p className="text-slate-400 mb-6">Are you sure you want to log out of your account?</p>
                            <div className="flex gap-3">
                                <button
                                    onClick={() => setIsLogoutModalOpen(false)}
                                    className="flex-1 py-2.5 bg-white/5 hover:bg-white/10 text-white rounded-xl font-medium transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={() => {
                                        localStorage.removeItem('guestToken');
                                        localStorage.removeItem('guestUser');
                                        setIsLogoutModalOpen(false);
                                        setIsMobileMenuOpen(false);
                                        navigate('/');
                                        window.location.reload();
                                    }}
                                    className="flex-1 py-2.5 bg-red-500 hover:bg-red-600 text-white rounded-xl font-bold transition-colors shadow-lg shadow-red-500/20"
                                >
                                    Log Out
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Footer - Dark Luxury */}
            <footer className="bg-black text-white py-16 border-t border-white/10">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row justify-between items-center gap-8">
                    <div className="flex flex-col items-center md:items-start">
                        <div className="text-2xl font-bold font-serif mb-2">Epicurean</div>
                        <p className="text-slate-500 text-sm">Elevating dining to an art form.</p>
                    </div>

                    <div className="text-slate-500 text-sm">© 2024 Epicurean Restaurant. All rights reserved.</div>

                    <div className="flex gap-6">
                        <a href="#" className="hover:text-amber-400 transition-colors text-slate-400"><Twitter size={20} /></a>
                        <a href="#" className="hover:text-amber-400 transition-colors text-slate-400"><Facebook size={20} /></a>
                    </div>
                </div>
            </footer>
        </div>
    );
};

export default GuestLanding;
