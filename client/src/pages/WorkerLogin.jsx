import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { workerLogin } from '../services/api';
import { useToast } from '../context/ToastContext';
import { User, Lock, ArrowRight, Briefcase } from 'lucide-react';

const WorkerLogin = () => {
    const location = useLocation();
    const { showToast } = useToast();
    const navigate = useNavigate();
    const [email, setEmail] = useState(location.state?.email || '');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');

    console.log('WorkerLogin component rendered');

    // Clear form on unmount (logout)
    useEffect(() => {
        return () => {
            setEmail('');
            setPassword('');
        };
    }, []);

    const handleLogin = async (e) => {
        e.preventDefault();
        console.log('WorkerLogin: Submit button clicked', { email, password });

        // Domain Enforcement
        if (!email.toLowerCase().endsWith('@restauranterp.com')) {
            showToast('Access Restricted: This portal is for @restauranterp.com accounts only. Redirecting you to the Guest page...', 'warning', 3000);
            setTimeout(() => {
                navigate('/');
            }, 1000);
            return;
        }

        try {
            const response = await workerLogin({ email, password });
            localStorage.setItem('workerToken', response.data.token);
            localStorage.setItem('workerUser', JSON.stringify(response.data.user));
            // Clear any guest session
            localStorage.removeItem('guestToken');
            localStorage.removeItem('guestUser');

            // Clear form after successful login
            setEmail('');
            setPassword('');

            if (response.data.user.role === 'Manager') {
                navigate('/admin');
            } else {
                navigate('/worker/dashboard');
            }
        } catch (err) {
            setError('Invalid credentials');
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center relative overflow-hidden">
            {/* Ambient Background */}
            <div className="fixed inset-0 z-0 pointer-events-none">
                <div className="absolute top-[10%] left-[20%] w-[40%] h-[40%] bg-indigo-600/10 rounded-full blur-[120px] animate-blob"></div>
                <div className="absolute bottom-[10%] right-[20%] w-[40%] h-[40%] bg-purple-600/10 rounded-full blur-[120px] animate-blob animation-delay-4000"></div>
            </div>

            <div className="w-full max-w-md bg-slate-900/50 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/10 overflow-hidden transform transition-all hover:scale-[1.01] duration-300 relative z-10">
                <div className="bg-gradient-to-r from-indigo-700 to-purple-800 p-10 text-center relative overflow-hidden">
                    <div className="absolute inset-0 bg-white/5 opacity-20"></div>
                    {/* Decorative circles */}
                    <div className="absolute -top-10 -right-10 w-32 h-32 bg-white/10 rounded-full blur-2xl"></div>
                    <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-white/10 rounded-full blur-2xl"></div>

                    <div className="relative z-10">
                        <div className="w-20 h-20 bg-white/10 backdrop-blur-md rounded-2xl mx-auto flex items-center justify-center mb-4 text-white shadow-xl border border-white/20">
                            <User size={36} />
                        </div>
                        <h2 className="text-3xl font-bold text-white mb-2 tracking-tight">Staff Portal</h2>
                        <p className="text-indigo-100/80 font-medium">Secure Access for Employees</p>
                    </div>
                </div>

                <div className="p-8 md:p-10">
                    {error && (
                        <div className="bg-red-500/10 text-red-400 p-4 rounded-xl mb-6 text-sm border border-red-500/20 flex items-center gap-3 animate-pulse">
                            <span className="text-lg">⚠️</span> {error}
                        </div>
                    )}
                    <form onSubmit={handleLogin} className="space-y-6" autoComplete="off">
                        <div className="space-y-2">
                            <label className="text-sm font-bold text-slate-300 ml-1">Email Address</label>
                            <div className="relative group">
                                <User className="absolute left-4 top-3.5 text-slate-500 w-5 h-5 group-focus-within:text-indigo-500 transition-colors" />
                                <input
                                    type="email"
                                    className="w-full bg-slate-800/50 border border-white/10 rounded-xl py-3.5 pl-11 pr-4 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all placeholder-slate-500"
                                    placeholder="details@restauranterp.com"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    autoComplete="off"
                                    required
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-sm font-bold text-slate-300 ml-1">Password</label>
                            <div className="relative group">
                                <Lock className="absolute left-4 top-3.5 text-slate-500 w-5 h-5 group-focus-within:text-indigo-500 transition-colors" />
                                <input
                                    type="password"
                                    className="w-full bg-slate-800/50 border border-white/10 rounded-xl py-3.5 pl-11 pr-4 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all placeholder-slate-500"
                                    placeholder="••••••••"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    autoComplete="new-password"
                                    required
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white py-4 rounded-xl font-bold shadow-lg shadow-indigo-900/20 transform hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2 active:scale-95"
                        >
                            Sign In <ArrowRight size={20} />
                        </button>
                    </form>


                </div>
            </div>

            <div className="relative z-10 mt-8 text-center text-slate-500 text-xs">
                Restricted Access • Authorized Personnel Only
            </div>
        </div>
    );
};

export default WorkerLogin;
