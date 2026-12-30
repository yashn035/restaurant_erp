import React, { useState } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { guestLogin, workerLogin } from '../services/api';
import { useToast } from '../context/ToastContext';
import { Lock, Mail, ArrowRight, Loader, ChefHat } from 'lucide-react';
import logo from '../assets/logo_dark.png';

const GuestLogin = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { showToast } = useToast();
    const [formData, setFormData] = useState({
        email: '',
        password: ''
    });
    const [isLoading, setIsLoading] = useState(false);

    // Check if we have a redirect email from state (e.g. after registration)
    React.useEffect(() => {
        if (location.state?.email) {
            setFormData(prev => ({ ...prev, email: location.state.email }));
        }
    }, [location.state]);

    // Clear form on unmount (logout)
    React.useEffect(() => {
        return () => {
            setFormData({ email: '', password: '' });
        };
    }, []);

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        // Prevent default form submission just in case
        if (e && e.preventDefault) e.preventDefault();

        setIsLoading(true);

        try {
            // Check if it's a staff email and login directly
            if (formData.email.endsWith('@restauranterp.com')) {
                const response = await workerLogin({ email: formData.email, password: formData.password });
                
                localStorage.setItem('workerToken', response.data.token);
                localStorage.setItem('workerUser', JSON.stringify(response.data.user));
                
                // Clear any guest session
                localStorage.removeItem('guestToken');
                localStorage.removeItem('guestUser');

                // Clear form after successful login
                setFormData({ email: '', password: '' });

                if (response.data.user.role === 'Manager') {
                    showToast('Welcome to Manager Dashboard', 'success');
                    navigate('/admin');
                } else {
                    showToast('Welcome to Staff Portal', 'success');
                    navigate('/worker/dashboard');
                }
                return;
            }

            const response = await guestLogin({ email: formData.email, password: formData.password });

            localStorage.setItem('guestToken', response.data.token);
            localStorage.setItem('guestUser', JSON.stringify(response.data.user));
            // Clear any worker session
            localStorage.removeItem('workerToken');
            localStorage.removeItem('workerUser');

            // Clear form after successful login
            setFormData({ email: '', password: '' });

            if (response.data.user.role === 'Manager') {
                showToast('Welcome to Manager Dashboard', 'success');
                navigate('/admin');
            } else {
                showToast('Welcome back!', 'success');
                navigate('/'); // Redirect to landing page
            }
        } catch (err) {
            console.error("Login error:", err);
            showToast(err.response?.data?.message || 'Authentication failed. Please check your connection.', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 relative overflow-hidden">
            {/* Ambient Background */}
            <div className="fixed inset-0 z-0 pointer-events-none">
                <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-amber-500/10 rounded-full blur-[120px] animate-blob"></div>
                <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] bg-indigo-500/10 rounded-full blur-[120px] animate-blob animation-delay-2000"></div>
            </div>

            <div className="relative z-10 w-full max-w-md">
                <div className="text-center mb-10">
                    <Link to="/" className="inline-flex items-center justify-center w-36 h-36 mb-6 group hover:scale-105 transition-transform">
                        <img src={logo} alt="Epicurean Logo" className="w-full h-full object-contain drop-shadow-2xl" />
                    </Link>
                    <h2 className="text-4xl font-bold text-white mb-3 tracking-tight font-serif">Welcome Back</h2>
                    <p className="text-slate-400 text-lg">Sign in to continue your culinary journey</p>
                </div>

                <div className="bg-slate-900/50 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/10 p-8 md:p-10 relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600"></div>

                    <form className="space-y-6" autoComplete="off">
                        <div>
                            <label className="block text-sm font-bold text-slate-300 mb-2 ml-1">Email address</label>
                            <div className="relative group">
                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                    <Mail className="h-5 w-5 text-slate-500 group-focus-within:text-amber-500 transition-colors" />
                                </div>
                                <input
                                    name="email"
                                    type="email"
                                    required
                                    value={formData.email}
                                    onChange={handleChange}
                                    className="block w-full pl-11 pr-4 py-3.5 bg-slate-800/50 border border-white/10 rounded-xl focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 outline-none transition-all text-white placeholder-slate-500"
                                    placeholder="you@example.com"
                                    autoComplete="off"
                                />
                            </div>
                        </div>

                        <div>
                            <div className="flex justify-between items-center mb-2 ml-1">
                                <label className="block text-sm font-bold text-slate-300">Password</label>
                                <Link to="/guest/forgot-password" className="text-xs font-medium text-amber-500 hover:text-amber-400">Forgot password?</Link>
                            </div>
                            <div className="relative group">
                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                    <Lock className="h-5 w-5 text-slate-500 group-focus-within:text-amber-500 transition-colors" />
                                </div>
                                <input
                                    name="password"
                                    type="password"
                                    required
                                    value={formData.password}
                                    onChange={handleChange}
                                    className="block w-full pl-11 pr-4 py-3.5 bg-slate-800/50 border border-white/10 rounded-xl focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 outline-none transition-all text-white placeholder-slate-500"
                                    placeholder="••••••••"
                                    autoComplete="new-password"
                                />
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={handleSubmit}
                            disabled={isLoading}
                            className="w-full flex justify-center py-4 px-4 border border-transparent rounded-xl shadow-lg shadow-amber-900/20 text-sm font-bold text-slate-900 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-amber-500 transition-all disabled:opacity-70 disabled:cursor-not-allowed transform active:scale-[0.98]"
                        >
                            {isLoading ? (
                                <Loader className="animate-spin h-5 w-5" />
                            ) : (
                                <span className="flex items-center gap-2 text-base"> Sign in <ArrowRight size={18} /> </span>
                            )}
                        </button>
                    </form>

                    <div className="mt-8 text-center">
                        <div className="relative py-4">
                            <div className="absolute inset-0 flex items-center">
                                <div className="w-full border-t border-white/10"></div>
                            </div>
                            <div className="relative flex justify-center text-sm">
                                <span className="px-4 bg-transparent text-slate-500 backdrop-blur-xl rounded-full">New to our restaurant?</span>
                            </div>
                        </div>
                        <Link to="/guest/register" className="inline-block font-bold text-amber-500 hover:text-amber-400 transition-colors mt-2 text-lg hover:underline decoration-2 underline-offset-4">
                            Create an account
                        </Link>
                    </div>
                </div>

                <p className="text-center text-slate-600 text-sm mt-8">
                    &copy; {new Date().getFullYear()} Restaurant ERP. All rights reserved.
                </p>
            </div>
        </div>
    );
};

export default GuestLogin;
