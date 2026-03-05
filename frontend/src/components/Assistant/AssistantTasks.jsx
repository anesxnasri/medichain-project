import React, { useState, useEffect } from 'react';
import { Calendar, CheckCircle, Clock, Phone, User } from 'lucide-react';
import api from '../../utils/api';
import { useWeb3 } from '../../contexts/Web3Context';

const AssistantTasks = () => {
    const { userInfo } = useWeb3();
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);

    const fetchTasks = async () => {
        if (!userInfo?.id) return;
        try {
            setLoading(true);
            const res = await api.get(`/assistant/requests?assistantId=${userInfo.id}`);
            setRequests(res.data);
        } catch (err) {
            console.error("Failed to fetch tasks", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchTasks();
    }, [userInfo]);

    const handleProcess = (req) => {
        // Logic to open booking modal would go here
        alert(`Process booking for ${req.patient.name} with ${req.doctor.name}`);
    };

    if (loading) return <div className="p-8 text-center text-slate-400">Loading tasks...</div>;

    return (
        <div className="space-y-4">
            <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                <Clock className="text-indigo-600" size={20} />
                Pending Requests (Inbox)
            </h3>
            
            {requests.length === 0 ? (
                <div className="p-8 bg-slate-50 rounded-2xl text-center text-slate-400">
                    No pending appointment requests. Good job!
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {requests.map(req => (
                        <div key={req.id} className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
                            <div className="flex justify-between items-start mb-3">
                                <div>
                                    <h4 className="font-bold text-slate-900">{req.patient.name}</h4>
                                    <p className="text-xs text-slate-500">{req.patient.email || 'No Email'}</p>
                                </div>
                                <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${
                                    req.priority === 'ASAP' ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-600'
                                }`}>
                                    {req.priority}
                                </span>
                            </div>
                            
                            <div className="space-y-2 mb-4">
                                <p className="text-sm text-slate-600 flex items-center gap-2">
                                    <User size={14} className="text-slate-400" />
                                    Dr. {req.doctor.name}
                                </p>
                                <p className="text-sm text-slate-600 flex items-center gap-2">
                                    <Calendar size={14} className="text-slate-400" />
                                    Timeframe: <span className="font-medium">{req.timeframe}</span>
                                </p>
                                {req.notes && (
                                    <div className="p-2 bg-slate-50 rounded-lg text-xs text-slate-500 italic">
                                        "{req.notes}"
                                    </div>
                                )}
                            </div>

                            <button 
                                onClick={() => handleProcess(req)}
                                className="w-full py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-bold shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-colors"
                            >
                                Process Booking
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default AssistantTasks;
