import { useState, useEffect, Suspense, lazy } from 'react';
import { useWeb3 } from '../contexts/Web3Context';
import { fetchFromIPFS } from '../utils/ipfs';
import { Shield, Lock, Activity, AlertCircle, Key, Calendar, Clock, FileText } from 'lucide-react';
import { Link } from 'react-router-dom';

const IoTDashboard = lazy(() => import('./IoTDashboard'));

const PatientDashboard = () => {
    const { userInfo, claimAccount, isLoading: web3Loading, error: web3Error } = useWeb3();
    const [patientProfile, setPatientProfile] = useState(null);
    const [activeTab, setActiveTab] = useState('overview');
    const [claimForm, setClaimForm] = useState({
        nationalId: '',
        activationCode: ''
    });
    const [message, setMessage] = useState({ type: '', text: '' });

    useEffect(() => {
        const loadProfile = async () => {
            if (userInfo?.profileIpfsHash) {
                try {
                    const data = await fetchFromIPFS(userInfo.profileIpfsHash);
                    setPatientProfile(data);
                } catch (err) {
                    console.error("Error loading profile:", err);
                }
            }
        };
        loadProfile();
    }, [userInfo]);

    const handleClaim = async (e) => {
        e.preventDefault();
        const success = await claimAccount(claimForm.nationalId, claimForm.activationCode);
        if (success) {
            setMessage({ type: 'success', text: 'Account successfully linked to your wallet!' });
        }
    };


    // --- DASHBOARD OVERVIEW VIEW ---
    return (
        <div className="animate-fade-in space-y-8">
            {/* Tabs Navigation */}
            <div className="flex border-b border-slate-200">
                <button
                    className={`px-6 py-3 font-medium text-sm transition-colors ${activeTab === 'overview' ? 'text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-500 hover:text-slate-700 hover:border-slate-300 border-b-2 border-transparent'}`}
                    onClick={() => setActiveTab('overview')}
                >
                    Overview
                </button>
                <button
                    className={`px-6 py-3 font-medium text-sm transition-colors ${activeTab === 'monitoring' ? 'text-indigo-600 border-b-2 border-indigo-600' : 'text-slate-500 hover:text-slate-700 hover:border-slate-300 border-b-2 border-transparent'}`}
                    onClick={() => setActiveTab('monitoring')}
                >
                    Monitoring
                </button>
            </div>

            {activeTab === 'overview' ? (
                <div className="space-y-8">
                    {/* Wellness Header */}
                    <div className="bg-gradient-to-r from-indigo-600 to-purple-600 rounded-2xl p-8 text-white shadow-lg relative overflow-hidden">
                        <div className="relative z-10">
                            <h1 className="text-3xl font-bold mb-2">
                                Welcome back, {patientProfile?.fullName || 'Patient'}
                            </h1>
                            <p className="text-indigo-100 max-w-xl">
                                Your health overview is looking good. You have 1 upcoming appointment scheduled.
                            </p>
                            <div className="flex gap-4 mt-6">
                                <Link to="appointments" className="bg-white text-indigo-600 px-5 py-2 rounded-xl font-bold text-sm hover:bg-indigo-50 transition-colors">
                                    View Schedule
                                </Link>
                                <Link to={`records?patientProfileId=${userInfo?.userId || userInfo?.id}`} className="bg-indigo-700/50 text-white px-5 py-2 rounded-xl font-bold text-sm hover:bg-indigo-700 transition-colors">
                                    Medical History
                                </Link>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {/* Stats Cards */}
                        <div className="card-premium p-6 flex flex-col items-center text-center hover:scale-[1.02] transition-transform">
                            <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mb-3">
                                <Activity size={24} />
                            </div>
                            <span className="text-3xl font-bold text-slate-800 mb-1">Normal</span>
                            <span className="text-sm text-slate-500">Last Vitals Status</span>
                        </div>

                        <div className="card-premium p-6 flex flex-col items-center text-center hover:scale-[1.02] transition-transform">
                            <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mb-3">
                                <FileText size={24} />
                            </div>
                            <span className="text-3xl font-bold text-slate-800 mb-1">12</span>
                            <span className="text-sm text-slate-500">Total Records</span>
                        </div>

                        <div className="card-premium p-6 flex flex-col items-center text-center hover:scale-[1.02] transition-transform">
                            <div className="w-12 h-12 bg-purple-100 text-purple-600 rounded-full flex items-center justify-center mb-3">
                                <Shield size={24} />
                            </div>
                            <span className="text-3xl font-bold text-slate-800 mb-1">Active</span>
                            <span className="text-sm text-slate-500">Insurance Status</span>
                        </div>
                    </div>

                    {/* Next Appointment Teaser */}
                    <div className="card-premium p-6">
                        <div className="flex justify-between items-center mb-4 border-b border-slate-100 pb-4">
                            <h3 className="font-bold text-slate-800 flex items-center gap-2">
                                <Clock className="text-indigo-600" size={20} />
                                Next Appointment
                            </h3>
                            <Link to="appointments" className="text-sm text-indigo-600 font-bold hover:underline">See All</Link>
                        </div>
                        <div className="flex items-center gap-4">
                            <div className="bg-indigo-50 p-4 rounded-xl text-center min-w-[80px]">
                                <span className="block text-indigo-600 font-bold text-xl">15</span>
                                <span className="block text-slate-500 text-xs uppercase font-bold">Mar</span>
                            </div>
                            <div>
                                <h4 className="font-bold text-slate-900 text-lg">Dr. Sarah Johnson</h4>
                                <p className="text-slate-500 text-sm">Cardiology Checkup • 10:00 AM</p>
                            </div>
                            <div className="ml-auto">
                                <span className="bg-green-100 text-green-700 text-xs px-3 py-1 rounded-full font-bold">Confirmed</span>
                            </div>
                        </div>
                    </div>
                </div>
            ) : (
                <Suspense fallback={
                    <div className="flex flex-col items-center justify-center p-16 text-slate-500 bg-slate-50 rounded-2xl border border-slate-100 animate-fade-in">
                        <Activity className="animate-pulse mb-4 text-indigo-600" size={32} />
                        <span className="font-medium">Loading Monitoring Interface...</span>
                    </div>
                }>
                    <IoTDashboard
                        patientName={patientProfile?.fullName}
                        patientProfileId={userInfo?.userId || userInfo?.id}
                        patientId={userInfo?.accountAddress || 'P-PENDING'}
                        deviceId="SIM-DEV-001"
                        currentHub="Edge_Zone_Alpha"
                    />
                </Suspense>
            )}
        </div>
    );
};

export default PatientDashboard;
