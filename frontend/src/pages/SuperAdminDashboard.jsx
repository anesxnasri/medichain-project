import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useLocation } from 'react-router-dom';
import {
    Building2,
    Mail,
    Phone,
    FileText,
    ShieldCheck,
    Plus,
    Search,
    MoreVertical,
    CheckCircle2,
    Clock,
    AlertCircle,
    X,
    Filter,
    ChevronDown,
    Activity,
    MapPin
} from 'lucide-react';
import axios from 'axios';
import StatsCards from '../components/Admin/StatsCards';
import AnomaliesChart from '../components/Admin/AnomaliesChart';

// Algerian Wilayas List
const WILAYAS = [
    "01 Adrar", "02 Chlef", "03 Laghouat", "04 Oum El Bouaghi", "05 Batna", "06 Béjaïa", "07 Biskra", "08 Béchar", "09 Blida", "10 Bouira",
    "11 Tamanrasset", "12 Tébessa", "13 Tlemcen", "14 Tiaret", "15 Tizi Ouzou", "16 Algiers", "17 Djelfa", "18 Jijel", "19 Sétif", "20 Saïda",
    "21 Skikda", "22 Sidi Bel Abbès", "23 Annaba", "24 Guelma", "25 Constantine", "26 Médéa", "27 Mostaganem", "28 M'Sila", "29 Mascara", "30 Ouargla",
    "31 Oran", "32 El Bayadh", "33 Illizi", "34 Bordj Bou Arréridj", "35 Boumerdès", "36 El Tarf", "37 Tindouf", "38 Tissemsilt", "39 El Oued", "40 Khenchela",
    "41 Souk Ahras", "42 Tipaza", "43 Mila", "44 Aïn Defla", "45 Naâma", "46 Aïn Témouchent", "47 Ghardaïa", "48 Relizane", "49 El M'Ghair", "50 El Meniaa",
    "51 Ouled Djellal", "52 Bordj Baji Mokhtar", "53 Béni Abbès", "54 Timimoun", "55 Touggourt", "56 Djanet", "57 In Salah", "58 In Guezzam"
];

const SuperAdminDashboard = () => {
    const [hospitals, setHospitals] = useState([]);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [fetchLoading, setFetchLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusMessage, setStatusMessage] = useState(null);
    const [globalStats, setGlobalStats] = useState(null);

    const { register, handleSubmit, reset, formState: { errors } } = useForm();
    const location = useLocation();
    const isStatsPage = location.pathname === '/admin/stats';

    const fetchHospitals = async () => {
        setFetchLoading(true);
        try {
            const [regRes, invRes, statsRes] = await Promise.all([
                axios.get(`${import.meta.env.VITE_API_URL}/hospitals`),
                axios.get(`${import.meta.env.VITE_API_URL}/hospitals/invitations`),
                axios.get(`${import.meta.env.VITE_API_URL}/stats/global`)
            ]);

            const registered = regRes.data.map(h => ({
                ...h,
                status: h.isActive ? 'Active' : 'Pending Setup'
            }));
            const pending = invRes.data.map(h => ({ ...h, status: 'Invited' }));

            setHospitals([...registered, ...pending]);
            setGlobalStats(statsRes.data);
        } catch (error) {
            console.error("Fetch Error:", error);
        } finally {
            setFetchLoading(false);
        }
    };

    useEffect(() => {
        fetchHospitals();
    }, []);

    const onSubmit = async (data) => {
        setLoading(true);
        setStatusMessage(null);
        try {
            await axios.post(`${import.meta.env.VITE_API_URL}/hospitals/invite`, data);

            setStatusMessage({ type: 'success', text: `Hospital "${data.name}" pre-registered.\nWaiting for Admin login via ${data.adminEmail}.` });
            setIsModalOpen(false);
            reset();
            fetchHospitals(); // Refresh list
        } catch (error) {
            console.error("Invite Error:", error);
            setStatusMessage({
                type: 'error',
                text: error.response?.data?.message || "Failed to send invitation. Please check the clinical registry access."
            });
        } finally {
            setLoading(false);
        }
    };

    const filteredHospitals = hospitals.filter(h =>
        h.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        h.adminEmail.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="min-h-screen bg-slate-50 pt-24 pb-12">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

                {/* Header Section */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
                    <div>
                        <h1 className="text-4xl font-black text-slate-900 tracking-tight">
                            {isStatsPage ? "Network Analytics" : "Clinical Foundations"}
                        </h1>
                        <p className="text-slate-500 mt-2 font-medium">
                            {isStatsPage ? "Real-time health telemetry across the medical grid" : "Manage and authorize national hospital infrastructures"}
                        </p>
                    </div>
                    {!isStatsPage && (
                        <button
                            onClick={() => setIsModalOpen(true)}
                            className="btn-primary flex items-center gap-2 px-6 py-3.5 rounded-2xl shadow-xl shadow-indigo-100 hover:scale-[1.02] active:scale-95 transition-all text-sm font-bold"
                        >
                            <Plus size={20} strokeWidth={3} />
                            Register New Hospital
                        </button>
                    )}
                </div>

                {/* Status Message */}
                {statusMessage && (
                    <div className={`mb-8 p-4 rounded-2xl flex items-center gap-3 animate-slide-up border ${statusMessage.type === 'success' ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'bg-red-50 text-red-700 border-red-100'
                        }`}>
                        {statusMessage.type === 'success' ? <CheckCircle2 size={24} /> : <AlertCircle size={24} />}
                        <p className="font-bold whitespace-pre-line">{statusMessage.text}</p>
                        <button onClick={() => setStatusMessage(null)} className="ms-auto hover:bg-black/5 p-1 rounded-lg transition-colors">
                            <X size={18} />
                        </button>
                    </div>
                )}

                {/* Stats Section */}
                <StatsCards stats={globalStats} />

                {/* Analysis Section */}
                {isStatsPage && (
                    <AnomaliesChart data={globalStats?.hospitalChartData} />
                )}

                {!isStatsPage && (
                    <div className="bg-white dark:bg-gray-800 rounded-[2.5rem] border border-slate-100 dark:border-gray-700 shadow-xl shadow-slate-200/50 dark:shadow-gray-900/30 overflow-hidden mt-10">
                        <div className="p-8 border-b border-slate-50 dark:border-gray-700 flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div className="relative flex-1 max-w-md">
                                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                                <input
                                    type="text"
                                    placeholder="Search by name or email..."
                                    className="w-full bg-slate-50 dark:bg-gray-700 border-none rounded-2xl py-3.5 pl-12 pr-4 text-sm font-medium focus:ring-2 focus:ring-indigo-500/20 transition-all outline-none dark:text-gray-100 dark:placeholder-gray-500"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>
                            <div className="flex gap-3">
                                <button className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 text-slate-600 dark:text-gray-300 text-sm font-bold hover:bg-slate-50 dark:hover:bg-gray-700 transition-all">
                                    <Filter size={18} />
                                    Filter
                                </button>
                                <button className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 text-slate-600 dark:text-gray-300 text-sm font-bold hover:bg-slate-50 dark:hover:bg-gray-700 transition-all">
                                    <ChevronDown size={18} />
                                    Export
                                </button>
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            {fetchLoading ? (
                                <div className="flex flex-col items-center justify-center py-24 gap-4 text-slate-400 animate-pulse">
                                    <Activity size={48} className="animate-spin" />
                                    <p className="font-bold tracking-widest uppercase text-xs">Accessing Ministry Database...</p>
                                </div>
                            ) : (
                                <table className="w-full text-left">
                                    <thead className="bg-slate-50/50 dark:bg-gray-700/50">
                                        <tr>
                                            <th className="px-8 py-5 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 dark:text-gray-500">Hospital Details</th>
                                            <th className="px-8 py-5 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 dark:text-gray-500">Location</th>
                                            <th className="px-8 py-5 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 dark:text-gray-500">License ID</th>
                                            <th className="px-8 py-5 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 dark:text-gray-500">Status</th>
                                            <th className="px-8 py-5 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 dark:text-gray-500">Date Added</th>
                                            <th className="px-8 py-5 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 dark:text-gray-500">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {filteredHospitals.length === 0 ? (
                                            <tr>
                                                <td colSpan="6" className="px-8 py-20 text-center">
                                                    <div className="flex flex-col items-center gap-2 text-slate-300">
                                                        <Building2 size={48} opacity={0.3} />
                                                        <p className="font-bold tracking-wider uppercase text-xs">No Hospital Foundations Found</p>
                                                    </div>
                                                </td>
                                            </tr>
                                        ) : (
                                            filteredHospitals.map((hospital) => (
                                                <tr key={hospital.id} className="hover:bg-slate-50/80 dark:hover:bg-gray-700/50 transition-colors group">
                                                    <td className="px-8 py-6">
                                                        <div className="flex items-center gap-4">
                                                            <div className="w-12 h-12 bg-white dark:bg-gray-700 rounded-2xl border border-slate-100 dark:border-gray-600 flex items-center justify-center shadow-sm text-indigo-600 group-hover:scale-110 transition-transform">
                                                                <Building2 size={24} />
                                                            </div>
                                                            <div>
                                                                <p className="font-black text-slate-900 dark:text-gray-100">{hospital.name}</p>
                                                                <p className="text-xs text-slate-400 font-medium flex items-center gap-1 mt-1">
                                                                    <Mail size={12} />
                                                                    {hospital.adminEmail}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-8 py-6">
                                                        <div className="flex flex-col">
                                                            <span className="text-sm font-bold text-slate-700">{hospital.wilaya}</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-8 py-6">
                                                        <div className="flex flex-col">
                                                            <span className="text-xs font-bold text-slate-400 font-mono">{hospital.licenseId}</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-8 py-6">
                                                        <span className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider border ${hospital.status === 'Active'
                                                            ? 'bg-emerald-50 text-emerald-600 border-emerald-100'
                                                            : 'bg-slate-100 text-slate-500 border-slate-200'
                                                            }`}>
                                                            <span className={`w-2 h-2 rounded-full ${hospital.status === 'Active' ? 'bg-emerald-500' : 'bg-slate-400 animate-pulse'}`}></span>
                                                            {hospital.status}
                                                        </span>
                                                    </td>
                                                    <td className="px-8 py-6">
                                                        <span className="text-sm font-bold text-slate-500">{new Date(hospital.createdAt).toLocaleDateString()}</span>
                                                    </td>
                                                    <td className="px-8 py-6">
                                                        <button className="p-2.5 text-slate-400 hover:text-indigo-600 hover:bg-white hover:shadow-sm rounded-xl transition-all border border-transparent">
                                                            <MoreVertical size={20} />
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Registration Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center px-4 overflow-y-auto py-10">
                    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md" onClick={() => setIsModalOpen(false)}></div>
                    <div className="relative bg-white dark:bg-gray-800 w-full max-w-2xl rounded-[2.5rem] shadow-2xl overflow-hidden animate-scale-in my-auto">
                        {/* Modal Header */}
                        <div className="bg-indigo-600 px-10 py-10 text-white relative">
                            <button
                                onClick={() => setIsModalOpen(false)}
                                className="absolute right-8 top-8 p-2 bg-white/10 hover:bg-white/20 rounded-xl transition-all"
                            >
                                <X size={20} strokeWidth={3} />
                            </button>
                            <div className="w-14 h-14 bg-white/20 rounded-2xl flex items-center justify-center mb-6">
                                <Plus size={32} strokeWidth={3} />
                            </div>
                            <h2 className="text-3xl font-black tracking-tight">Register New Hospital</h2>
                            <p className="text-indigo-100 mt-2 font-medium">Verify credentials and issue network invitation</p>
                        </div>

                        {/* Registration Form */}
                        <form onSubmit={handleSubmit(onSubmit)} className="p-10 space-y-8">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                {/* Name */}
                                <div className="space-y-2">
                                    <label className="text-xs font-black uppercase tracking-widest text-slate-400 ml-1">Hospital Name</label>
                                    <div className="relative">
                                        <Building2 className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                                        <input
                                            {...register("name", { required: "Name is required" })}
                                            className="w-full bg-slate-50 border-none rounded-2xl py-4 pl-12 pr-4 text-sm font-bold focus:ring-2 focus:ring-indigo-500 transition-all outline-none placeholder:text-slate-300"
                                            placeholder="e.g. Clinical Algiers Nord"
                                        />
                                    </div>
                                    {errors.name && <p className="text-red-500 text-[10px] font-bold mt-1 px-1 tracking-wide">{errors.name.message}</p>}
                                </div>

                                {/* Admin Email */}
                                <div className="space-y-2">
                                    <label className="text-xs font-black uppercase tracking-widest text-slate-400 ml-1">Admin Gmail (Web3Auth)</label>
                                    <div className="relative">
                                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                                        <input
                                            {...register("adminEmail", {
                                                required: "Email is required",
                                                pattern: {
                                                    value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                                                    message: "Invalid email address"
                                                }
                                            })}
                                            className="w-full bg-slate-50 border-none rounded-2xl py-4 pl-12 pr-4 text-sm font-bold focus:ring-2 focus:ring-indigo-500 transition-all outline-none placeholder:text-slate-300"
                                            placeholder="admin@gmail.com"
                                        />
                                    </div>
                                    {errors.adminEmail && <p className="text-red-500 text-[10px] font-bold mt-1 px-1 tracking-wide">{errors.adminEmail.message}</p>}
                                </div>

                                {/* Registry No */}
                                <div className="space-y-2">
                                    <label className="text-xs font-black uppercase tracking-widest text-slate-400 ml-1">Registry Number (RC)</label>
                                    <div className="relative">
                                        <FileText className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                                        <input
                                            {...register("registryNo", { required: "Registry number required" })}
                                            className="w-full bg-slate-50 border-none rounded-2xl py-4 pl-12 pr-4 text-sm font-bold focus:ring-2 focus:ring-indigo-500 transition-all outline-none placeholder:text-slate-300"
                                            placeholder="16/00-1234567B19"
                                        />
                                    </div>
                                    {errors.registryNo && <p className="text-red-500 text-[10px] font-bold mt-1 px-1 tracking-wide">{errors.registryNo.message}</p>}
                                </div>

                                {/* Health License ID */}
                                <div className="space-y-2">
                                    <label className="text-xs font-black uppercase tracking-widest text-slate-400 ml-1">Health License ID</label>
                                    <div className="relative">
                                        <ShieldCheck className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                                        <input
                                            {...register("licenseId", { required: "License ID required" })}
                                            className="w-full bg-slate-50 border-none rounded-2xl py-4 pl-12 pr-4 text-sm font-bold focus:ring-2 focus:ring-indigo-500 transition-all outline-none placeholder:text-slate-300"
                                            placeholder="MS/AUT-2023-44"
                                        />
                                    </div>
                                    {errors.licenseId && <p className="text-red-500 text-[10px] font-bold mt-1 px-1 tracking-wide">{errors.licenseId.message}</p>}
                                </div>

                                {/* Phone */}
                                <div className="space-y-2">
                                    <label className="text-xs font-black uppercase tracking-widest text-slate-400 ml-1">Emergency Contact</label>
                                    <div className="relative">
                                        <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                                        <input
                                            {...register("phone", { required: "Phone number required" })}
                                            className="w-full bg-slate-50 border-none rounded-2xl py-4 pl-12 pr-4 text-sm font-bold focus:ring-2 focus:ring-indigo-500 transition-all outline-none placeholder:text-slate-300"
                                            placeholder="+213 5XX XX XX XX"
                                        />
                                    </div>
                                    {errors.phone && <p className="text-red-500 text-[10px] font-bold mt-1 px-1 tracking-wide">{errors.phone.message}</p>}
                                </div>

                                {/* Wilaya Dropdown */}
                                <div className="space-y-2">
                                    <label className="text-xs font-black uppercase tracking-widest text-slate-400 ml-1">Region (Wilaya)</label>
                                    <div className="relative">
                                        <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                                        <select
                                            {...register("wilaya", { required: "Select a wilaya" })}
                                            className="w-full bg-slate-50 border-none rounded-2xl py-4 pl-12 pr-10 text-sm font-bold focus:ring-2 focus:ring-indigo-500 transition-all outline-none appearance-none"
                                        >
                                            <option value="">Select Region</option>
                                            {WILAYAS.map(w => <option key={w} value={w}>{w}</option>)}
                                        </select>
                                        <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={18} />
                                    </div>
                                    {errors.wilaya && <p className="text-red-500 text-[10px] font-bold mt-1 px-1 tracking-wide">{errors.wilaya.message}</p>}
                                </div>
                            </div>

                            {/* Submit Button */}
                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full btn-primary py-5 rounded-[1.5rem] shadow-2xl shadow-indigo-200 text-lg font-black tracking-tight flex items-center justify-center gap-3 active:scale-95 transition-all disabled:opacity-50"
                            >
                                {loading ? (
                                    <>
                                        <Activity className="animate-spin" size={24} />
                                        Registering Foundation...
                                    </>
                                ) : (
                                    <>
                                        Authorize & Send Invitation
                                        <ShieldCheck size={24} />
                                    </>
                                )}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            <style>{`
                .custom-scrollbar::-webkit-scrollbar { width: 6px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 10px; }
                .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #cbd5e1; }
                @keyframes scaleIn {
                    from { opacity: 0; transform: scale(0.95); }
                    to { opacity: 1; transform: scale(1); }
                }
                .animate-scale-in { animation: scaleIn 0.3s cubic-bezier(0.16, 1, 0.3, 1); }
            `}</style>
        </div>
    );
};

export default SuperAdminDashboard;
