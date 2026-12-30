import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { UserPlus, Mail, Lock, Phone, User, ArrowRight, Loader, ChefHat } from 'lucide-react';
import { guestRegister } from '../services/api';
import logo from '../assets/logo_dark.png';
import { useToast } from '../context/ToastContext';

const GuestRegister = () => {
    const navigate = useNavigate();
    const { showToast } = useToast();
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        password: '',
        phone: ''
    });
    const [isLoading, setIsLoading] = useState(false);

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);

        try {
            const response = await guestRegister(formData);
            const { token, user } = response.data;

            // Store token and user info
            localStorage.setItem('guestToken', token);
            localStorage.setItem('guestUser', JSON.stringify(user));

            showToast('Registration successful! Welcome.', 'success');
            navigate('/');
        } catch (error) {
            console.error("Registration failed", error);
            showToast(error.response?.data?.message || 'Registration failed. Please try again.', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 relative overflow-hidden">
            {/* Ambient Background */}
            <div className="fixed inset-0 z-0 pointer-events-none">
                <div className="absolute top-[-20%] right-[-10%] w-[50%] h-[50%] bg-amber-500/10 rounded-full blur-[120px] animate-blob"></div>
                <div className="absolute bottom-[-20%] left-[-10%] w-[50%] h-[50%] bg-indigo-500/10 rounded-full blur-[120px] animate-blob animation-delay-2000"></div>
            </div>

            <div className="relative z-10 w-full max-w-4xl bg-slate-900/50 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/10 overflow-hidden flex flex-col md:flex-row">

                {/* Hero Side */}
                <div className="relative w-full md:w-1/2 p-12 flex flex-col justify-between overflow-hidden">
                    <div className="absolute inset-0 bg-gradient-to-br from-amber-600 to-orange-700 opacity-90"></div>
                    <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1514362545857-3bc16549766b?ixlib=rb-1.2.1&auto=format&fit=crop&w=1350&q=80')] bg-cover bg-center mix-blend-overlay opacity-40"></div>

                    <div className="relative z-10">
                        <div className="w-36 h-36 mb-6 drop-shadow-2xl">
                            <img src={logo} alt="Epicurean Logo" className="w-full h-full object-contain" />
                        </div>
                        <h2 className="text-4xl font-bold text-white mb-4 tracking-tight font-serif">Join Our Culinary Experience</h2>
                        <p className="text-amber-100 text-lg leading-relaxed">Create an account to order from our exquisite menu, track your favorites, and enjoy exclusive member benefits.</p>
                    </div>

                    <div className="relative z-10 mt-12">
                        <div className="flex items-center gap-4 text-white/80 text-sm">
                            <span className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-white"></div> Fast Ordering</span>
                            <span className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-white"></div> exclusive Offers</span>
                        </div>
                    </div>
                </div>

                {/* Form Side */}
                <div className="w-full md:w-1/2 p-8 md:p-12 bg-slate-900/50">
                    <div className="text-center md:text-left mb-8">
                        <h1 className="text-3xl font-bold text-white mb-2 font-serif">Create Account</h1>
                        <p className="text-slate-400">Join us today to begin your journey</p>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-5">
                        <div className="space-y-1">
                            <label className="block text-sm font-bold text-slate-300 ml-1">Full Name</label>
                            <div className="relative group">
                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                    <User className="h-5 w-5 text-slate-500 group-focus-within:text-amber-500 transition-colors" />
                                </div>
                                <input
                                    type="text"
                                    name="name"
                                    required
                                    value={formData.name}
                                    onChange={handleChange}
                                    className="block w-full pl-11 pr-4 py-3 bg-slate-800/50 border border-white/10 rounded-xl focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 outline-none transition-all text-white placeholder-slate-500"
                                    placeholder="John Doe"
                                />
                            </div>
                        </div>

                        <div className="space-y-1">
                            <label className="block text-sm font-bold text-slate-300 ml-1">Email Address</label>
                            <div className="relative group">
                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                    <Mail className="h-5 w-5 text-slate-500 group-focus-within:text-amber-500 transition-colors" />
                                </div>
                                <input
                                    type="email"
                                    name="email"
                                    required
                                    value={formData.email}
                                    onChange={handleChange}
                                    className="block w-full pl-11 pr-4 py-3 bg-slate-800/50 border border-white/10 rounded-xl focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 outline-none transition-all text-white placeholder-slate-500"
                                    placeholder="you@example.com"
                                />
                            </div>
                        </div>

                        <div className="space-y-1">
                            <label className="block text-sm font-bold text-slate-300 ml-1">Phone Number</label>
                            <div className="relative group">
                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                    <Phone className="h-5 w-5 text-slate-500 group-focus-within:text-amber-500 transition-colors" />
                                </div>
                                <input
                                    type="tel"
                                    name="phone"
                                    required
                                    value={formData.phone}
                                    onChange={handleChange}
                                    className="block w-full pl-11 pr-4 py-3 bg-slate-800/50 border border-white/10 rounded-xl focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 outline-none transition-all text-white placeholder-slate-500"
                                    placeholder="+91 9876543210"
                                />
                            </div>
                        </div>

                        <div className="space-y-1">
                            <label className="block text-sm font-bold text-slate-300 ml-1">Password</label>
                            <div className="relative group">
                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                    <Lock className="h-5 w-5 text-slate-500 group-focus-within:text-amber-500 transition-colors" />
                                </div>
                                <input
                                    type="password"
                                    name="password"
                                    required
                                    value={formData.password}
                                    onChange={handleChange}
                                    className="block w-full pl-11 pr-4 py-3 bg-slate-800/50 border border-white/10 rounded-xl focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 outline-none transition-all text-white placeholder-slate-500"
                                    placeholder="••••••••"
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={isLoading}
                            className="w-full mt-4 flex justify-center py-4 px-4 border border-transparent rounded-xl shadow-lg shadow-amber-900/20 text-sm font-bold text-slate-900 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-amber-500 transition-all disabled:opacity-70 disabled:cursor-not-allowed transform active:scale-[0.98]"
                        >
                            {isLoading ? (
                                <Loader className="animate-spin h-5 w-5" />
                            ) : (
                                <span className="flex items-center gap-2 text-base"> Create Account <ArrowRight size={18} /> </span>
                            )}
                        </button>
                    </form>

                    <div className="mt-6 text-center text-sm text-slate-400">
                        Already have an account?{' '}
                        <Link to="/guest/login" className="font-bold text-amber-500 hover:text-amber-400 transition-colors hover:underline">
                            Sign in
                        </Link>
                    </div>
                </div>
            </div>

            <p className="absolute bottom-4 text-center text-slate-700 text-xs w-full">
                By registering, you agree to our Terms of Service and Privacy Policy.
            </p>
        </div>
    );
};

export default GuestRegister;
