import { useState, useEffect } from 'react';
import { useWeb3 } from '../contexts/Web3Context';
import api, { setWalletHeader } from '../utils/api';
import RequestsTab from '../components/RequestsTab';
import {
    Users,
    UserPlus,
    Shield,
    Activity,
    Mail,
    Award,
    CheckCircle,
    AlertCircle,
    Plus,
    Search,
    MoreVertical,
    Settings,
    UserCheck,
    Clock,
    ClipboardList,
    Building
} from 'lucide-react';

const HospitalAdminDashboard = () => {
    const { account } = useWeb3();
    const [activeTab, setActiveTab] = useState('overview');
    const [loading, setLoading] = useState(false);
    const [fetching, setFetching] = useState(true);
    const [message, setMessage] = useState({ type: '', text: '' });

    // Data States
    const [doctors, setDoctors] = useState([]);
    const [assistants, setAssistants] = useState([]);
    const [stats, setStats] = useState({ doctors: 0, assistants: 0, pending: 0 });

    // Form States
    const [showDoctorModal, setShowDoctorModal] = useState(false);
    const [showAssistantModal, setShowAssistantModal] = useState(false);

    const [doctorForm, setDoctorForm] = useState({
        name: '', email: '', specialization: '', license: '', assistantId: ''
    });
    const [assistantForm, setAssistantForm] = useState({
        name: '', email: '', department: ''
    });

    useEffect(() => {
        if (account) {
            setWalletHeader(account);
            fetchStaff();
        }
    }, [account]);

    const fetchStaff = async () => {
        setFetching(true);
        try {
            const response = await api.get('/hospitals/staff');

            const { doctors, assistants } = response.data;
            setDoctors(doctors || []);
            setAssistants(assistants || []);

            setStats({
                doctors: (doctors || []).length,
                assistants: (assistants || []).length,
                pending: (doctors || []).filter(d => d.status === 'PENDING').length +
                    (assistants || []).filter(a => a.status === 'PENDING').length
            });
        } catch (err) {
            console.error("Error fetching staff:", err);
            // No mock data — show empty state
            setDoctors([]);
            setAssistants([]);
            setStats({ doctors: 0, assistants: 0, pending: 0 });
        } finally {
            setFetching(false);
        }
    };

    const handleInviteDoctor = async (e) => {
        e.preventDefault();
        setLoading(true);
        setMessage({ type: '', text: '' });

        try {
            await api.post('/doctors/invite', {
                ...doctorForm,
                licenseNumber: doctorForm.license,
            });

            setMessage({ type: 'success', text: `Invitation sent to ${doctorForm.email}` });
            setShowDoctorModal(false);
            setDoctorForm({ name: '', email: '', specialization: '', license: '', assistantId: '' });
            fetchStaff();
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to send invitation' });
        } finally {
            setLoading(false);
        }
    };

    const handleInviteAssistant = async (e) => {
        e.preventDefault();
        setLoading(true);
        setMessage({ type: '', text: '' });

        try {
            await api.post('/hospitals/invite-assistant', {
                ...assistantForm,
            });

            setMessage({ type: 'success', text: `Invitation sent to ${assistantForm.email}` });
            setShowAssistantModal(false);
            setAssistantForm({ name: '', email: '', department: '' });
            fetchStaff();
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to send invitation' });
        } finally {
            setLoading(false);
        }
    };

    const assignAssistantToDoctor = async (doctorId, assistantId) => {
        try {
            await api.patch('/hospitals/assign-assistant', {
                doctorId,
                assistantId
            });
            fetchStaff();
            setMessage({ type: 'success', text: 'Assistant assigned successfully' });
        } catch (err) {
            setMessage({ type: 'error', text: 'Failed to assign assistant' });
        }
    };

    return (
        <div className="min-h-screen bg-slate-50/50 pt-24 pb-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-7xl mx-auto">
                {/* Header */}
                <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div>
                        <h1 className="text-3xl font-black text-slate-900 tracking-tight">Hospital Admin Console</h1>
                        <p className="text-slate-500 font-medium flex items-center gap-2 mt-1">
                            <Building size={18} className="text-indigo-600" />
                            Manage your medical staff and facility data
                        </p>
                    </div>

                    <div className="flex bg-white dark:bg-gray-800 p-1 rounded-2xl shadow-sm border border-slate-200 dark:border-gray-700">
                        {['overview', 'doctors', 'assistants', 'requests'].map((tab) => (
                            <button
                                key={tab}
                                onClick={() => setActiveTab(tab)}
                                className={`px-6 py-2 rounded-xl font-bold transition-all capitalize ${activeTab === tab
                                    ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-100'
                                    : 'text-slate-500 dark:text-gray-300 hover:bg-slate-50 dark:hover:bg-gray-700'}`}
                            >
                                {tab === 'requests' ? 'Join Requests' : tab}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Status Messages */}
                {message.text && (
                    <div className={`mb-6 p-4 rounded-xl flex items-center gap-3 animate-slide-up border ${message.type === 'error' ? 'bg-red-50 text-red-700 border-red-100' : 'bg-emerald-50 text-emerald-700 border-emerald-100'
                        }`}>
                        {message.type === 'error' ? <AlertCircle size={20} /> : <CheckCircle size={20} />}
                        <p className="font-semibold">{message.text}</p>
                    </div>
                )}

                {/* Dashboard Content */}
                {activeTab === 'overview' && (
                    <div className="space-y-8 fade-in">
                        {/* Summary Cards */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <div className="bg-white dark:bg-gray-800 p-6 rounded-3xl border border-slate-200 dark:border-gray-700 shadow-sm hover:shadow-md transition-shadow">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="p-3 bg-indigo-50 text-indigo-600 rounded-2xl">
                                        <Award size={24} />
                                    </div>
                                    <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full">+12%</span>
                                </div>
                                <h3 className="text-slate-500 dark:text-gray-400 font-bold text-sm uppercase tracking-wider">Total Doctors</h3>
                                <p className="text-4xl font-black text-slate-900 dark:text-gray-100 mt-1">{stats.doctors}</p>
                            </div>
                            <div className="bg-white dark:bg-gray-800 p-6 rounded-3xl border border-slate-200 dark:border-gray-700 shadow-sm hover:shadow-md transition-shadow">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="p-3 bg-purple-50 text-purple-600 rounded-2xl">
                                        <Users size={24} />
                                    </div>
                                    <span className="text-xs font-bold text-slate-400 bg-slate-50 px-2.5 py-1 rounded-full">Neutral</span>
                                </div>
                                <h3 className="text-slate-500 dark:text-gray-400 font-bold text-sm uppercase tracking-wider">Assistants</h3>
                                <p className="text-4xl font-black text-slate-900 dark:text-gray-100 mt-1">{stats.assistants}</p>
                            </div>
                            <div className="bg-white dark:bg-gray-800 p-6 rounded-3xl border border-slate-200 dark:border-gray-700 shadow-sm hover:shadow-md transition-shadow">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="p-3 bg-orange-50 text-orange-600 rounded-2xl">
                                        <Clock size={24} />
                                    </div>
                                    <span className="text-xs font-bold text-orange-600 bg-orange-50 px-2.5 py-1 rounded-full">Action Needed</span>
                                </div>
                                <h3 className="text-slate-500 dark:text-gray-400 font-bold text-sm uppercase tracking-wider">Pending Invites</h3>
                                <p className="text-4xl font-black text-slate-900 dark:text-gray-100 mt-1">{stats.pending}</p>
                            </div>
                        </div>

                        {/* Recent Activity / Quick Actions */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                            <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
                                <h3 className="text-xl font-black text-slate-900 mb-6 flex items-center gap-2">
                                    <Activity size={20} className="text-indigo-600" />
                                    Staff Performance Overview
                                </h3>
                                <div className="space-y-6">
                                    {[1, 2, 3].map(i => (
                                        <div key={i} className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0">
                                            <div className="flex items-center gap-4">
                                                <div className="w-10 h-10 bg-slate-100 rounded-full flex items-center justify-center font-bold text-slate-600">
                                                    D{i}
                                                </div>
                                                <div>
                                                    <p className="font-bold text-slate-800">Department {i === 1 ? 'Cardiology' : 'General'}</p>
                                                    <p className="text-xs text-slate-400">Activity peaked 2h ago</p>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <p className="font-bold text-indigo-600">{10 + i}% Participation</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="bg-indigo-600 p-8 rounded-3xl shadow-xl shadow-indigo-100 relative overflow-hidden flex flex-col justify-between">
                                <div className="relative z-10 text-white">
                                    <h3 className="text-2xl font-black mb-2">Grow Your Team</h3>
                                    <p className="text-indigo-100 mb-8 opacity-90 max-w-xs">Easily onboard new medical professionals using only their email.</p>
                                    <div className="flex flex-col sm:flex-row gap-4">
                                        <button
                                            onClick={() => { setActiveTab('doctors'); setShowDoctorModal(true); }}
                                            className="bg-white text-indigo-600 px-6 py-3 rounded-2xl font-bold flex items-center gap-2 hover:bg-indigo-50 transition-colors shadow-lg"
                                        >
                                            <Plus size={20} />
                                            Invite Doctor
                                        </button>
                                        <button
                                            onClick={() => { setActiveTab('assistants'); setShowAssistantModal(true); }}
                                            className="bg-indigo-500 text-white px-6 py-3 rounded-2xl font-bold flex items-center gap-2 hover:bg-indigo-400 transition-colors border border-indigo-400"
                                        >
                                            <UserPlus size={20} />
                                            Invite Assistant
                                        </button>
                                    </div>
                                </div>
                                <div className="absolute -right-20 -bottom-20 w-64 h-64 bg-indigo-500 rounded-full blur-3xl opacity-30"></div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Join Requests Section */}
                {activeTab === 'requests' && (
                    <div className="fade-in">
                        <RequestsTab />
                    </div>
                )}

                {/* Doctors Section */}
                {activeTab === 'doctors' && (
                    <div className="space-y-6 fade-in">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="relative flex-1 max-w-md">
                                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                                <input
                                    type="text"
                                    placeholder="Search by name, email or specialty..."
                                    className="w-full pl-12 pr-4 py-3 bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none font-medium transition-all dark:text-gray-100 dark:placeholder-gray-500"
                                />
                            </div>
                            <button
                                onClick={() => setShowDoctorModal(true)}
                                className="btn-primary px-8 py-3.5 flex items-center gap-2"
                            >
                                <Plus size={20} />
                                Invite New Doctor
                            </button>
                        </div>

                        <div className="bg-white dark:bg-gray-800 rounded-3xl border border-slate-200 dark:border-gray-700 overflow-hidden shadow-sm">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-50/80 dark:bg-gray-700/50 border-b border-slate-200 dark:border-gray-700">
                                        <th className="px-6 py-4 text-xs font-black text-slate-500 dark:text-gray-400 uppercase tracking-widest">Doctor</th>
                                        <th className="px-6 py-4 text-xs font-black text-slate-500 dark:text-gray-400 uppercase tracking-widest">Specialization</th>
                                        <th className="px-6 py-4 text-xs font-black text-slate-500 dark:text-gray-400 uppercase tracking-widest">Assigned Assistant</th>
                                        <th className="px-6 py-4 text-xs font-black text-slate-500 dark:text-gray-400 uppercase tracking-widest">Status</th>
                                        <th className="px-6 py-4 text-xs font-black text-slate-500 dark:text-gray-400 uppercase tracking-widest text-right">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {(doctors || []).map((doctor) => (
                                        <tr key={doctor.id} className="hover:bg-slate-50/50 transition-colors">
                                            <td className="px-6 py-5">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center font-bold">
                                                        {(doctor.name || 'D').charAt(0)}
                                                    </div>
                                                    <div>
                                                        <p className="font-bold text-slate-900">{doctor.name || 'Unknown'}</p>
                                                        <p className="text-xs text-slate-500 flex items-center gap-1">
                                                            <Mail size={12} />
                                                            {doctor.email}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-6 py-5">
                                                <span className="px-3 py-1 bg-slate-100 text-slate-600 rounded-full text-xs font-bold">
                                                    {doctor.specialization || 'General'}
                                                </span>
                                            </td>
                                            <td className="px-6 py-5">
                                                <select
                                                    className="bg-transparent border-0 text-sm font-semibold text-slate-700 outline-none cursor-pointer hover:text-indigo-600 transition-colors"
                                                    value={doctor.assistantId || ''}
                                                    onChange={(e) => assignAssistantToDoctor(doctor.id, e.target.value)}
                                                >
                                                    <option value="">No Assistant</option>
                                                    {assistants.map(a => (
                                                        <option key={a.id} value={a.id}>{a.name}</option>
                                                    ))}
                                                </select>
                                            </td>
                                            <td className="px-6 py-5">
                                                <div className="flex items-center gap-1.5">
                                                    <div className={`w-2 h-2 rounded-full ${(doctor.status || '').toUpperCase() === 'ACTIVE' ? 'bg-emerald-500' : 'bg-orange-400'}`}></div>
                                                    <span className={`text-sm font-bold ${(doctor.status || '').toUpperCase() === 'ACTIVE' ? 'text-emerald-700' : 'text-orange-700'}`}>
                                                        {doctor.status}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="px-6 py-5 text-right">
                                                <button className="p-2 hover:bg-white hover:shadow-sm rounded-lg text-slate-400 transition-all">
                                                    <MoreVertical size={18} />
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            {doctors.length === 0 && !fetching && (
                                <div className="p-20 text-center">
                                    <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-300">
                                        <Award size={32} />
                                    </div>
                                    <p className="text-slate-400 font-medium">No doctors invited yet.</p>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Assistants Section */}
                {activeTab === 'assistants' && (
                    <div className="space-y-6 fade-in">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="relative flex-1 max-w-md">
                                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                                <input
                                    type="text"
                                    placeholder="Search assistants..."
                                    className="w-full pl-12 pr-4 py-3 bg-white border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none font-medium transition-all"
                                />
                            </div>
                            <button
                                onClick={() => setShowAssistantModal(true)}
                                className="btn-primary px-8 py-3.5 bg-purple-600 hover:bg-purple-700 flex items-center gap-2"
                            >
                                <Plus size={20} />
                                Invite Assistant
                            </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {assistants.map((assistant) => (
                                <div key={assistant.id} className="bg-white dark:bg-gray-800 p-6 rounded-3xl border border-slate-200 dark:border-gray-700 shadow-sm hover:shadow-md transition-all group relative">
                                    <button className="absolute top-4 right-4 p-2 text-slate-300 hover:text-slate-600 transition-colors">
                                        <Settings size={18} />
                                    </button>
                                    <div className="flex items-center gap-4 mb-6">
                                        <div className="w-14 h-14 bg-purple-50 text-purple-600 rounded-2xl flex items-center justify-center font-black text-xl">
                                            {assistant.name.charAt(0)}
                                        </div>
                                        <div>
                                            <h4 className="font-black text-slate-900 leading-tight">{assistant.name}</h4>
                                            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-0.5">{assistant.department}</p>
                                        </div>
                                    </div>
                                    <div className="space-y-3">
                                        <div className="flex items-center gap-3 text-slate-500 text-sm py-2 px-3 bg-slate-50 rounded-xl group-hover:bg-purple-50 transition-colors">
                                            <Mail size={16} className="text-purple-400" />
                                            <span className="truncate font-medium">{assistant.email}</span>
                                        </div>
                                        <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-50">
                                            <div className="flex items-center gap-1.5">
                                                <div className={`w-2 h-2 rounded-full ${assistant.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-orange-400'}`}></div>
                                                <span className="text-xs font-black text-slate-400 uppercase tracking-widest">{assistant.status}</span>
                                            </div>
                                            <button className="text-xs font-bold text-indigo-600 hover:underline">View Records</button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                            {assistants.length === 0 && !fetching && (
                                <div className="col-span-full p-20 text-center bg-white dark:bg-gray-800 rounded-3xl border-2 border-dashed border-slate-100 dark:border-gray-700">
                                    <UserPlus size={40} className="mx-auto text-slate-200 mb-4" />
                                    <p className="text-slate-400 font-bold">No assistants in the system yet.</p>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Invite Doctor Modal */}
            {showDoctorModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
                    <div className="bg-white dark:bg-gray-800 w-full max-w-xl rounded-[40px] shadow-2xl overflow-hidden animate-slide-up">
                        <div className="p-8 pb-0 flex items-center justify-between">
                            <div className="flex items-center gap-4">
                                <div className="p-3 bg-indigo-100 text-indigo-600 rounded-2xl">
                                    <Award size={24} />
                                </div>
                                <div>
                                    <h3 className="text-2xl font-black text-slate-900 dark:text-gray-100">Invite Specialist</h3>
                                    <p className="text-slate-500 dark:text-gray-400 font-medium">Add a new doctor to your medical team</p>
                                </div>
                            </div>
                            <button onClick={() => setShowDoctorModal(false)} className="text-slate-400 hover:text-slate-900 p-2">✕</button>
                        </div>

                        <form onSubmit={handleInviteDoctor} className="p-8 space-y-6">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                                <div className="space-y-1.5">
                                    <label className="text-xs font-black text-slate-500 uppercase tracking-widest ml-1">Full Name</label>
                                    <input
                                        type="text" required className="input-premium py-3.5" placeholder="Dr. Sarah Smith"
                                        value={doctorForm.name} onChange={(e) => setDoctorForm({ ...doctorForm, name: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-black text-slate-500 uppercase tracking-widest ml-1">Work Email</label>
                                    <input
                                        type="email" required className="input-premium py-3.5" placeholder="s.smith@hospital.com"
                                        value={doctorForm.email} onChange={(e) => setDoctorForm({ ...doctorForm, email: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-black text-slate-500 uppercase tracking-widest ml-1">Specialization</label>
                                    <input
                                        type="text" required className="input-premium py-3.5" placeholder="Cardiology"
                                        value={doctorForm.specialization} onChange={(e) => setDoctorForm({ ...doctorForm, specialization: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-black text-slate-500 uppercase tracking-widest ml-1">License ID</label>
                                    <input
                                        type="text" required className="input-premium py-3.5" placeholder="LIC-2024-XXXX"
                                        value={doctorForm.license} onChange={(e) => setDoctorForm({ ...doctorForm, license: e.target.value })}
                                    />
                                </div>
                                <div className="sm:col-span-2 space-y-1.5">
                                    <label className="text-xs font-black text-slate-500 uppercase tracking-widest ml-1">Assign Initial Assistant</label>
                                    <select
                                        className="input-premium py-3.5"
                                        value={doctorForm.assistantId} onChange={(e) => setDoctorForm({ ...doctorForm, assistantId: e.target.value })}
                                    >
                                        <option value="">Select an Assistant (Optional)</option>
                                        {assistants.map(a => <option key={a.id} value={a.id}>{a.name} ({a.department})</option>)}
                                    </select>
                                </div>
                            </div>
                            <button type="submit" disabled={loading} className="btn-primary w-full py-4 text-lg mt-4 shadow-indigo-100">
                                {loading ? 'Sending Invitation...' : 'Send Secure Invite Email'}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* Invite Assistant Modal */}
            {showAssistantModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
                    <div className="bg-white dark:bg-gray-800 w-full max-w-xl rounded-[40px] shadow-2xl overflow-hidden animate-slide-up">
                        <div className="p-8 pb-0 flex items-center justify-between">
                            <div className="flex items-center gap-4">
                                <div className="p-3 bg-purple-100 text-purple-600 rounded-2xl">
                                    <UserPlus size={24} />
                                </div>
                                <div>
                                    <h3 className="text-2xl font-black text-slate-900 dark:text-gray-100">Hospital Staff</h3>
                                    <p className="text-slate-500 dark:text-gray-400 font-medium">Invite a new department assistant</p>
                                </div>
                            </div>
                            <button onClick={() => setShowAssistantModal(false)} className="text-slate-400 hover:text-slate-900 p-2">✕</button>
                        </div>

                        <form onSubmit={handleInviteAssistant} className="p-8 space-y-6">
                            <div className="grid grid-cols-1 gap-5">
                                <div className="space-y-1.5">
                                    <label className="text-xs font-black text-slate-500 uppercase tracking-widest ml-1">Full Name</label>
                                    <input
                                        type="text" required className="input-premium py-3.5" placeholder="Full legal name"
                                        value={assistantForm.name} onChange={(e) => setAssistantForm({ ...assistantForm, name: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-black text-slate-500 uppercase tracking-widest ml-1">Work Email</label>
                                    <input
                                        type="email" required className="input-premium py-3.5" placeholder="email@hospital.com"
                                        value={assistantForm.email} onChange={(e) => setAssistantForm({ ...assistantForm, email: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-black text-slate-500 uppercase tracking-widest ml-1">Assign to Department</label>
                                    <select
                                        required className="input-premium py-3.5"
                                        value={assistantForm.department} onChange={(e) => setAssistantForm({ ...assistantForm, department: e.target.value })}
                                    >
                                        <option value="">Choose Department</option>
                                        <option value="Cardiology">Cardiology</option>
                                        <option value="Neurology">Neurology</option>
                                        <option value="Emergency">Emergency</option>
                                        <option value="Administration">Administration</option>
                                        <option value="Radiology">Radiology</option>
                                    </select>
                                </div>
                            </div>
                            <button type="submit" disabled={loading} className="btn-primary w-full py-4 text-lg mt-4 bg-purple-600 hover:bg-purple-700 shadow-purple-100">
                                {loading ? 'Processing...' : 'Authorize Assistant Invite'}
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default HospitalAdminDashboard;

