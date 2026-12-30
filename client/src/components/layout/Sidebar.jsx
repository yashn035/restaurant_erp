import React, { useState, useEffect } from 'react';
import { Home, ShoppingCart, UtensilsCrossed, Package, PackagePlus, UsersRound, CalendarCheck, TrendingUp, X, LogOut, ChevronRight, Sparkles, MessageSquare, Zap, ServerCrash } from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import logo from '../../assets/logo_dark.png';

const Sidebar = ({ activeSection, setActiveSection, isOpen, onClose, isCollapsed, toggleCollapse }) => {
    const { counts } = useNotifications();
    const navigate = useNavigate();
    const [user, setUser] = useState({ name: 'User', role: 'Staff' });

    useEffect(() => {
        const storedUser = localStorage.getItem('workerUser');
        if (storedUser) {
            try {
                setUser(JSON.parse(storedUser));
            } catch (e) {
                console.error("Failed to parse user", e);
            }
        }
    }, []);

    const handleLogout = () => {
        if (window.confirm('Are you sure you want to log out?')) {
            localStorage.removeItem('workerToken');
            localStorage.removeItem('workerUser');
            navigate('/worker/login');
        }
    };

    const navItems = [
        { id: 'dashboard', icon: Home, label: 'Dashboard' },
        { id: 'orders', icon: ShoppingCart, label: 'Orders' },
        { id: 'menu', icon: UtensilsCrossed, label: 'Menu' },
        { id: 'reviews', icon: MessageSquare, label: 'Reviews' },
        { id: 'menu-ai', icon: Sparkles, label: 'Epicurean Insights' },
        { id: 'inventory', icon: Package, label: 'Inventory' },
        { id: 'purchase-orders', icon: PackagePlus, label: 'Purchase Orders' },
        { id: 'staff', icon: UsersRound, label: 'Staff' },
        { id: 'reservations', icon: CalendarCheck, label: 'Reservations' },
        { id: 'reports', icon: TrendingUp, label: 'Reports' },
    ];

    return (
        <>
            {/* Mobile Overlay */}
            <div
                className={`fixed inset-0 bg-gray-900/50 backdrop-blur-sm z-40 transition-opacity duration-300 md:hidden ${isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
                onClick={onClose}
            />

            <aside className={`
                fixed inset-y-0 left-0 z-50 flex flex-col transition-all duration-300 ease-in-out transform
                md:relative md:translate-x-0 bg-slate-900 border-r border-white/5 shadow-2xl shadow-black/50
                ${isOpen ? 'translate-x-0' : '-translate-x-full'}
                ${isCollapsed ? 'w-20' : 'w-72'}
            `}>
                {/* Header */}
                <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'justify-between'} p-6 pb-4 transition-all duration-300`}>
                    <div className="flex items-center gap-3 overflow-hidden">
                        <img src={logo} alt="Epicurean Logo" className="w-16 h-16 min-w-[64px] object-contain" />
                        <h1 className={`text-2xl font-bold text-white tracking-tight transition-opacity duration-300 ${isCollapsed ? 'opacity-0 w-0' : 'opacity-100'}`}>
                            Epicurean
                        </h1>
                    </div>
                    <button onClick={onClose} className="md:hidden text-slate-400 hover:text-white transition-colors">
                        <X size={20} />
                    </button>
                </div>

                {/* Collapse Toggle Button (Desktop Only) */}
                <div className="hidden md:flex justify-end px-4 mb-2">
                    <button
                        onClick={toggleCollapse}
                        className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
                        title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
                    >
                        <ChevronRight size={18} className={`transition-transform duration-300 ${isCollapsed ? '' : 'rotate-180'}`} />
                    </button>
                </div>

                {/* Navigation */}
                <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto custom-scrollbar overflow-x-hidden">
                    <p className={`px-3 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3 transition-opacity duration-300 ${isCollapsed ? 'opacity-0 hidden' : 'opacity-100'}`}>
                        Main Menu
                    </p>
                    {navItems.map((item) => {
                        const isActive = activeSection === item.id;
                        return (
                            <button
                                key={item.id}
                                onClick={() => {
                                    navigate(`/admin/${item.id}`);
                                    onClose();
                                }}
                                className={`
                                    w-full flex items-center ${isCollapsed ? 'justify-center' : 'justify-between'} px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 group
                                    ${isActive
                                        ? 'bg-amber-500 text-slate-900 shadow-lg shadow-amber-500/20'
                                        : 'text-slate-400 hover:bg-white/5 hover:text-white'
                                    }
                                `}
                                title={isCollapsed ? item.label : ''}
                            >
                                <div className="flex items-center">
                                    <item.icon
                                        size={20}
                                        className={`transition-colors ${isCollapsed ? '' : 'mr-3'}`}
                                        strokeWidth={2}
                                    />
                                    <span className={`transition-all duration-300 whitespace-nowrap ${isCollapsed ? 'w-0 opacity-0 overflow-hidden' : 'w-auto opacity-100'}`}>
                                        {item.label}
                                    </span>
                                </div>

                                {/* Notification Badge */}
                                {item.id === 'staff' && counts.staff > 0 && !isCollapsed && (
                                    <span className="bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                                        {counts.staff}
                                    </span>
                                )}
                                {item.id === 'staff' && counts.staff > 0 && isCollapsed && (
                                    <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full border-2 border-slate-900"></span>
                                )}
                            </button>
                        );
                    })}
                </nav>

                {/* Footer / User Profile */}
                <div className={`p-4 border-t border-white/5 transition-all duration-300 overflow-hidden ${isCollapsed ? 'items-center justify-center' : ''}`}>
                    <div className={`flex items-center gap-3 mb-3 ${isCollapsed ? 'justify-center' : ''}`}>
                        <div className="w-10 h-10 min-w-[40px] rounded-full bg-slate-800 border border-white/10 flex items-center justify-center text-amber-500 font-semibold text-sm">
                            {user.name.charAt(0)}
                        </div>
                        <div className={`flex-1 min-w-0 transition-opacity duration-300 ${isCollapsed ? 'opacity-0 w-0 hidden' : 'opacity-100'}`}>
                            <h4 className="text-sm font-medium text-white truncate">{user.name}</h4>
                            <p className="text-xs text-slate-400 truncate">{user.role}</p>
                        </div>
                    </div>

                    <button
                        onClick={handleLogout}
                        className={`w-full flex items-center justify-center py-2.5 rounded-lg text-sm font-medium border border-white/10 bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-red-400 transition-colors ${isCollapsed ? 'px-0' : 'px-4'}`}
                        title="Sign Out"
                    >
                        <LogOut size={18} className={`${isCollapsed ? '' : 'mr-2'}`} />
                        <span className={`transition-all duration-300 whitespace-nowrap ${isCollapsed ? 'w-0 opacity-0 hidden' : 'w-auto opacity-100'}`}>
                            Sign Out
                        </span>
                    </button>
                </div>
            </aside>
        </>
    );
};

export default Sidebar;