import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useToast } from '../context/ToastContext';
import { getMyOrders, createReview, getRestaurantReviews } from '../services/api';
import { Star, MessageSquare, Utensils, User, Lock, Loader2, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const Experience = () => {
    const { showToast } = useToast();
    const navigate = useNavigate();
    const [orders, setOrders] = useState([]);
    const [loadingOrders, setLoadingOrders] = useState(false);
    const [recentReviews, setRecentReviews] = useState([]);
    const [loadingReviews, setLoadingReviews] = useState(true);
    const [guestUser, setGuestUser] = useState(null);

    // Rating State
    const [selectedOrder, setSelectedOrder] = useState(null);
    const [rating, setRating] = useState(0);
    const [comment, setComment] = useState('');
    const [hoverRating, setHoverRating] = useState(0);
    const [submitting, setSubmitting] = useState(false);

    // Restaurant Review State
    const [restaurantRating, setRestaurantRating] = useState(0);
    const [restaurantComment, setRestaurantComment] = useState('');
    const [restaurantHoverRating, setRestaurantHoverRating] = useState(0);
    const [reviewParameters, setReviewParameters] = useState({
        food: 0,
        service: 0,
        ambiance: 0,
        valueForMoney: 0
    });
    const [hoverParameters, setHoverParameters] = useState({
        food: 0,
        service: 0,
        ambiance: 0,
        valueForMoney: 0
    });

    useEffect(() => {
        // Check for logged in user
        const userStr = localStorage.getItem('guestUser');
        if (userStr) {
            setGuestUser(JSON.parse(userStr));
            fetchPastOrders();
        }

        // Always fetch public reviews
        fetchRestaurantReviews();
    }, []);

    const fetchPastOrders = async () => {
        setLoadingOrders(true);
        try {
            const response = await getMyOrders();
            setOrders(response.data);
        } catch (error) {
            console.error("Failed to fetch orders", error);
        } finally {
            setLoadingOrders(false);
        }
    };

    const fetchRestaurantReviews = async () => {
        try {
            const response = await getRestaurantReviews();
            setRecentReviews(response.data);
        } catch (error) {
            console.error("Failed to fetch reviews", error);
        } finally {
            setLoadingReviews(false);
        }
    };

    const handleOrderRate = async (e) => {
        e.preventDefault();
        if (!rating) return showToast('Please select a star rating', 'error');

        setSubmitting(true);
        try {
            // If selectedOrder is an ITEM (which it is, from the map below), create item review.
            // Wait, getMyOrders returns full orders. We need to iterate items.
            // Let's assume selectedOrder is actually the { menuItemId, orderId } object passed from UI.

            await createReview({
                menuItem: selectedOrder.menuItem._id,
                orderId: selectedOrder.orderId,
                rating,
                comment,
                type: 'item'
            });

            showToast('Review submitted successfully!', 'success');
            setSelectedOrder(null);
            setRating(0);
            setComment('');
            // Ideally refetch or update local state to hide "Rate" button
        } catch (error) {
            showToast('Failed to submit review', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleRestaurantReview = async (e) => {
        e.preventDefault();
        if (!restaurantRating) return showToast('Please select a star rating', 'error');

        setSubmitting(true);
        try {
            await createReview({
                rating: restaurantRating,
                comment: restaurantComment,
                type: 'restaurant',
                parameters: reviewParameters
            });

            showToast('Thank you for your feedback!', 'success');
            setRestaurantRating(0);
            setRestaurantComment('');
            setReviewParameters({ food: 0, service: 0, ambiance: 0, valueForMoney: 0 });
            fetchRestaurantReviews(); // Refresh list
        } catch (error) {
            showToast('Failed to submit review. (Login required for verified reviews)', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 text-slate-200 pb-20">
            {/* Header */}
            <div className="relative pt-32 pb-16 px-4 text-center overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-b from-indigo-900/20 to-slate-950 pointer-events-none"></div>
                <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-amber-500/10 rounded-full blur-[120px] animate-blob"></div>
                <div className="absolute top-[20%] right-[-10%] w-[40%] h-[40%] bg-indigo-500/10 rounded-full blur-[120px] animate-blob animation-delay-2000"></div>

                <motion.h1
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="text-4xl md:text-6xl font-serif font-bold text-white mb-4 relative z-10"
                >
                    Share Your <span className="text-amber-500 italic">Experience</span>
                </motion.h1>
                <p className="text-slate-400 max-w-2xl mx-auto text-lg relative z-10">
                    Your feedback helps us craft the perfect dining journey. Rate your past delights or tell us about your visit.
                </p>
            </div>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-20">

                {/* Section 1: Rate Past Orders (Private) */}
                <section>
                    <div className="flex items-center gap-4 mb-8">
                        <div className="w-1 h-8 bg-amber-500 rounded-full"></div>
                        <h2 className="text-2xl font-bold text-white">Rate Past Orders</h2>
                    </div>

                    {!guestUser ? (
                        <div className="bg-slate-900/50 border border-white/5 rounded-3xl p-10 text-center backdrop-blur-sm">
                            <Lock className="w-12 h-12 text-slate-500 mx-auto mb-4" />
                            <h3 className="text-xl font-bold text-white mb-2">Login Required</h3>
                            <p className="text-slate-400 mb-6">Sign in to view your order history and rate specific items.</p>
                            <button
                                onClick={() => navigate('/guest/login')}
                                className="px-6 py-3 bg-amber-500 text-slate-900 font-bold rounded-xl hover:bg-amber-400 transition-colors"
                            >
                                Login / Register
                            </button>
                        </div>
                    ) : loadingOrders ? (
                        <div className="flex justify-center py-10">
                            <Loader2 className="w-8 h-8 text-amber-500 animate-spin" />
                        </div>
                    ) : orders.length === 0 ? (
                        <div className="text-center py-10 text-slate-500 bg-slate-900/30 rounded-3xl border border-white/5">
                            <Utensils className="w-12 h-12 mx-auto mb-4 opacity-50" />
                            <p>No past orders found. Start your culinary journey today!</p>
                            <button
                                onClick={() => navigate('/guest/menu')}
                                className="mt-4 text-amber-500 hover:text-amber-400 font-bold text-sm uppercase tracking-wide"
                            >
                                Browse Menu
                            </button>
                        </div>
                    ) : (
                        <div className="grid md:grid-cols-2 gap-6">
                            {orders.slice(0, 4).map(order => (
                                order.items.map((item, idx) => (
                                    <motion.div
                                        key={`${order._id}-${idx}`}
                                        initial={{ opacity: 0, y: 10 }}
                                        whileInView={{ opacity: 1, y: 0 }}
                                        viewport={{ once: true }}
                                        className="bg-slate-900 border border-white/10 rounded-2xl p-6 flex gap-4 hover:border-amber-500/30 transition-colors"
                                    >
                                        <div className="w-20 h-20 rounded-xl bg-slate-800 overflow-hidden flex-shrink-0">
                                            {/* Ideally fetch item image, placeholder for now or if populate works */}
                                            <div className="w-full h-full bg-slate-700 flex items-center justify-center text-slate-500">
                                                <Utensils size={20} />
                                            </div>
                                        </div>
                                        <div className="flex-1">
                                            <div className="flex justify-between items-start mb-2">
                                                <h4 className="font-bold text-white max-w-[130px] line-clamp-1">{item.name || item.menuItemId?.name || 'Menu Item'}</h4>
                                                <span className="text-xs text-slate-500">{new Date(order.createdAt).toLocaleDateString()}</span>
                                            </div>
                                            <p className="text-sm text-slate-400 mb-4">Qty: {item.quantity}</p>

                                            <button
                                                onClick={() => setSelectedOrder({
                                                    menuItem: item.menuItemId,
                                                    orderId: order._id,
                                                    name: item.name || item.menuItemId?.name
                                                })}
                                                className="text-sm font-bold text-amber-500 hover:text-amber-400 flex items-center gap-1"
                                            >
                                                Rate Item <ArrowRight size={14} />
                                            </button>
                                        </div>
                                    </motion.div>
                                ))
                            ))}
                        </div>
                    )}
                </section>

                {/* Rating Modal/Form for Item */}
                {selectedOrder && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                        <div className="absolute inset-0 bg-slate-900/80 backdrop-blur-sm" onClick={() => setSelectedOrder(null)}></div>
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            className="bg-slate-900 border border-white/10 rounded-3xl p-8 max-w-md w-full relative z-10 shadow-2xl"
                        >
                            <h3 className="text-2xl font-bold text-white mb-2">Rate {selectedOrder.name || selectedOrder.menuItem?.name || 'Menu Item'}</h3>
                            <p className="text-slate-400 mb-6 text-sm">How was this dish?</p>

                            <form onSubmit={handleOrderRate} className="space-y-6">
                                <div className="flex justify-center gap-2 mb-4">
                                    {[1, 2, 3, 4, 5].map((star) => (
                                        <button
                                            key={star}
                                            type="button"
                                            onClick={() => setRating(star)}
                                            onMouseEnter={() => setHoverRating(star)}
                                            onMouseLeave={() => setHoverRating(0)}
                                            className="focus:outline-none transition-transform hover:scale-110"
                                        >
                                            <Star
                                                size={32}
                                                fill={(hoverRating || rating) >= star ? "#fbbf24" : "transparent"}
                                                className={(hoverRating || rating) >= star ? "text-amber-400" : "text-slate-600"}
                                            />
                                        </button>
                                    ))}
                                </div>

                                <textarea
                                    value={comment}
                                    onChange={(e) => setComment(e.target.value)}
                                    placeholder="Write a comment (optional)..."
                                    className="w-full bg-slate-800 border border-white/10 rounded-xl p-4 text-white placeholder-slate-500 focus:ring-2 focus:ring-amber-500 outline-none resize-none h-32"
                                ></textarea>

                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="w-full py-3 bg-gradient-to-r from-amber-500 to-orange-600 text-slate-900 font-bold rounded-xl hover:from-amber-400 hover:to-orange-500 transition-all disabled:opacity-50"
                                >
                                    {submitting ? 'Submitting...' : 'Submit Review'}
                                </button>
                            </form>
                        </motion.div>
                    </div>
                )}

                {/* Section 2: Restaurant Review (Public) */}
                <section className="grid md:grid-cols-2 gap-12 items-center">
                    <div>
                        <div className="flex items-center gap-4 mb-6">
                            <div className="w-1 h-8 bg-indigo-500 rounded-full"></div>
                            <h2 className="text-2xl font-bold text-white">Review the Restaurant</h2>
                        </div>
                        <p className="text-slate-400 mb-8 leading-relaxed">
                            Start a conversation about your dining experience. Whether it was the ambiance, the service, or the food, we want to hear from you.
                        </p>

                        <form onSubmit={handleRestaurantReview} className="space-y-6 bg-slate-900/30 p-8 rounded-3xl border border-white/5">

                            {/* Individual Parameters */}
                            <div className="grid grid-cols-2 gap-4">
                                {[
                                    { key: 'food', label: 'Food Quality' },
                                    { key: 'service', label: 'Service' },
                                    { key: 'ambiance', label: 'Ambiance' },
                                    { key: 'valueForMoney', label: 'Value for Money' }
                                ].map(param => (
                                    <div key={param.key} className="bg-slate-800/50 p-4 rounded-xl border border-white/5">
                                        <label className="block text-xs font-bold text-slate-400 mb-2 uppercase tracking-wider">{param.label}</label>
                                        <div className="flex gap-1">
                                            {[1, 2, 3, 4, 5].map((star) => (
                                                <button
                                                    key={star}
                                                    type="button"
                                                    onClick={() => setReviewParameters(prev => ({ ...prev, [param.key]: star }))}
                                                    onMouseEnter={() => setHoverParameters(prev => ({ ...prev, [param.key]: star }))}
                                                    onMouseLeave={() => setHoverParameters(prev => ({ ...prev, [param.key]: 0 }))}
                                                    className="focus:outline-none transition-transform hover:scale-110"
                                                >
                                                    <Star
                                                        size={20}
                                                        fill={(hoverParameters[param.key] || reviewParameters[param.key]) >= star ? "#fbbf24" : "transparent"}
                                                        className={(hoverParameters[param.key] || reviewParameters[param.key]) >= star ? "text-amber-400" : "text-slate-600"}
                                                    />
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div className="pt-2 border-t border-white/10 mt-2">
                                <label className="block text-sm font-bold text-slate-300 mb-2">Overall Experience Rating</label>
                                <div className="flex gap-2 bg-slate-800/80 p-4 rounded-xl border border-amber-500/20 inline-block w-full justify-center">
                                    <div className="flex justify-center gap-3">
                                        {[1, 2, 3, 4, 5].map((star) => (
                                            <button
                                                key={star}
                                                type="button"
                                                onClick={() => setRestaurantRating(star)}
                                                onMouseEnter={() => setRestaurantHoverRating(star)}
                                                onMouseLeave={() => setRestaurantHoverRating(0)}
                                                className="focus:outline-none transition-transform hover:scale-110"
                                            >
                                                <Star
                                                    size={32}
                                                    fill={(restaurantHoverRating || restaurantRating) >= star ? "#fbbf24" : "transparent"}
                                                    className={(restaurantHoverRating || restaurantRating) >= star ? "text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.5)]" : "text-slate-600"}
                                                />
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-bold text-slate-400 mb-2">Comments</label>
                                <textarea
                                    value={restaurantComment}
                                    onChange={(e) => setRestaurantComment(e.target.value)}
                                    placeholder="Tell us about your experience..."
                                    className="w-full bg-slate-800 border border-white/10 rounded-xl p-4 text-white placeholder-slate-500 focus:ring-2 focus:ring-indigo-500 outline-none resize-none h-32"
                                ></textarea>
                            </div>

                            <button
                                type="submit"
                                disabled={submitting}
                                className="w-full py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-500 transition-colors shadow-lg shadow-indigo-900/20 disabled:opacity-50"
                            >
                                {submitting ? 'Submitting...' : 'Post Review'}
                            </button>
                        </form>
                    </div>

                    <div className="relative h-full min-h-[400px] rounded-3xl overflow-hidden group">
                        <img
                            src="https://images.unsplash.com/photo-1559339352-11d035aa65de?q=80&w=1974&auto=format&fit=crop"
                            alt="Restaurant Interior"
                            className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/50 to-transparent"></div>
                        <div className="absolute bottom-10 left-10 right-10">
                            <h3 className="text-3xl font-serif font-bold text-white mb-2">We Listen.</h3>
                            <p className="text-slate-300">Your voice shapes our future.</p>
                        </div>
                    </div>
                </section>

                {/* Section 3: Recent Reviews (Public) */}
                <section className="pb-20">
                    <div className="text-center mb-12">
                        <span className="text-amber-500 font-bold uppercase tracking-widest text-xs mb-2 block">Community</span>
                        <h2 className="text-3xl font-bold text-white font-serif">Recent <span className="text-amber-400">Reviews</span></h2>
                    </div>

                    {loadingReviews ? (
                        <div className="flex justify-center py-10">
                            <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
                        </div>
                    ) : recentReviews.length === 0 ? (
                        <p className="text-center text-slate-500">Be the first to leave a review!</p>
                    ) : (
                        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {recentReviews.slice(0, 6).map((review, i) => (
                                <motion.div
                                    key={review._id || i}
                                    initial={{ opacity: 0, scale: 0.9 }}
                                    whileInView={{ opacity: 1, scale: 1 }}
                                    transition={{ delay: i * 0.1 }}
                                    viewport={{ once: true }}
                                    className="bg-slate-900/40 border border-white/5 p-6 rounded-2xl hover:bg-slate-900/60 transition-colors"
                                >
                                    <div className="flex justify-between items-start mb-4">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-amber-500 font-bold border border-white/10">
                                                {review.user?.name ? review.user.name.charAt(0) : <User size={16} />}
                                            </div>
                                            <div>
                                                <h4 className="text-white font-bold text-sm">{review.user?.name || 'Anonymous Guest'}</h4>
                                                <p className="text-xs text-slate-500">{new Date(review.createdAt).toLocaleDateString()}</p>
                                            </div>
                                        </div>
                                        <div className="flex bg-slate-950 px-2 py-1 rounded-lg">
                                            {[...Array(review.rating)].map((_, i) => (
                                                <Star key={i} size={12} fill="#fbbf24" className="text-amber-400" />
                                            ))}
                                        </div>
                                    </div>
                                    <p className="text-slate-300 text-sm italic leading-relaxed">"{review.comment}"</p>

                                    {review.parameters && (
                                        <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-white/5">
                                            {Object.entries(review.parameters)
                                                .filter(([key, value]) => value > 0 && key !== '$init')
                                                .map(([key, value]) => (
                                                    <span key={key} className="text-[10px] uppercase font-bold text-slate-400 bg-slate-950/50 px-2 py-1 rounded border border-white/5 flex items-center gap-1">
                                                        <span>{key.replace(/([A-Z])/g, ' $1').trim()}:</span>
                                                        <span className="text-amber-400 flex items-center">{value} <Star size={8} fill="currentColor" className="inline ml-0.5 pb-[1px]" /></span>
                                                    </span>
                                                ))}
                                        </div>
                                    )}
                                </motion.div>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
};

export default Experience;
