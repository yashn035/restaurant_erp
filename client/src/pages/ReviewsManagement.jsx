import React, { useState, useEffect } from 'react';
import { getAllReviews, toggleReviewVisibility, deleteReview } from '../services/api';
import { useToast } from '../context/ToastContext';
import { Loader2, Trash2, Eye, EyeOff, Star, MessageSquare, User, Filter } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const ReviewsManagement = () => {
    const { showToast } = useToast();
    const [reviews, setReviews] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('all'); // all, restaurant, item

    useEffect(() => {
        fetchReviews();
    }, []);

    const fetchReviews = async () => {
        setLoading(true);
        try {
            const response = await getAllReviews();
            setReviews(response.data);
        } catch (error) {
            showToast('Failed to fetch reviews', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleToggleVisibility = async (id) => {
        try {
            const response = await toggleReviewVisibility(id);
            setReviews(prev => prev.map(r => r._id === id ? { ...r, isVisible: response.data.isVisible } : r));
            showToast('Visibility updated', 'success');
        } catch (error) {
            showToast('Failed to update visibility', 'error');
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this review?')) return;
        try {
            await deleteReview(id);
            setReviews(prev => prev.filter(r => r._id !== id));
            showToast('Review deleted', 'success');
        } catch (error) {
            showToast('Failed to delete review', 'error');
        }
    };

    const filteredReviews = reviews.filter(r => {
        if (filter === 'all') return true;
        return r.type === filter;
    });

    return (
        <section className="p-4 md:p-8 max-w-[1600px] mx-auto space-y-8 bg-slate-950 min-h-screen text-slate-200">
            {/* Header */}
            <div className="flex justify-between items-center">
                <div>
                    <h2 className="text-3xl font-bold text-white tracking-tight flex items-center gap-3">
                        <MessageSquare className="text-amber-500" size={32} />
                        Reviews Management
                    </h2>
                    <p className="text-slate-400 mt-2">Monitor customer feedback and ratings</p>
                </div>

                {/* Filter */}
                <div className="flex bg-slate-900 border border-white/5 rounded-xl p-1 gap-1">
                    {['all', 'restaurant', 'item'].map(f => (
                        <button
                            key={f}
                            onClick={() => setFilter(f)}
                            className={`px-4 py-2 rounded-lg text-sm font-bold capitalize transition-colors ${filter === f ? 'bg-amber-500 text-slate-900' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
                        >
                            {f === 'all' ? 'All Reviews' : f}
                        </button>
                    ))}
                </div>
            </div>

            {/* List */}
            {loading ? (
                <div className="flex justify-center py-20">
                    <Loader2 className="w-10 h-10 text-amber-500 animate-spin" />
                </div>
            ) : filteredReviews.length === 0 ? (
                <div className="text-center py-20 bg-slate-900/30 rounded-2xl border border-white/5">
                    <MessageSquare className="w-16 h-16 text-slate-600 mx-auto mb-4" />
                    <p className="text-slate-500">No reviews found.</p>
                </div>
            ) : (
                <div className="grid gap-4">
                    <AnimatePresence>
                        {filteredReviews.map((review) => (
                            <motion.div
                                key={review._id}
                                layout
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.9 }}
                                className={`bg-slate-900/50 backdrop-blur-md border ${review.isVisible ? 'border-white/5' : 'border-red-900/30 bg-red-900/5'} rounded-2xl p-6 transition-colors hover:border-amber-500/20`}
                            >
                                <div className="flex flex-col md:flex-row justify-between gap-6">
                                    <div className="flex-1 space-y-3">
                                        <div className="flex items-center gap-3">
                                            <div className="flex text-amber-500">
                                                {[...Array(5)].map((_, i) => (
                                                    <Star
                                                        key={i}
                                                        size={16}
                                                        fill={i < review.rating ? "currentColor" : "none"}
                                                        className={i < review.rating ? "" : "text-slate-700"}
                                                    />
                                                ))}
                                            </div>
                                            <span className="text-sm font-bold text-white">{review.rating}/5</span>
                                            <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded border ${review.type === 'restaurant' ? 'bg-indigo-900/30 text-indigo-400 border-indigo-500/20' : 'bg-emerald-900/30 text-emerald-400 border-emerald-500/20'}`}>
                                                {review.type}
                                            </span>
                                            {!review.isVisible && (
                                                <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-red-500/10 text-red-500 border border-red-500/20">
                                                    Hidden
                                                </span>
                                            )}
                                        </div>

                                        <p className="text-slate-300 italic">"{review.comment}"</p>

                                        {review.parameters && (
                                            <div className="flex flex-wrap gap-2 pt-2">
                                                {Object.entries(review.parameters)
                                                    .filter(([key, value]) => value > 0 && key !== '$init')
                                                    .map(([key, value]) => (
                                                        <span key={key} className="text-xs font-medium text-slate-300 bg-slate-800/80 px-2.5 py-1 rounded-md border border-white/5 flex items-center gap-1.5 shadow-sm">
                                                            <span className="capitalize text-slate-400">{key.replace(/([A-Z])/g, ' $1').trim()}:</span>
                                                            <span className="text-amber-400 font-bold flex items-center">{value} <Star size={10} fill="currentColor" className="inline ml-0.5 pb-0.5" /></span>
                                                        </span>
                                                    ))}
                                            </div>
                                        )}

                                        <div className="flex items-center gap-4 text-xs text-slate-500 pt-2">
                                            <div className="flex items-center gap-1">
                                                <User size={12} />
                                                <span className="font-bold text-slate-400">{review.user?.name || 'Guest User'}</span>
                                            </div>
                                            <span>•</span>
                                            <span>{new Date(review.createdAt).toLocaleDateString()} {new Date(review.createdAt).toLocaleTimeString()}</span>
                                            {review.menuItem && (
                                                <>
                                                    <span>•</span>
                                                    <span className="text-amber-500 font-bold">Item: {review.menuItem.name}</span>
                                                </>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2 self-start">
                                        <button
                                            onClick={() => handleToggleVisibility(review._id)}
                                            className={`p-2 rounded-lg border transition-colors ${review.isVisible ? 'text-slate-400 hover:text-white border-white/5 hover:bg-white/5' : 'text-amber-500 border-amber-500/20 bg-amber-500/10'}`}
                                            title={review.isVisible ? "Hide Review" : "Show Review"}
                                        >
                                            {review.isVisible ? <EyeOff size={18} /> : <Eye size={18} />}
                                        </button>
                                        <button
                                            onClick={() => handleDelete(review._id)}
                                            className="p-2 rounded-lg text-red-400 hover:text-red-300 border border-white/5 hover:bg-red-500/10 transition-colors"
                                            title="Delete Review"
                                        >
                                            <Trash2 size={18} />
                                        </button>
                                    </div>
                                </div>
                            </motion.div>
                        ))}
                    </AnimatePresence>
                </div>
            )}
        </section>
    );
};

export default ReviewsManagement;
