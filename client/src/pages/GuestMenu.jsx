import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ShoppingCart, Plus, Minus, X, ChevronLeft, ChevronRight, CheckCircle, Utensils, Star, ChevronDown } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getMenuItems, createOrder, updatePaymentStatus, getBillByOrderIdPayment, createPaymentOrder, verifyPayment, getOrders, getReservations } from '../services/api';
import { useToast } from '../context/ToastContext';
import PaymentMethodModal from '../components/ui/PaymentMethodModal';
import BillDisplay from '../components/ui/BillDisplay';
import GuestLoginModal from '../components/auth/GuestLoginModal';


const GuestMenu = () => {
    const navigate = useNavigate();
    const { showToast } = useToast();
    const [menuItems, setMenuItems] = useState([]);
    const [cart, setCart] = useState([]); // Array of { item, quantity }
    const [isLoading, setIsLoading] = useState(true);
    const [isCartOpen, setIsCartOpen] = useState(false);
    const [orderStatus, setOrderStatus] = useState('idle'); // idle | submitting | success | error
    const [searchParams] = useSearchParams();
    const [tableNumber, setTableNumber] = useState(() => {
        // Initialize from URL (Raw) first to avoid hook race conditions, then localStorage
        const params = new URLSearchParams(window.location.search);
        const urlTable = params.get('table');
        const storageTable = localStorage.getItem('guestTable');
        console.log(`🚀 Initializing GuestMenu: URL Table=${urlTable}, Storage Table=${storageTable}`);
        return urlTable || storageTable || '';
    });
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [showBillModal, setShowBillModal] = useState(false);
    const [currentOrderId, setCurrentOrderId] = useState(null);
    const [currentOrderTotal, setCurrentOrderTotal] = useState(0); // Store total for payment since cart is cleared
    const [currentBill, setCurrentBill] = useState(null);
    const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
    const [user, setUser] = useState(null);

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
        // Refresh every 30s so newly placed orders update the table status in the cart
        const interval = setInterval(fetchTableStatus, 30000);
        return () => clearInterval(interval);
    }, []);
    // Logic to handle QR code entry and Landing page enforcement
    useEffect(() => {
        fetchMenu();

        // Use raw params for redirection logic to be 100% safe from hook delays
        const rawParams = new URLSearchParams(window.location.search);
        const tableParam = rawParams.get('table');
        const storageTable = localStorage.getItem('guestTable');
        const hasTableInfo = !!tableParam || !!storageTable;

        // 1. Handle Table Persistence
        if (tableParam) {
            console.log(`📌 Table ${tableParam} detected from URL. Persisting.`);
            setTableNumber(tableParam);
            localStorage.setItem('guestTable', tableParam);
            sessionStorage.setItem('hasVisitedLanding', 'true');
        } else if (storageTable) {
            console.log(`📌 Recovered Table ${storageTable} from storage.`);
            setTableNumber(storageTable);
            sessionStorage.setItem('hasVisitedLanding', 'true');
        }

        // 2. Handle Category updates (Hook is fine here)
        const categoryParam = searchParams.get('category');
        if (categoryParam) {
            setSelectedCategory(categoryParam);
        }

        // 3. Enforce Landing Page (Bypass if we have table info)
        // Delay the check slightly to allow for any browser/hook lag 
        // that often occurs on mobile devices or after redirects.
        const checkRedirect = () => {
            const hasVisited = sessionStorage.getItem('hasVisitedLanding') === 'true';
            // Refresh info just before check
            const latestTable = localStorage.getItem('guestTable') || new URLSearchParams(window.location.search).get('table');
            
            console.log(`🔍 Final Access Check: hasVisited=${hasVisited}, tableFound=${!!latestTable}`);

            if (!hasVisited && !latestTable) {
                console.log("🚀 Redirecting to landing page: No visit history and no table info found.");
                navigate('/', { replace: true });
            }
        };

        const timer = setTimeout(checkRedirect, 1000);
        return () => clearTimeout(timer);
    }, [searchParams, navigate]);

    const fetchMenu = async () => {
        try {
            const response = await getMenuItems();
            setMenuItems(response.data);
        } catch (error) {
            console.error("Failed to load menu", error);
            showToast('Failed to load menu. Please refresh.', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    // Derived state
    const categories = useMemo(() => {
        const cats = ['all', ...new Set(menuItems.map(item => item.category || 'other'))];
        return cats;
    }, [menuItems]);

    const filteredItems = useMemo(() => {
        if (selectedCategory === 'all') return menuItems;
        return menuItems.filter(item => item.category === selectedCategory);
    }, [menuItems, selectedCategory]);

    const cartTotal = useMemo(() => {
        return cart.reduce((total, cartItem) => total + (cartItem.item.price * cartItem.quantity), 0);
    }, [cart]);

    const cartGST = useMemo(() => cartTotal * 0.05, [cartTotal]);
    const cartGrandTotal = useMemo(() => cartTotal + cartGST, [cartTotal, cartGST]);

    const cartCount = useMemo(() => {
        return cart.reduce((count, cartItem) => count + cartItem.quantity, 0);
    }, [cart]);

    // Handlers
    // Handlers
    const addToCart = (item) => {
        setCart(prev => {
            const existing = prev.find(p => p.item._id === item._id);
            if (existing) {
                return prev.map(p => p.item._id === item._id ? { ...p, quantity: p.quantity + 1 } : p);
            }
            return [...prev, { item, quantity: 1 }];
        });
        // Removed auto-open: setIsCartOpen(true); 
    };

    const decreaseQuantity = (itemId) => {
        setCart(prev => {
            const existing = prev.find(p => p.item._id === itemId);
            if (existing && existing.quantity > 1) {
                return prev.map(p => p.item._id === itemId ? { ...p, quantity: p.quantity - 1 } : p);
            }
            return prev.filter(p => p.item._id !== itemId);
        });
    };

    const getItemQuantity = (itemId) => {
        const found = cart.find(p => p.item._id === itemId);
        return found ? found.quantity : 0;
    };

    const removeFromCart = (itemId) => {
        setCart(prev => {
            const existing = prev.find(p => p.item._id === itemId);
            if (existing && existing.quantity > 1) {
                return prev.map(p => p.item._id === itemId ? { ...p, quantity: p.quantity - 1 } : p);
            }
            return prev.filter(p => p.item._id !== itemId);
        });
    };

    const placeOrder = async () => {
        if (cart.length === 0) return;

        // STRICT VALIDATION: Table number is mandatory
        if (!tableNumber || tableNumber.trim() === '') {
            showToast('Please enter your table number before placing the order', 'error');
            return;
        }

        // Check for Guest Token
        const token = localStorage.getItem('guestToken');
        console.log('🔍 Checking token before order placement...');
        console.log('Token exists:', !!token);
        console.log('Token (first 20 chars):', token?.substring(0, 20));

        if (!token) {
            showToast('Please login to place an order', 'error');
            setIsAuthModalOpen(true); // Open login modal
            return;
        }

        setOrderStatus('submitting');

        const userStr = localStorage.getItem('guestUser');
        const user = userStr ? JSON.parse(userStr) : null;

        try {
            const orderPayload = {
                tableNumber: tableNumber.trim(),
                items: cart.map(c => ({
                    menuItemId: c.item._id,
                    name: c.item.name,
                    quantity: c.quantity,
                    price: c.item.price
                })),
                total: cartTotal,
                orderType: 'Customer',
                customerName: user?.name,
                customerPhone: user?.phone,
                customerEmail: user?.email
            };

            // Use GRAND TOTAL for order payload
            orderPayload.total = cartGrandTotal;

            const response = await createOrder(orderPayload);
            const orderId = response.data._id;
            setCurrentOrderId(orderId);
            setCurrentOrderTotal(cartGrandTotal); // Store GRAND TOTAL for payment (including GST)

            setOrderStatus('success');
            setCart([]);
            setIsCartOpen(false);

            // Show payment method selection modal
            setTimeout(() => {
                setShowPaymentModal(true);
            }, 500);
        } catch (error) {
            console.error("Order failed", error);

            // Handle Session Expiry (401)
            if (error.response?.status === 401) {
                showToast('Session expired. Please login again.', 'error');
                localStorage.removeItem('guestToken'); // Clear bad token
                localStorage.removeItem('guestUser');
                setIsAuthModalOpen(true); // Re-open login
            } else {
                showToast(error.response?.data?.message || 'Failed to place order. Try again.', 'error');
            }

            setOrderStatus('error');
            setTimeout(() => setOrderStatus('idle'), 3000);
        }
    };

    const handlePaymentMethodSelect = async (method) => {
        setShowPaymentModal(false);

        if (method === 'Pay at Counter') {
            // Update payment status to counter payment
            try {
                await updatePaymentStatus(currentOrderId, 'Pay at Counter', 'Pending');
                const billResponse = await getBillByOrderIdPayment(currentOrderId);
                setCurrentBill(billResponse.data);
                setShowBillModal(true);
                showToast('Order placed! Pay at the counter when you leave.', 'success');
            } catch (error) {
                console.error('Error updating payment status:', error);
                showToast('Order placed but failed to generate bill', 'error');
            }
        } else if (method === 'Pay Here') {
            // Initiate Razorpay payment
            initiateRazorpayPayment();
        }
    };

    const initiateRazorpayPayment = async () => {
        try {
            // Create Razorpay order
            const paymentOrderResponse = await createPaymentOrder(currentOrderId, currentOrderTotal);
            const { razorpayOrderId, amount, currency, keyId } = paymentOrderResponse.data;

            // Load Razorpay script if not already loaded
            if (!window.Razorpay) {
                const script = document.createElement('script');
                script.src = 'https://checkout.razorpay.com/v1/checkout.js';
                script.async = true;
                document.body.appendChild(script);
                await new Promise(resolve => script.onload = resolve);
            }

            const userStr = localStorage.getItem('guestUser');
            const user = userStr ? JSON.parse(userStr) : {};

            const options = {
                key: keyId,
                amount: amount,
                currency: currency,
                name: 'Restaurant ERP',
                description: `Payment for Order #${currentOrderId}`,
                order_id: razorpayOrderId,
                handler: async function (response) {
                    // Payment successful
                    try {
                        await verifyPayment({
                            razorpayOrderId: response.razorpay_order_id,
                            razorpayPaymentId: response.razorpay_payment_id,
                            razorpaySignature: response.razorpay_signature,
                            orderId: currentOrderId
                        });

                        const billResponse = await getBillByOrderIdPayment(currentOrderId);
                        setCurrentBill(billResponse.data);
                        setShowBillModal(true);
                        showToast('Payment successful! 🎉', 'success');
                    } catch (error) {
                        console.error('Payment verification failed:', error);
                        showToast('Payment verification failed', 'error');
                    }
                },
                prefill: {
                    name: user.name,
                    email: user.email,
                    contact: user.phone
                },
                theme: {
                    color: '#4F46E5'
                },
                modal: {
                    ondismiss: function () {
                        showToast('Payment cancelled', 'info');
                    }
                }
            };

            const razorpay = new window.Razorpay(options);
            razorpay.open();
        } catch (error) {
            console.error('Error initiating payment:', error);
            showToast('Failed to initiate payment', 'error');
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 text-slate-200 font-sans pb-24 md:pb-0">
            {/* Header with Glassmorphism */}
            <div className="fixed top-0 w-full z-40 bg-slate-950/80 backdrop-blur-xl border-b border-white/10 shadow-lg shadow-black/20">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <button
                            onClick={() => navigate('/')}
                            className="p-2 -ml-2 text-slate-400 hover:text-white hover:bg-white/5 rounded-full transition-all"
                        >
                            <ChevronLeft size={24} />
                        </button>
                        <div>
                            <h1 className="text-xl font-bold text-white font-serif flex items-center gap-2">
                                Our Menu
                                {tableNumber && (
                                    <span className="px-3 py-1 bg-amber-500 text-slate-900 text-xs font-black rounded-lg shadow-lg shadow-amber-500/20 animate-pulse border border-amber-400">
                                        TABLE {tableNumber}
                                    </span>
                                )}
                            </h1>
                            <p className="text-xs text-amber-500 font-medium tracking-wider uppercase">Diffusing the Ordinary</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => navigate('/guest/orders')}
                            className="flex px-3 md:px-4 py-2 text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 hover:border-amber-500/40 rounded-xl text-sm font-bold items-center gap-2 transition-all shadow-sm"
                            title="My Orders"
                        >
                            <Utensils size={16} /> <span className="hidden md:inline">My Orders</span>
                        </button>
                        <button
                            onClick={() => setIsCartOpen(true)}
                            className="relative p-3 text-slate-300 bg-slate-900 hover:bg-slate-800 border border-white/10 hover:border-amber-500/30 rounded-xl shadow-lg transition-all group"
                        >
                            <ShoppingCart size={22} className="group-hover:text-amber-400 transition-colors" />
                            {cartCount > 0 && (
                                <span className="absolute -top-1 -right-1 w-5 h-5 bg-gradient-to-r from-amber-500 to-amber-600 text-slate-900 text-[10px] font-bold rounded-full flex items-center justify-center shadow-lg shadow-amber-500/20 animate-in zoom-in duration-300">
                                    {cartCount}
                                </span>
                            )}
                        </button>
                    </div>
                </div>

                {/* Modern Category Tabs */}
                <div className="px-4 pb-4 overflow-x-auto scrollbar-hide flex gap-3 max-w-7xl mx-auto">
                    {categories.map(cat => (
                        <button
                            key={cat}
                            onClick={() => setSelectedCategory(cat)}
                            className={`px-5 py-2.5 rounded-full text-sm font-bold whitespace-nowrap transition-all duration-300 transform active:scale-95 ${selectedCategory === cat
                                ? 'bg-amber-500 text-slate-900 shadow-lg shadow-amber-500/20 scale-105'
                                : 'bg-slate-900 text-slate-400 border border-white/5 hover:border-white/10 hover:bg-slate-800 hover:text-white'
                                } `}
                        >
                            {cat === 'all' ? '🍽️ All Items' : cat.charAt(0).toUpperCase() + cat.slice(1)}
                        </button>
                    ))}
                </div>
            </div>

            {/* Main Content */}
            <div className="pt-40 pb-32 px-4 max-w-7xl mx-auto">
                {isLoading ? (
                    <div className="min-h-[50vh] flex flex-col items-center justify-center">
                        <div className="relative w-20 h-20">
                            <div className="absolute inset-0 border-4 border-slate-800 rounded-full"></div>
                            <div className="absolute inset-0 border-4 border-amber-500 rounded-full border-t-transparent animate-spin"></div>
                        </div>
                        <p className="mt-6 text-slate-400 font-medium animate-pulse">Curating the menu...</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                        {filteredItems.map(item => (
                            <motion.div
                                key={item._id}
                                layout
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ duration: 0.3 }}
                                className="group bg-slate-900/40 backdrop-blur-sm rounded-[2rem] p-3 shadow-lg border border-white/5 hover:border-amber-500/30 transition-all duration-300 transform hover:-translate-y-1"
                            >
                                {/* Image Container */}
                                <div className="h-48 w-full bg-slate-800 rounded-[1.5rem] overflow-hidden relative mb-4">
                                    {item.imageUrl ? (
                                        <img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
                                    ) : (
                                        <div className="w-full h-full flex flex-col items-center justify-center text-slate-600 bg-slate-800">
                                            <Utensils size={40} strokeWidth={1.5} />
                                        </div>
                                    )}

                                    {/* Quick Badge */}
                                    <div className="absolute bottom-3 right-3 bg-black/60 backdrop-blur text-amber-500 text-xs font-bold px-3 py-1.5 rounded-full shadow-lg border border-white/10">
                                        Prepared Fresh
                                    </div>
                                </div>

                                <div className="px-2 pb-2">
                                    <h3 className="text-lg font-bold text-white leading-tight mb-1 group-hover:text-amber-400 transition-colors font-serif">{item.name}</h3>
                                    <p className="text-xs text-slate-400 line-clamp-2 h-8">{item.description || 'A chef-curated delight prepared with premium ingredients.'}</p>

                                    {item.rating?.average > 0 ? (
                                        <div className="flex items-center gap-1.5 mt-2">
                                            <Star size={14} fill="#fbbf24" className="text-amber-400" />
                                            <span className="text-sm font-bold text-white">{item.rating.average}</span>
                                            <span className="text-xs text-slate-500">({item.rating.count})</span>
                                        </div>
                                    ) : (
                                        <div className="h-6 mt-2"></div> // Spacer
                                    )}

                                    <div className="flex items-center justify-between mt-5">
                                        <div>
                                            <p className="text-xs text-slate-500 font-medium uppercase tracking-wider mb-0.5">Price</p>
                                            <span className="text-xl font-extrabold text-amber-500">₹{item.price}</span>
                                        </div>

                                        {getItemQuantity(item._id) > 0 ? (
                                            <div className="flex items-center bg-slate-800 rounded-full h-11 px-1.5 shadow-lg border border-white/5">
                                                <button
                                                    onClick={() => decreaseQuantity(item._id)}
                                                    className="w-8 h-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/5 rounded-full transition-colors"
                                                >
                                                    <Minus size={16} />
                                                </button>
                                                <span className="text-sm font-bold w-8 text-center text-white">{getItemQuantity(item._id)}</span>
                                                <button
                                                    onClick={() => addToCart(item)}
                                                    className="w-8 h-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/5 rounded-full transition-colors"
                                                >
                                                    <Plus size={16} />
                                                </button>
                                            </div>
                                        ) : (
                                            <button
                                                onClick={() => addToCart(item)}
                                                className="h-11 px-5 rounded-full bg-white/5 hover:bg-amber-500 text-slate-300 hover:text-slate-900 font-bold text-sm transition-all duration-300 flex items-center gap-2 group/btn border border-white/10 hover:border-amber-500"
                                            >
                                                Add <Plus size={16} className="group-hover/btn:rotate-90 transition-transform" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </motion.div>
                        ))}
                    </div>
                )}
            </div>

            {/* Cart Drawer / Modal */}
            <AnimatePresence>
                {isCartOpen && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setIsCartOpen(false)}
                            className="fixed inset-0 bg-black/60 z-50 backdrop-blur-sm"
                        />
                        <motion.div
                            initial={{ x: '100%' }}
                            animate={{ x: 0 }}
                            exit={{ x: '100%' }}
                            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                            className="fixed inset-y-0 right-0 w-full md:w-[450px] bg-slate-950 z-50 shadow-2xl flex flex-col border-l border-white/10"
                        >
                            <div className="p-5 border-b border-white/10 flex items-center justify-between bg-slate-900/50">
                                <h2 className="text-xl font-bold flex items-center gap-2 text-white font-serif">
                                    <ShoppingCart className="text-amber-500" /> Your Order
                                </h2>
                                <button onClick={() => setIsCartOpen(false)} className="p-2 hover:bg-white/5 text-slate-400 hover:text-white rounded-full transition-colors">
                                    <X size={20} />
                                </button>
                            </div>

                            <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
                                {cart.length === 0 ? (
                                    <div className="h-full flex flex-col items-center justify-center text-slate-500 space-y-4">
                                        <div className="w-20 h-20 bg-slate-900 rounded-full flex items-center justify-center border border-white/5">
                                            <ShoppingCart size={32} className="opacity-50" />
                                        </div>
                                        <p>Your cart is empty</p>
                                        <button
                                            onClick={() => setIsCartOpen(false)}
                                            className="text-amber-500 font-medium hover:underline text-sm"
                                        >
                                            Browse Menu
                                        </button>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {cart.map(({ item, quantity }) => (
                                            <div key={item._id} className="flex gap-4 p-3 bg-slate-900/50 border border-white/5 rounded-xl hover:border-white/10 transition-colors">
                                                <div className="w-16 h-16 bg-slate-800 rounded-lg flex-shrink-0 flex items-center justify-center text-slate-600 overflow-hidden">
                                                    {item.imageUrl ? (
                                                        <img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover" />
                                                    ) : (
                                                        <Utensils size={20} />
                                                    )}
                                                </div>
                                                <div className="flex-1">
                                                    <h4 className="font-bold text-slate-200 line-clamp-1">{item.name}</h4>
                                                    <p className="text-sm text-amber-500 font-medium">₹{item.price * quantity}</p>
                                                </div>
                                                <div className="flex items-center gap-3 bg-slate-800 rounded-lg px-2 h-9 my-auto border border-white/5">
                                                    <button onClick={() => removeFromCart(item._id)} className="w-6 h-6 flex items-center justify-center text-slate-400 hover:text-white">
                                                        <Minus size={14} />
                                                    </button>
                                                    <span className="text-sm font-bold w-4 text-center text-white">{quantity}</span>
                                                    <button onClick={() => addToCart(item)} className="w-6 h-6 flex items-center justify-center text-slate-400 hover:text-white">
                                                        <Plus size={14} />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="p-6 bg-slate-900/80 border-t border-white/10 backdrop-blur-md">
                                {orderStatus === 'success' ? (
                                    <motion.div
                                        initial={{ scale: 0.9, opacity: 0 }}
                                        animate={{ scale: 1, opacity: 1 }}
                                        className="bg-green-500/10 border border-green-500/20 text-green-400 p-4 rounded-xl flex flex-col items-center text-center"
                                    >
                                        <CheckCircle size={40} className="mb-2" />
                                        <h3 className="font-bold text-lg">Order Placed!</h3>
                                        <p className="text-sm opacity-80">Kitchen is preparing your food.</p>
                                    </motion.div>
                                ) : (
                                    <>
                                        <div className="space-y-3 mb-6">
                                            <div className="flex justify-between items-center text-sm">
                                                <span className="text-slate-400">Subtotal</span>
                                                <span className="font-medium text-slate-200">₹{cartTotal.toFixed(2)}</span>
                                            </div>
                                            <div className="flex justify-between items-center text-sm">
                                                <span className="text-slate-400">GST (5%)</span>
                                                <span className="font-medium text-slate-200">₹{cartGST.toFixed(2)}</span>
                                            </div>
                                            <div className="flex justify-between items-center pt-3 border-t border-dashed border-white/10">
                                                <span className="text-base font-bold text-white">Grand Total</span>
                                                <span className="text-xl font-extrabold text-amber-400">₹{cartGrandTotal.toFixed(2)}</span>
                                            </div>
                                        </div>

                                        {/* Table Number Dropdown */}
                                        <div className="mb-6">
                                            <label className="block text-xs font-bold text-slate-500 uppercase mb-2">
                                                Table Number <span className="text-red-500">*</span>
                                            </label>
                                            <div className="relative">
                                                <select
                                                    value={tableNumber}
                                                    onChange={(e) => setTableNumber(e.target.value)}
                                                    className="w-full px-4 py-3 rounded-xl border border-slate-700 bg-slate-800/50 text-white focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-all font-bold appearance-none"
                                                    required
                                                >
                                                    <option value="" disabled>Select your table</option>
                                                    {tables.map(table => {
                                                        const status = tableStatuses[table] || 'Available';
                                                        return (
                                                            <option key={table} value={table}>
                                                                {table} {status !== 'Available' ? `(${status})` : ''}
                                                            </option>
                                                        );
                                                    })}
                                                </select>
                                                <div className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                                                    <ChevronDown size={20} />
                                                </div>
                                            </div>
                                        </div>

                                        <button
                                            onClick={placeOrder}
                                            disabled={cart.length === 0 || orderStatus === 'submitting'}
                                            className="w-full py-4 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-900 rounded-xl font-bold shadow-lg shadow-amber-900/20 transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            {orderStatus === 'submitting' ? (
                                                <>Processing...</>
                                            ) : (
                                                <>Place Order <ChevronRight size={20} /></>
                                            )}
                                        </button>
                                    </>
                                )}
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>

            {/* Payment Method Modal */}
            <PaymentMethodModal
                isOpen={showPaymentModal}
                onClose={() => setShowPaymentModal(false)}
                onSelectMethod={handlePaymentMethodSelect}
                orderTotal={currentOrderTotal}
            />

            {/* Bill Display Modal */}
            <BillDisplay
                isOpen={showBillModal}
                onClose={() => {
                    setShowBillModal(false);
                    setOrderStatus('idle');
                }}
                bill={currentBill}
            />

            {/* Login Modal */}
            <GuestLoginModal
                isOpen={isAuthModalOpen}
                onClose={() => setIsAuthModalOpen(false)}
            />
        </div>
    );
};

export default GuestMenu;
