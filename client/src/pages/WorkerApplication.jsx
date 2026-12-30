import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { applyForJob } from '../services/api';
import { Send, Upload, FileText, CheckCircle, ChevronLeft, ArrowRight, Loader } from 'lucide-react';

const WorkerApplication = () => {
    const navigate = useNavigate();
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        phone: '',
        position: 'Waiter',
        experience: '',
    });
    const [resume, setResume] = useState(null);
    const [govId, setGovId] = useState(null);
    const [submitted, setSubmitted] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleChange = (e) => {
        const { name, value } = e.target;
        if (name === 'phone') {
            // Only allow digits and max 10 characters
            const numericValue = value.replace(/\D/g, '').slice(0, 10);
            setFormData({ ...formData, [name]: numericValue });
        } else {
            setFormData({ ...formData, [name]: value });
        }
    };

    const handleFileChange = (e, fileType) => {
        if (e.target.files[0]) {
            if (fileType === 'resume') setResume(e.target.files[0]);
            else setGovId(e.target.files[0]);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        const data = new FormData();
        Object.keys(formData).forEach(key => data.append(key, formData[key]));
        if (resume) data.append('resume', resume);
        if (govId) data.append('governmentId', govId);

        try {
            await applyForJob(data);
            setSubmitted(true);
        } catch (err) {
            setError(err.response?.data?.message || 'Application failed. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    if (submitted) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen bg-slate-950 text-center p-6 relative overflow-hidden">
                {/* Ambient Background */}
                <div className="fixed inset-0 z-0 pointer-events-none">
                    <div className="absolute top-[20%] left-[30%] w-[40%] h-[40%] bg-green-500/10 rounded-full blur-[120px] animate-blob"></div>
                </div>

                <div className="relative z-10 max-w-md w-full bg-slate-900/50 backdrop-blur-xl p-8 rounded-3xl border border-white/10 shadow-2xl">
                    <div className="w-24 h-24 bg-green-500/10 text-green-500 rounded-full flex items-center justify-center mb-6 mx-auto border border-green-500/20 shadow-lg shadow-green-900/20 animate-bounce">
                        <CheckCircle size={48} />
                    </div>
                    <h2 className="text-3xl font-bold text-white mb-3">Application Under Review</h2>
                    <p className="text-slate-400 mb-8 leading-relaxed">
                        Your application is under review and you will soon receive a mail regarding it. Thank you for your interest in joining our team.
                    </p>
                    <Link to="/" className="inline-flex w-full justify-center px-6 py-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold transition-all shadow-lg hover:shadow-indigo-500/25">
                        Back to Home
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-950 py-12 px-4 md:px-6 relative overflow-hidden">
            {/* Ambient Background */}
            <div className="fixed inset-0 z-0 pointer-events-none">
                <div className="absolute top-0 right-0 w-[50%] h-[50%] bg-indigo-600/5 rounded-full blur-[120px]"></div>
                <div className="absolute bottom-0 left-0 w-[50%] h-[50%] bg-purple-600/5 rounded-full blur-[120px]"></div>
            </div>

            <div className="max-w-3xl mx-auto relative z-10">
                <Link to="/" className="inline-flex items-center text-slate-400 hover:text-white mb-6 transition-colors font-medium">
                    <ChevronLeft size={20} className="mr-1" /> Back to Home
                </Link>

                <div className="bg-slate-900/50 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/10 overflow-hidden">
                    <div className="bg-gradient-to-r from-indigo-700 to-purple-800 p-8 md:p-10 text-white relative overflow-hidden">
                        <div className="absolute inset-0 bg-black/10"></div>
                        <div className="relative z-10">
                            <h2 className="text-3xl font-bold mb-2">Join Our Team</h2>
                            <p className="text-indigo-100/90 text-lg">Submit your application to become part of our culinary excellence.</p>
                        </div>
                    </div>

                    <div className="p-8 md:p-10">
                        {error && (
                            <div className="bg-red-500/10 text-red-400 p-4 rounded-xl mb-8 text-sm border border-red-500/20 flex items-start gap-3">
                                <span className="text-lg mt-0.5">⚠️</span>
                                <span>{error}</span>
                            </div>
                        )}

                        <form onSubmit={handleSubmit} className="space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-2">
                                    <label className="text-sm font-bold text-slate-300 ml-1">Full Name</label>
                                    <input
                                        type="text"
                                        name="name"
                                        value={formData.name}
                                        onChange={handleChange}
                                        required
                                        className="w-full bg-slate-800/50 border border-white/10 rounded-xl px-4 py-3.5 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all placeholder-slate-600"
                                        placeholder="John Doe"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-sm font-bold text-slate-300 ml-1">Phone Number</label>
                                    <input
                                        type="tel"
                                        name="phone"
                                        value={formData.phone}
                                        onChange={handleChange}
                                        required
                                        className="w-full bg-slate-800/50 border border-white/10 rounded-xl px-4 py-3.5 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all placeholder-slate-600"
                                        placeholder="1234567890"
                                        maxLength={10}
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-bold text-slate-300 ml-1">Email Address</label>
                                <input
                                    type="email"
                                    name="email"
                                    value={formData.email}
                                    onChange={handleChange}
                                    required
                                    className="w-full bg-slate-800/50 border border-white/10 rounded-xl px-4 py-3.5 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all placeholder-slate-600"
                                    placeholder="john@example.com"
                                />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-2">
                                    <label className="text-sm font-bold text-slate-300 ml-1">Position Applied For</label>
                                    <div className="relative">
                                        <select
                                            name="position"
                                            value={formData.position}
                                            onChange={handleChange}
                                            className="w-full bg-slate-800/50 border border-white/10 rounded-xl px-4 py-3.5 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all appearance-none cursor-pointer"
                                        >
                                            <option className="bg-slate-900 text-white">Waiter</option>
                                            <option className="bg-slate-900 text-white">Chef</option>
                                            <option className="bg-slate-900 text-white">Bartender</option>
                                            <option className="bg-slate-900 text-white">Manager</option>
                                            <option className="bg-slate-900 text-white">Cleaner</option>
                                            <option className="bg-slate-900 text-white">Kitchen Porter</option>
                                            <option className="bg-slate-900 text-white">Host</option>
                                        </select>
                                        <div className="absolute inset-y-0 right-0 flex items-center px-4 pointer-events-none text-slate-400">
                                            <svg className="w-4 h-4 fill-current" viewBox="0 0 20 20"><path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" fillRule="evenodd"></path></svg>
                                        </div>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-sm font-bold text-slate-300 ml-1">Experience</label>
                                    <input
                                        type="text"
                                        name="experience"
                                        value={formData.experience}
                                        onChange={handleChange}
                                        className="w-full bg-slate-800/50 border border-white/10 rounded-xl px-4 py-3.5 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-all placeholder-slate-600"
                                        placeholder="e.g. 2 years as head chef"
                                    />
                                </div>
                            </div>

                            {/* File Uploads */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
                                <div className="space-y-2">
                                    <label className="text-sm font-bold text-slate-300 flex items-center gap-2 ml-1">
                                        <FileText size={16} className="text-indigo-400" /> Resume <span className="text-red-500">*</span>
                                    </label>
                                    <label className="flex flex-col items-center justify-center w-full h-32 border border-white/10 border-dashed rounded-xl cursor-pointer bg-slate-800/30 hover:bg-slate-800/50 hover:border-indigo-500/50 transition-all group">
                                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                            {resume ? (
                                                <>
                                                    <CheckCircle className="w-8 h-8 text-green-500 mb-2" />
                                                    <p className="text-xs text-green-400 font-bold">{resume.name}</p>
                                                </>
                                            ) : (
                                                <>
                                                    <Upload className="w-8 h-8 text-slate-500 group-hover:text-indigo-400 mb-2 transition-colors" />
                                                    <p className="text-xs text-slate-400 group-hover:text-slate-300">Click to upload PDF/Doc</p>
                                                </>
                                            )}
                                        </div>
                                        <input type="file" className="hidden" onChange={(e) => handleFileChange(e, 'resume')} accept=".pdf,.doc,.docx" required />
                                    </label>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-sm font-bold text-slate-300 flex items-center gap-2 ml-1">
                                        <FileText size={16} className="text-purple-400" /> Gov ID <span className="text-red-500">*</span>
                                    </label>
                                    <label className="flex flex-col items-center justify-center w-full h-32 border border-white/10 border-dashed rounded-xl cursor-pointer bg-slate-800/30 hover:bg-slate-800/50 hover:border-purple-500/50 transition-all group">
                                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                            {govId ? (
                                                <>
                                                    <CheckCircle className="w-8 h-8 text-green-500 mb-2" />
                                                    <p className="text-xs text-green-400 font-bold">{govId.name}</p>
                                                </>
                                            ) : (
                                                <>
                                                    <Upload className="w-8 h-8 text-slate-500 group-hover:text-purple-400 mb-2 transition-colors" />
                                                    <p className="text-xs text-slate-400 group-hover:text-slate-300">Click to upload Image/PDF</p>
                                                </>
                                            )}
                                        </div>
                                        <input type="file" className="hidden" onChange={(e) => handleFileChange(e, 'govId')} accept="image/*,.pdf" required />
                                    </label>
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full mt-6 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white py-4 rounded-xl font-bold shadow-lg shadow-indigo-900/20 transform hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed text-lg"
                            >
                                {loading ? (
                                    <><Loader className="animate-spin" size={20} /> Submitting...</>
                                ) : (
                                    <><Send size={20} /> Submit Application</>
                                )}
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default WorkerApplication;
