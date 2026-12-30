import React, { useState, useEffect, useCallback } from 'react';
import { getStaff, createStaff, updateStaff, deleteStaff, getPendingApplications, approveApplication, rejectApplication } from '../services/api';
import { useToast } from '../context/ToastContext';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import ConfirmModal from '../components/ui/ConfirmModal';
import { Tabs, TabsList, TabTrigger, TabContent } from '../components/ui/Tabs';
import { PlusCircle, Edit, Trash2, Clock, Search, Mail, Phone, Moon, Sun, Sunrise, User, FileText, Download, UsersRound } from 'lucide-react';

// --- Helper for Shift Icons ---
const ShiftIcon = ({ shift }) => {
    switch (shift) {
        case 'Morning': return <Sunrise size={14} className="mr-1 text-amber-500" />;
        case 'Evening': return <Sun size={14} className="mr-1 text-orange-500" />;
        case 'Night': return <Moon size={14} className="mr-1 text-indigo-400" />;
        default: return <Clock size={14} className="mr-1 text-slate-400" />;
    }
};

// --- Main Component ---
const StaffManagement = () => {
    const { showToast } = useToast();
    const [staff, setStaff] = useState([]);
    const [applications, setApplications] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [currentMember, setCurrentMember] = useState(null);
    const [itemToDelete, setItemToDelete] = useState(null);

    // UI State
    const [activeTab, setActiveTab] = useState('team');
    const [searchTerm, setSearchTerm] = useState('');

    const fetchData = useCallback(async () => {
        try {
            setIsLoading(true);
            const [staffRes, appsRes] = await Promise.all([
                getStaff(),
                getPendingApplications()
            ]);
            setStaff(staffRes.data);
            setApplications(appsRes.data);
            setError(null);
        } catch (err) {
            setError('Failed to fetch data.');
            console.error(err);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // Application Handlers
    const handleApproveApp = async (id) => {
        try {
            await approveApplication(id);
            showToast('Application Approved!', 'success');
            fetchData();
        } catch (err) {
            showToast(err.response?.data?.message || 'Failed to approve', 'error');
        }
    };

    const handleRejectApp = async (id) => {
        try {
            await rejectApplication(id);
            showToast('Application rejected', 'info');
            fetchData();
        } catch (err) {
            showToast('Failed to reject', 'error');
        }
    };

    // Computed Staff List
    const filteredStaff = staff.filter(member =>
        member.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        member.role.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const handleOpenModal = (member = null) => {
        setCurrentMember(member);
        setIsModalOpen(true);
    };

    const handleCloseModal = () => {
        setCurrentMember(null);
        setIsModalOpen(false);
    };

    const handleSave = async (staffData) => {
        try {
            if (currentMember) {
                await updateStaff(currentMember._id, staffData);
            } else {
                await createStaff(staffData);
            }
            fetchData();
            handleCloseModal();
            showToast('Staff member saved successfully', 'success');
        } catch (err) {
            showToast(`Failed to save: ${err.response?.data?.message || err.message}`, 'error');
        }
    };

    const confirmDelete = (member) => {
        setItemToDelete(member);
    };

    const handleDelete = async () => {
        if (!itemToDelete) return;
        try {
            await deleteStaff(itemToDelete._id);
            fetchData();
            showToast('Staff member deleted successfully', 'success');
        } catch (err) {
            showToast('Failed to delete staff member', 'error');
        } finally {
            setItemToDelete(null);
        }
    };

    // Download DPR
    const handleDownloadDPR = () => {
        try {
            const headers = ['Name', 'Role', 'Shift', 'Email', 'Phone', 'Status'];
            const csvRows = [
                headers.join(','),
                ...staff.map(member => [
                    `"${member.name}"`,
                    `"${member.role}"`,
                    `"${member.shift}"`,
                    `"${member.email}"`,
                    `"${member.phone}"`,
                    member.isActive ? 'Active' : 'Inactive'
                ].join(','))
            ];

            const csvContent = csvRows.join('\n');
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            const url = URL.createObjectURL(blob);

            const today = new Date().toISOString().split('T')[0];
            link.setAttribute('href', url);
            link.setAttribute('download', `Staff_DPR_${today}.csv`);
            link.style.visibility = 'hidden';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            showToast('DPR downloaded successfully', 'success');
        } catch (error) {
            showToast('Failed to download DPR', 'error');
            console.error('Download error:', error);
        }
    };

    return (
        <section className="p-4 md:p-8 max-w-[1600px] mx-auto space-y-8 bg-slate-950 min-h-screen">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h2 className="text-3xl md:text-4xl font-bold text-white tracking-tight flex items-center gap-3">
                        <UsersRound className="text-amber-500" size={32} />
                        Staff Management
                    </h2>
                    <p className="text-slate-400 mt-2 text-lg">Manage your team and incoming applications</p>
                </div>
                <div className="flex gap-3">
                    <Button
                        onClick={handleDownloadDPR}
                        icon={Download}
                        className="bg-slate-800 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/10 hover:border-emerald-500/50"
                    >
                        Download DPR
                    </Button>
                    <Button
                        onClick={() => handleOpenModal()}
                        icon={PlusCircle}
                        className="bg-amber-500 text-slate-900 hover:bg-amber-400 font-bold shadow-lg shadow-amber-900/20"
                    >
                        Add Staff Member
                    </Button>
                </div>
            </div>

            <Tabs>
                <TabsList className="w-full md:w-auto self-start bg-slate-900/50 border border-white/5 p-1 rounded-xl">
                    <TabTrigger
                        value="team"
                        activeValue={activeTab}
                        onClick={setActiveTab}
                        className={`px-6 py-2 rounded-lg font-medium transition-all ${activeTab === 'team' ? 'bg-amber-500 text-slate-900 shadow-lg shadow-amber-900/20' : 'text-slate-400 hover:text-white'}`}
                    >
                        My Team ({staff.length})
                    </TabTrigger>
                    <TabTrigger
                        value="applications"
                        activeValue={activeTab}
                        onClick={setActiveTab}
                        className={`px-6 py-2 rounded-lg font-medium transition-all flex items-center gap-2 ${activeTab === 'applications' ? 'bg-amber-500 text-slate-900 shadow-lg shadow-amber-900/20' : 'text-slate-400 hover:text-white'}`}
                    >
                        Applications
                        {applications.length > 0 && (
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${activeTab === 'applications' ? 'bg-slate-900 text-amber-500' : 'bg-red-500 text-white'}`}>
                                {applications.length}
                            </span>
                        )}
                    </TabTrigger>
                </TabsList>

                <TabContent value="team" activeValue={activeTab}>
                    {/* Search Bar */}
                    <div className="relative mb-8">
                        <div className="absolute inset-0 bg-gradient-to-r from-amber-500/10 to-transparent blur-xl opacity-50 rounded-2xl" />
                        <div className="relative bg-slate-900/80 backdrop-blur-md rounded-2xl border border-white/10 shadow-xl overflow-hidden">
                            <Search className="absolute left-5 top-1/2 transform -translate-y-1/2 text-slate-500" size={20} />
                            <input
                                type="text"
                                placeholder="Search staff by name or role..."
                                className="w-full pl-14 pr-14 py-4 bg-transparent text-lg font-medium text-white placeholder-slate-500 focus:outline-none"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                    </div>

                    {/* Grid View */}
                    {isLoading ? (
                        <div className="text-center py-20 text-slate-500">Loading staff directory...</div>
                    ) : error ? (
                        <div className="text-center py-20 text-red-500">{error}</div>
                    ) : filteredStaff.length === 0 ? (
                        <div className="text-center py-20 bg-slate-900/50 rounded-2xl border border-dashed border-white/10">
                            <User className="mx-auto h-12 w-12 text-slate-600 mb-4" />
                            <p className="text-slate-400">No staff members found matching "{searchTerm}".</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {filteredStaff.map(member => (
                                <div key={member._id} className="bg-slate-900/50 backdrop-blur-md rounded-2xl border border-white/5 p-6 flex flex-col group hover:border-amber-500/30 hover:shadow-2xl hover:shadow-amber-900/10 transition-all duration-300">
                                    <div className="flex justify-between items-start mb-4">
                                        <div className="flex items-center gap-4">
                                            <div className="w-14 h-14 rounded-full bg-slate-800 border border-white/10 flex items-center justify-center text-amber-500 font-bold text-xl shadow-lg">
                                                {member.name.charAt(0)}
                                            </div>
                                            <div>
                                                <h3 className="font-bold text-white text-lg leading-tight group-hover:text-amber-500 transition-colors">{member.name}</h3>
                                                <span className="inline-flex items-center text-xs font-bold text-slate-400 bg-slate-800/50 px-2.5 py-1 rounded-lg mt-1 border border-white/5">
                                                    {member.role}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="opacity-0 group-hover:opacity-100 transition-opacity flex gap-2">
                                            <button onClick={() => handleOpenModal(member)} className="p-2 text-slate-400 hover:text-amber-500 hover:bg-slate-800 rounded-lg transition-colors">
                                                <Edit size={16} />
                                            </button>
                                            <button onClick={() => confirmDelete(member)} className="p-2 text-slate-400 hover:text-red-500 hover:bg-slate-800 rounded-lg transition-colors">
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    </div>

                                    <div className="space-y-3 mb-6 text-sm text-slate-400 flex-grow">
                                        <div className="flex items-center p-2 rounded-lg bg-slate-800/30">
                                            <ShiftIcon shift={member.shift} />
                                            <span className="ml-2 font-medium">{member.shift} Shift</span>
                                        </div>
                                        <div className="flex items-center p-2 rounded-lg bg-slate-800/30">
                                            <Phone size={14} className="mr-3 opacity-50" />
                                            <span className="font-medium">{member.phone}</span>
                                        </div>
                                        {member.email && (
                                            <div className="flex items-center p-2 rounded-lg bg-slate-800/30 truncate">
                                                <Mail size={14} className="mr-3 opacity-50 flex-shrink-0" />
                                                <span className="truncate font-medium" title={member.email}>{member.email}</span>
                                            </div>
                                        )}
                                    </div>

                                    <div className="pt-4 border-t border-white/5 flex justify-between items-center">
                                        <span className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${member.isActive ? 'text-emerald-400' : 'text-slate-500'}`}>
                                            <span className={`w-2 h-2 rounded-full ${member.isActive ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.5)]' : 'bg-slate-500'}`} />
                                            {member.isActive ? 'Active' : 'Inactive'}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </TabContent>

                <TabContent value="applications" activeValue={activeTab}>
                    <PendingApplicationsList
                        applications={applications}
                        onApprove={handleApproveApp}
                        onReject={handleRejectApp}
                    />
                </TabContent>
            </Tabs>

            <StaffModal
                isOpen={isModalOpen}
                onClose={handleCloseModal}
                onSave={handleSave}
                member={currentMember}
            />

            <ConfirmModal
                isOpen={!!itemToDelete}
                onClose={() => setItemToDelete(null)}
                onConfirm={handleDelete}
                title="Delete Staff Member"
                message={`Are you sure you want to delete ${itemToDelete?.name}? This action cannot be undone.`}
                confirmText="Delete Staff"
            />
        </section>
    );
};

// --- Subcomponent: Pending Applications ---
const PendingApplicationsList = ({ applications, onApprove, onReject }) => {
    if (!applications || applications.length === 0) return (
        <div className="text-center py-20 bg-slate-900/50 rounded-2xl border border-dashed border-white/10">
            <div className="bg-slate-800 p-4 rounded-full inline-flex mb-4 shadow-inner">
                <Clock className="h-8 w-8 text-slate-500" />
            </div>
            <h3 className="text-lg font-bold text-white">No Pending Applications</h3>
            <p className="text-slate-400 mt-1">New job applications will appear here.</p>
        </div>
    );

    return (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {applications.map(app => (
                <div key={app._id} className="bg-slate-900/50 rounded-2xl border border-white/5 p-6 shadow-lg relative overflow-hidden group hover:border-amber-500/30 transition-all">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl from-amber-500/10 to-transparent -mr-8 -mt-8 rounded-full blur-xl" />

                    <div className="flex justify-between items-start mb-4 relative">
                        <div>
                            <h4 className="font-bold text-white text-lg">{app.name}</h4>
                            <p className="text-sm text-amber-500 font-bold">{app.position}</p>
                        </div>
                        <span className="bg-slate-800 text-slate-300 text-xs px-2.5 py-1 rounded-lg font-bold border border-white/10">
                            {app.experience}
                        </span>
                    </div>

                    <div className="text-sm text-slate-400 space-y-3 mb-6 relative">
                        <div className="flex items-center gap-3 p-2 rounded-lg bg-slate-800/30">
                            <Mail size={14} className="text-slate-500" />
                            <span className="truncate font-medium">{app.email}</span>
                        </div>
                        <div className="flex items-center gap-3 p-2 rounded-lg bg-slate-800/30">
                            <Phone size={14} className="text-slate-500" />
                            <span className="font-medium">{app.phone}</span>
                        </div>
                        {app.resumePath && (
                            <a href={`http://localhost:3001/${app.resumePath}`} target="_blank" rel="noopener noreferrer" className="text-amber-500 hover:text-amber-400 text-xs font-bold flex items-center gap-2 mt-2 ml-1">
                                <FileText size={14} /> View Resume
                            </a>
                        )}
                        {app.documentPath && (
                            <a href={`http://localhost:3001/${app.documentPath}`} target="_blank" rel="noopener noreferrer" className="text-indigo-500 hover:text-indigo-400 text-xs font-bold flex items-center gap-2 mt-2 ml-1">
                                <FileText size={14} /> View Gov ID
                            </a>
                        )}
                    </div>

                    <div className="grid grid-cols-2 gap-3 relative">
                        <button
                            onClick={() => onReject(app._id)}
                            className="px-4 py-2.5 rounded-xl border border-white/10 text-slate-400 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/50 transition-all text-sm font-bold"
                        >
                            Reject
                        </button>
                        <button
                            onClick={() => onApprove(app._id)}
                            className="px-4 py-2.5 rounded-xl bg-amber-500 text-slate-900 hover:bg-amber-400 transition-colors text-sm font-bold shadow-lg shadow-amber-900/20"
                        >
                            Approve
                        </button>
                    </div>
                </div>
            ))}
        </div>
    );
};

// Modal Component for Add/Edit
const StaffModal = ({ isOpen, onClose, onSave, member }) => {
    const [formData, setFormData] = useState({
        name: '',
        role: 'Waiter',
        phone: '',
        email: '',
        shift: 'Morning',
        isActive: true
    });

    useEffect(() => {
        if (member) {
            setFormData({
                name: member.name || '',
                role: member.role || 'Waiter',
                phone: member.phone || '',
                email: member.email || '',
                shift: member.shift || 'Morning',
                isActive: member.isActive !== undefined ? member.isActive : true
            });
        } else {
            setFormData({ name: '', role: 'Waiter', phone: '', email: '', shift: 'Morning', isActive: true });
        }
    }, [member, isOpen]);

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        onSave(formData);
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={member ? 'Edit Staff Member' : 'Add New Staff Member'}>
            <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-4">
                    <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Full Name</label>
                        <input name="name" value={formData.name} onChange={handleChange} placeholder="e.g. John Doe" className="w-full px-4 py-3 bg-slate-800/50 border border-white/10 rounded-xl text-white placeholder-slate-500 focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/50 outline-none transition-all" required />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Phone</label>
                            <input name="phone" value={formData.phone} onChange={handleChange} placeholder="+91 98765 43210" className="w-full px-4 py-3 bg-slate-800/50 border border-white/10 rounded-xl text-white placeholder-slate-500 focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/50 outline-none transition-all" required />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Email</label>
                            <input type="email" name="email" value={formData.email} onChange={handleChange} placeholder="Optional" className="w-full px-4 py-3 bg-slate-800/50 border border-white/10 rounded-xl text-white placeholder-slate-500 focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/50 outline-none transition-all" />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Role</label>
                            <div className="relative">
                                <select name="role" value={formData.role} onChange={handleChange} className="w-full px-4 py-3 bg-slate-800/50 border border-white/10 rounded-xl text-white focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/50 outline-none transition-all appearance-none cursor-pointer">
                                    {['Manager', 'Chef', 'Waiter', 'Bartender', 'Host'].map(r => <option key={r} value={r} className="bg-slate-900">{r}</option>)}
                                </select>
                                <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">▼</div>
                            </div>
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Shift</label>
                            <div className="relative">
                                <select name="shift" value={formData.shift} onChange={handleChange} className="w-full px-4 py-3 bg-slate-800/50 border border-white/10 rounded-xl text-white focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/50 outline-none transition-all appearance-none cursor-pointer">
                                    {['Morning', 'Evening', 'Night'].map(s => <option key={s} value={s} className="bg-slate-900">{s}</option>)}
                                </select>
                                <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">▼</div>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center pt-2">
                        <label className="flex items-center cursor-pointer relative group">
                            <input type="checkbox" id="isActive" name="isActive" checked={formData.isActive} onChange={handleChange} className="sr-only peer" />
                            <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none ring-offset-slate-900 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                            <span className="ml-3 text-sm font-bold text-slate-400 group-hover:text-white transition-colors">Active Employee</span>
                        </label>
                    </div>
                </div>

                <div className="flex justify-end gap-3 pt-6 border-t border-white/10 mt-6">
                    <Button type="button" className="bg-slate-800 text-slate-300 border border-white/10 hover:bg-slate-700" onClick={onClose}>Cancel</Button>
                    <Button type="submit" className="bg-amber-500 text-slate-900 hover:bg-amber-400 font-bold shadow-lg shadow-amber-900/20">Save Staff Member</Button>
                </div>
            </form>
        </Modal>
    );
};

export default StaffManagement;
