import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useWeb3 } from '../../contexts/Web3Context';
import api, { setWalletHeader } from '../../utils/api';
import { Cpu, ArrowLeft, CheckCircle, AlertCircle } from 'lucide-react';

const AddDevice = () => {
    const { roomId } = useParams();
    const { account } = useWeb3();
    const navigate = useNavigate();

    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });

    const [deviceForm, setDeviceForm] = useState({
        deviceName: '',
        deviceId: '',
        deviceType: '',
        publicKey: ''
    });

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setMessage({ type: '', text: '' });

        if (account) {
            setWalletHeader(account);
        }

        try {
            await api.post('/admin/iot/devices/register', {
                ...deviceForm,
                roomId: roomId,
                isActive: true
            });

            setMessage({ type: 'success', text: `Device ${deviceForm.deviceName} added successfully` });
            setTimeout(() => {
                navigate(`/admin/rooms/${roomId}`);
            }, 1000);
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to add device' });
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-50/50 pt-24 pb-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mx-auto">
                <button
                    onClick={() => navigate(`/admin/rooms/${roomId}`)}
                    className="mb-8 text-slate-500 hover:text-indigo-600 flex items-center gap-2 font-bold transition-colors"
                >
                    <ArrowLeft size={16} /> Back to Room Details
                </button>

                <div className="bg-white dark:bg-gray-800 rounded-[40px] shadow-sm border border-slate-200 dark:border-gray-700 overflow-hidden">
                    <div className="p-8 pb-0 flex items-center gap-4">
                        <div className="p-4 bg-indigo-100 text-indigo-600 rounded-2xl">
                            <Cpu size={28} />
                        </div>
                        <div>
                            <h2 className="text-2xl font-black text-slate-900 dark:text-gray-100">Register IoT Device</h2>
                            <p className="text-slate-500 dark:text-gray-400 font-medium">Link a new hardware device to this room</p>
                        </div>
                    </div>

                    {message.text && (
                        <div className={`mx-8 mt-6 p-4 rounded-xl flex items-center gap-3 border ${message.type === 'error' ? 'bg-red-50 text-red-700 border-red-100' : 'bg-emerald-50 text-emerald-700 border-emerald-100'}`}>
                            {message.type === 'error' ? <AlertCircle size={20} /> : <CheckCircle size={20} />}
                            <p className="font-semibold">{message.text}</p>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="p-8 space-y-6">
                        <div className="space-y-4">
                            <div className="space-y-1.5">
                                <label className="text-xs font-black text-slate-500 uppercase tracking-widest ml-1">Device Name</label>
                                <input
                                    type="text" required className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none font-medium" placeholder="E.g., Heart Rate Monitor 1"
                                    value={deviceForm.deviceName} onChange={(e) => setDeviceForm({ ...deviceForm, deviceName: e.target.value })}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-black text-slate-500 uppercase tracking-widest ml-1">Device ID (Unique Hardware ID)</label>
                                <input
                                    type="text" required className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none font-medium font-mono" placeholder="hw_123abc"
                                    value={deviceForm.deviceId} onChange={(e) => setDeviceForm({ ...deviceForm, deviceId: e.target.value })}
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-black text-slate-500 uppercase tracking-widest ml-1">Device Type</label>
                                <select
                                    required className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none font-medium"
                                    value={deviceForm.deviceType} onChange={(e) => setDeviceForm({ ...deviceForm, deviceType: e.target.value })}
                                >
                                    <option value="">Select Type</option>
                                    <option value="HEART_RATE_MONITOR">Heart Rate Monitor</option>
                                    <option value="BLOOD_PRESSURE">Blood Pressure Monitor</option>
                                    <option value="THERMOMETER">Smart Thermometer</option>
                                    <option value="OXYGEN_SENSOR">SpO2 Sensor</option>
                                    <option value="GENERAL_TELEMETRY">General Telemetry Node</option>
                                </select>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-black text-slate-500 uppercase tracking-widest ml-1">Public Key (For Encryption/Auth)</label>
                                <input
                                    type="text" required className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none font-medium font-mono text-sm" placeholder="0x..."
                                    value={deviceForm.publicKey} onChange={(e) => setDeviceForm({ ...deviceForm, publicKey: e.target.value })}
                                />
                            </div>
                        </div>
                        <button type="submit" disabled={loading} className="w-full py-4 text-lg mt-6 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-2xl shadow-lg shadow-indigo-200 transition-all disabled:opacity-50">
                            {loading ? 'Registering...' : 'Complete Registration'}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default AddDevice;
