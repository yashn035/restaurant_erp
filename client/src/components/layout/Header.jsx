import React, { useState, useEffect, useRef } from 'react';
import { Bell, Search, Menu, X, ChevronRight, ShoppingBag, Utensils } from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import { useNavigate } from 'react-router-dom';
import { getMenuItems, getOrders } from '../../services/api';

const Header = ({ onMenuClick }) => {
    const { notifications, refreshNotifications } = useNotifications();
    const [showNotifications, setShowNotifications] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState({ menu: [], orders: [] });
    const [isSearching, setIsSearching] = useState(false);
    const [showSearch, setShowSearch] = useState(false);
    const searchRef = useRef(null);
    const navigate = useNavigate();

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (searchRef.current && !searchRef.current.contains(event.target)) {
                setShowSearch(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        const delayDebounceFn = setTimeout(async () => {
            if (searchQuery.length > 1) {
                setIsSearching(true);
                try {
                    // Fetch data to search (in a real app, use a dedicated search endpoint)
                    const [menuRes, ordersRes] = await Promise.all([
                        getMenuItems().catch(() => ({ data: [] })),
                        getOrders().catch(() => ({ data: [] }))
                    ]);

                    const menuItems = menuRes.data || [];
                    const orders = ordersRes.data || [];

                    const filteredMenu = menuItems.filter(item =>
                        (item.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                        (item.category || '').toLowerCase().includes(searchQuery.toLowerCase())
                    ).slice(0, 3);

                    const filteredOrders = orders.filter(order =>
                        (order._id || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                        (order.tableNumber || '').toString().includes(searchQuery)
                    ).slice(0, 3);

                    setSearchResults({ menu: filteredMenu, orders: filteredOrders });
                    setShowSearch(true);
                } catch (error) {
                    console.error("Search failed", error);
                } finally {
                    setIsSearching(false);
                }
            } else {
                setSearchResults({ menu: [], orders: [] });
                setShowSearch(false);
            }
        }, 500);

        return () => clearTimeout(delayDebounceFn);
    }, [searchQuery]);

    const handleResultClick = (link) => {
        navigate(link);
        setShowSearch(false);
        setSearchQuery('');
    };

    return (
        <header className="bg-slate-900/80 backdrop-blur-md border-b border-white/5 shadow-lg shadow-black/20 p-4 flex items-center justify-between z-20 sticky top-0 transition-colors duration-300">
            <div className="flex items-center gap-4 w-full max-w-md">
                <button
                    onClick={onMenuClick}
                    className="md:hidden text-slate-400 hover:text-white p-2 rounded-xl hover:bg-white/5 transition-colors"
                >
                    <Menu size={24} />
                </button>

                <div className="relative w-24 sm:w-full group focus-within:w-full transition-all duration-300 z-50" ref={searchRef}>
                    <input
                        type="text"
                        placeholder="Search..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onFocus={() => searchQuery.length > 1 && setShowSearch(true)}
                        className="w-full bg-slate-800/50 border border-white/10 rounded-xl py-2.5 pl-11 pr-4 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all text-sm group-hover:bg-slate-800"
                    />
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-hover:text-amber-500 transition-colors" />

                    {/* Search Results Dropdown */}
                    {showSearch && (
                        <div className="absolute top-full left-0 right-0 mt-2 bg-slate-900 rounded-xl shadow-2xl border border-white/10 overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-200">
                            {isSearching ? (
                                <div className="p-4 text-center text-slate-400 text-sm">Searching...</div>
                            ) : (searchResults.menu.length > 0 || searchResults.orders.length > 0) ? (
                                <div className="max-h-[60vh] overflow-y-auto custom-scrollbar">
                                    {searchResults.menu.length > 0 && (
                                        <div className="p-2">
                                            <p className="px-2 py-1 text-xs font-bold text-slate-500 uppercase tracking-wider">Menu Items</p>
                                            {searchResults.menu.map(item => (
                                                <button
                                                    key={item._id}
                                                    onClick={() => handleResultClick('/admin/menu')}
                                                    className="w-full text-left flex items-center gap-3 p-2 hover:bg-white/5 rounded-lg group/item transition-colors"
                                                >
                                                    <div className="w-8 h-8 rounded-lg bg-slate-800 text-amber-500 flex items-center justify-center border border-white/5 group-hover/item:border-amber-500/30 transition-colors">
                                                        <Utensils size={14} />
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-sm font-bold text-slate-200 truncate group-hover/item:text-white transition-colors">{item.name}</p>
                                                        <p className="text-xs text-slate-500 truncate">{item.category} • ₹{item.price}</p>
                                                    </div>
                                                    <ChevronRight size={14} className="text-slate-600 group-hover/item:text-amber-500 transition-colors" />
                                                </button>
                                            ))}
                                        </div>
                                    )}

                                    {searchResults.orders.length > 0 && (
                                        <div className="p-2 border-t border-white/5">
                                            <p className="px-2 py-1 text-xs font-bold text-slate-500 uppercase tracking-wider">Orders</p>
                                            {searchResults.orders.map(order => (
                                                <button
                                                    key={order._id}
                                                    onClick={() => handleResultClick('/admin/orders')}
                                                    className="w-full text-left flex items-center gap-3 p-2 hover:bg-white/5 rounded-lg group/item transition-colors"
                                                >
                                                    <div className="w-8 h-8 rounded-lg bg-slate-800 text-emerald-500 flex items-center justify-center border border-white/5 group-hover/item:border-emerald-500/30 transition-colors">
                                                        <ShoppingBag size={14} />
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-sm font-bold text-slate-200 truncate group-hover/item:text-white transition-colors">Order #{order._id.slice(-6)}</p>
                                                        <p className="text-xs text-slate-500 truncate">Table {order.tableNumber} • ₹{order.totalAmount}</p>
                                                    </div>
                                                    <ChevronRight size={14} className="text-slate-600 group-hover/item:text-emerald-500 transition-colors" />
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="p-8 text-center text-slate-500">
                                    <Search size={24} className="mx-auto mb-2 opacity-20" />
                                    <p className="text-sm">No results found</p>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            <div className="flex items-center space-x-4 md:space-x-6 ml-4">
                <div className="relative">
                    <button
                        onClick={() => setShowNotifications(!showNotifications)}
                        className="text-slate-400 hover:text-white relative p-2 hover:bg-white/5 rounded-xl transition-colors"
                    >
                        <Bell size={20} />
                        {notifications.length > 0 && (
                            <span className="absolute top-1.5 right-1.5 flex h-2.5 w-2.5">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500 shadow-sm shadow-red-900/50"></span>
                            </span>
                        )}
                    </button>

                    {/* Notification Dropdown */}
                    {showNotifications && (
                        <div className="absolute right-0 mt-2 w-80 bg-slate-900 rounded-xl shadow-2xl border border-white/10 py-2 z-50 animate-in fade-in zoom-in-95 duration-200">
                            <div className="px-4 py-3 border-b border-white/5 flex justify-between items-center bg-slate-900/50">
                                <h3 className="font-semibold text-white text-sm">Notifications</h3>
                                <span className="text-xs text-amber-500 hover:text-amber-400 font-medium cursor-pointer transition-colors" onClick={refreshNotifications}>Refresh</span>
                            </div>
                            <div className="max-h-80 overflow-y-auto custom-scrollbar">
                                {notifications.length === 0 ? (
                                    <div className="px-4 py-8 text-center text-slate-500 text-sm flex flex-col items-center">
                                        <Bell size={24} className="mb-2 opacity-20" />
                                        No new notifications
                                    </div>
                                ) : (
                                    notifications.map((notif) => (
                                        <div
                                            key={notif.id}
                                            className="px-4 py-3 hover:bg-white/5 border-b border-white/5 last:border-0 cursor-pointer transition-colors group"
                                            onClick={() => setShowNotifications(false)}
                                        >
                                            <p className="text-sm font-medium text-slate-200 group-hover:text-white transition-colors">{notif.message}</p>
                                            <p className="text-xs text-slate-500 mt-1">{new Date(notif.time).toLocaleString()}</p>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-3 pl-4 border-l border-white/10">
                    <div className="text-right hidden md:block">
                        <p className="font-semibold text-white text-sm leading-tight">Admin User</p>
                        <p className="text-xs text-slate-400">Manager</p>
                    </div>
                    <div className="relative group cursor-pointer">
                        <div className="absolute inset-0 bg-amber-500/20 rounded-xl blur-sm opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        <img
                            src="https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&h=100&fit=crop"
                            alt="Profile"
                            className="w-10 h-10 rounded-xl object-cover ring-2 ring-slate-800 shadow-lg relative z-10 transition-transform group-hover:scale-105"
                        />
                    </div>
                </div>
            </div>
        </header>
    );
};

export default Header;