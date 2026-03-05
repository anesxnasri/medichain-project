import React, { useState, useEffect } from 'react';
import { useWeb3 } from '../../contexts/Web3Context';
import { User, Phone, Mail, FileHeart, Building, Activity, Copy, Check, Stethoscope } from 'lucide-react';
import { truncateAddress, formatDate } from '../../utils/constants';
import api from '../../utils/api';

const PatientProfile = () => {
    const { account } = useWeb3();
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        const fetchProfile = async () => {
            try {
                const response = await api.get('/patient/profile');
                console.log('[DEBUG] Patient Profile API Response:', response.data);
                setProfile(response.data);
            } catch (err) {
                console.error("Error fetching profile:", err?.response?.status, err?.response?.data);
            } finally {
                setLoading(false);
            }
        };
        fetchProfile();
    }, []);

    const handleCopy = () => {
        navigator.clipboard.writeText(account);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center p-20">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <h1 className="text-2xl font-bold text-slate-900">Patient Profile</h1>

            {/* Header Card */}
            <div className="card-premium p-6 flex flex-col md:flex-row items-center gap-6">
                <div className="w-24 h-24 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 border-4 border-white shadow-md">
                    <User size={40} />
                </div>

                <div className="flex-1 text-center md:text-left">
                    <h2 className="text-xl font-bold text-slate-900">{profile?.name || 'Anonymous Patient'}</h2>
                    <div className="flex items-center justify-center md:justify-start gap-2 mt-1 text-slate-500 font-mono text-sm bg-slate-100 py-1 px-3 rounded-full w-fit mx-auto md:mx-0 cursor-pointer hover:bg-slate-200 transition-colors" onClick={handleCopy}>
                        <span>{truncateAddress(account)}</span>
                        {copied ? <Check size={14} className="text-green-500" /> : <Copy size={14} />}
                    </div>
                </div>

                <div className="px-6 py-3 bg-indigo-50 rounded-2xl border border-indigo-100 text-center">
                    <p className="text-xs font-semibold text-indigo-500 uppercase tracking-wider mb-1">Registered At</p>
                    <div className="flex items-center gap-2 text-indigo-700 font-bold">
                        <Building size={16} />
                        <span>{profile?.primaryHospital?.name || 'MediChain Network'}</span>
                    </div>
                </div>
            </div>

            {/* Details Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Personal Information */}
                <div className="card-premium p-6">
                    <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                        <User className="text-indigo-500" size={20} />
                        Personal Details
                    </h3>
                    <div className="space-y-4">
                        <div className="flex items-center justify-between py-2 border-b border-slate-50">
                            <span className="text-slate-500 text-sm">Full Email</span>
                            <span className="font-semibold text-slate-700 flex items-center gap-2">
                                <Mail size={14} className="text-slate-400" />
                                {profile?.email || 'N/A'}
                            </span>
                        </div>
                        <div className="flex items-center justify-between py-2 border-b border-slate-50">
                            <span className="text-slate-500 text-sm">Phone Number</span>
                            <span className="font-semibold text-slate-700 flex items-center gap-2">
                                <Phone size={14} className="text-slate-400" />
                                {profile?.phone || 'N/A'}
                            </span>
                        </div>
                        <div className="flex items-center justify-between py-2 border-b border-slate-50">
                            <span className="text-slate-500 text-sm">Registry Status</span>
                            <span className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${profile?.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
                                }`}>
                                {profile?.status || 'PENDING'}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Medical Context */}
                <div className="card-premium p-6">
                    <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                        <Activity className="text-emerald-500" size={20} />
                        Medical Info
                    </h3>
                    <div className="space-y-4">
                        <div className="flex items-center justify-between py-2 border-b border-slate-50">
                            <span className="text-slate-500 text-sm">Assigned Doctor</span>
                            <span className="font-semibold text-slate-700 flex items-center gap-2">
                                <Stethoscope size={14} className="text-indigo-400" />
                                {profile?.patientProfile?.primaryDoctor?.name ? `Dr. ${profile.patientProfile.primaryDoctor.name}` : 'Not Assigned'}
                            </span>
                        </div>
                        <div className="flex items-center justify-between py-2 border-b border-slate-50">
                            <span className="text-slate-500 text-sm">Blood Type</span>
                            <span className="font-bold text-slate-800 bg-red-50 text-red-600 px-3 py-1 rounded-full text-xs border border-red-100">
                                {profile?.patientProfile?.bloodType || 'Unknown'}
                            </span>
                        </div>
                        <div className="flex items-center justify-between py-2 border-b border-slate-50">
                            <span className="text-slate-500 text-sm">Emergency Contact</span>
                            <span className="font-semibold text-slate-700 text-sm">
                                {profile?.patientProfile?.emergencyContact || 'Not Set'}
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default PatientProfile;
