import React, { useState } from 'react';
import HeartRateChart from '../components/IoT/HeartRateChart';
import { ShieldCheck, ShieldAlert, User, MapPin, Battery } from 'lucide-react';

const IoTDashboard = ({ patientName = 'Unknown Patient', patientId = '---', patientProfileId: propPatientProfileId = '', deviceId = '---', currentHub = 'Offline' }) => {
    const [latestMetric, setLatestMetric] = useState(null);
    const patientProfileId = propPatientProfileId || patientId;

    return (
        <div className="bg-slate-50 p-4 md:p-8 rounded-2xl border border-slate-100 mb-8">
            <div className="max-w-6xl mx-auto">
                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-900">Patient Monitoring</h1>
                        <p className="text-slate-500">Real-time health telemetry from connected IoT devices</p>
                    </div>
                    <div className="flex gap-2">
                        <span className="px-4 py-2 bg-white rounded-xl shadow-sm text-sm font-medium text-slate-600 border border-slate-200">
                            System: Online
                        </span>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Main Chart Column */}
                    <div className="lg:col-span-2 space-y-6">
                        <HeartRateChart onDataUpdate={(data) => setLatestMetric(data)} />

                        <div className="grid grid-cols-2 gap-4">
                            <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Device ID</p>
                                <p className="font-bold text-slate-700">{latestMetric?.device_id || deviceId}</p>
                            </div>
                            <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Battery</p>
                                <div className="flex items-center gap-2">
                                    <Battery className="w-4 h-4 text-green-500" />
                                    <p className="font-bold text-slate-700">92%</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Metrics & Profile Column */}
                    <div className="space-y-6">
                        {/* Status Card */}
                        <div className={`p-6 rounded-2xl shadow-lg border ${latestMetric?.is_anomaly ? 'bg-red-50 border-red-100' : 'bg-blue-600 border-blue-500'} text-white`}>
                            <div className="flex justify-between items-start mb-4">
                                <div className="p-3 bg-white/20 rounded-xl backdrop-blur-sm">
                                    {latestMetric?.is_anomaly ? <ShieldAlert className="w-6 h-6" /> : <ShieldCheck className="w-6 h-6" />}
                                </div>
                                <span className="text-xs font-bold uppercase tracking-widest bg-white/20 px-2 py-1 rounded-md">
                                    {latestMetric?.is_anomaly ? 'Urgent' : 'Clear'}
                                </span>
                            </div>
                            <div className="mb-2">
                                <p className="text-sm opacity-80">Current Heart Rate</p>
                                <div className="flex items-baseline gap-2">
                                    <h2 className="text-5xl font-black">{latestMetric?.value || '--'}</h2>
                                    <span className="text-xl font-bold opacity-80">BPM</span>
                                </div>
                            </div>
                            <p className="text-sm font-medium">
                                {latestMetric?.is_anomaly ? 'Anomaly Detected: Protocol Initiated' : 'Vital signs within normal range'}
                            </p>
                        </div>

                        {/* Patient Info Card */}
                        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                            <h3 className="font-bold text-slate-800 mb-4">Patient Profile</h3>
                            <div className="space-y-4">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 bg-slate-100 rounded-full flex items-center justify-center">
                                        <User className="w-5 h-5 text-slate-500" />
                                    </div>
                                    <div>
                                        <p className="text-xs text-slate-400 font-medium tracking-tight">Name & ID</p>
                                        <p className="text-sm font-bold text-slate-700">{patientName} ({latestMetric?.patient_id || patientProfileId})</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 bg-slate-100 rounded-full flex items-center justify-center">
                                        <MapPin className="w-5 h-5 text-slate-500" />
                                    </div>
                                    <div>
                                        <p className="text-xs text-slate-400 font-medium tracking-tight">Current Hub</p>
                                        <p className="text-sm font-bold text-slate-700">{currentHub}</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default IoTDashboard;
