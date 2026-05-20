import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useWeb3 } from '../../contexts/Web3Context';
import api, { setWalletHeader } from '../../utils/api';
import { Building, Plus, ArrowLeft, CheckCircle, AlertCircle, Cpu, Activity, Power } from 'lucide-react';

const RoomDetails = () => {
    const { roomId } = useParams();
    const { account } = useWeb3();
    const navigate = useNavigate();

    const [room, setRoom] = useState(null);
    const [devices, setDevices] = useState([]);
    const [fetching, setFetching] = useState(true);
    const [message, setMessage] = useState({ type: '', text: '' });

    useEffect(() => {
        if (account && roomId) {
            setWalletHeader(account);
            fetchRoomDetails();
        }
    }, [account, roomId]);

    const fetchRoomDetails = async () => {
        setFetching(true);
        try {
            const roomRes = await api.get(`/admin/rooms/${roomId}`);
            setRoom(roomRes.data);
            setDevices(roomRes.data.devices || []);
        } catch (err) {
            console.error("Error fetching room details:", err);
            setMessage({ type: 'error', text: 'Failed to load room details' });
        } finally {
            setFetching(false);
        }
    };

    const toggleDeviceStatus = async (deviceId, currentStatus) => {
        try {
            await api.patch(`/devices/${deviceId}`, {
                isActive: !currentStatus
            });
            fetchRoomDetails(); // Refresh list
        } catch (err) {
            setMessage({ type: 'error', text: 'Failed to update device status' });
        }
    };

    if (fetching) {
        return (
            <div className="min-h-screen bg-slate-50/50 pt-24 pb-12 flex justify-center items-center">
                <Activity className="animate-spin text-indigo-600" size={32} />
            </div>
        );
    }

    if (!room) {
        return (
            <div className="min-h-screen bg-slate-50/50 pt-24 pb-12 px-4 flex flex-col items-center">
                <AlertCircle size={48} className="text-red-500 mb-4" />
                <h2 className="text-2xl font-bold text-slate-900">Room Not Found</h2>
                <button onClick={() => navigate('/admin/rooms')} className="mt-6 text-indigo-600 font-bold hover:underline">
                    Back to Rooms
                </button>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-50/50 pt-24 pb-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-7xl mx-auto">
                {/* Header */}
                <div className="mb-8">
                    <button
                        onClick={() => navigate('/admin/rooms')}
                        className="mb-4 text-slate-500 hover:text-indigo-600 flex items-center gap-2 font-bold transition-colors"
                    >
                        <ArrowLeft size={16} /> Back to Rooms
                    </button>
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                        <div>
                            <h1 className="text-3xl font-black text-slate-900 tracking-tight">{room.name}</h1>
                            <p className="text-slate-500 font-medium flex items-center gap-2 mt-1">
                                <span className="px-2 py-0.5 bg-slate-200 rounded-md font-mono text-sm">{room.roomCode}</span>
                                Manage devices assigned to this room
                            </p>
                        </div>
                        <button
                            onClick={() => navigate(`/admin/rooms/${roomId}/devices/add`)}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-8 py-3.5 rounded-2xl flex items-center gap-2 transition-all shadow-lg shadow-indigo-200"
                        >
                            <Plus size={20} />
                            Add Device
                        </button>
                    </div>
                </div>

                {/* Status Messages */}
                {message.text && (
                    <div className={`mb-6 p-4 rounded-xl flex items-center gap-3 animate-slide-up border ${message.type === 'error' ? 'bg-red-50 text-red-700 border-red-100' : 'bg-emerald-50 text-emerald-700 border-emerald-100'}`}>
                        {message.type === 'error' ? <AlertCircle size={20} /> : <CheckCircle size={20} />}
                        <p className="font-semibold">{message.text}</p>
                    </div>
                )}

                <div className="space-y-6 fade-in">
                    <h3 className="text-xl font-bold text-slate-900">Assigned IoT Devices</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {devices.map((device) => (
                            <div key={device.id || device.deviceId} className="bg-white dark:bg-gray-800 p-6 rounded-3xl border border-slate-200 dark:border-gray-700 shadow-sm hover:shadow-md transition-all">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center">
                                        <Cpu size={24} />
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <div className={`w-2 h-2 rounded-full ${device.isActive ? 'bg-emerald-500' : 'bg-red-500'}`}></div>
                                        <span className={`text-xs font-black uppercase tracking-widest ${device.isActive ? 'text-emerald-600' : 'text-red-500'}`}>
                                            {device.isActive ? 'Active' : 'Inactive'}
                                        </span>
                                    </div>
                                </div>
                                <h4 className="font-black text-lg text-slate-900 mb-1">{device.deviceName}</h4>
                                <div className="space-y-2 mb-6">
                                    <p className="text-sm text-slate-500 font-medium">Type: <span className="font-bold text-slate-700">{device.deviceType}</span></p>
                                    <p className="text-sm text-slate-500 font-medium truncate">ID: <span className="font-mono text-xs">{device.deviceId}</span></p>
                                </div>
                                <div className="pt-4 border-t border-slate-100">
                                    <button
                                        onClick={() => toggleDeviceStatus(device.id || device.deviceId, device.isActive)}
                                        className={`w-full py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors ${device.isActive ? 'bg-red-50 text-red-600 hover:bg-red-100' : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'}`}
                                    >
                                        <Power size={16} />
                                        {device.isActive ? 'Deactivate' : 'Activate'}
                                    </button>
                                </div>
                            </div>
                        ))}
                        {devices.length === 0 && (
                            <div className="col-span-full p-12 text-center bg-white dark:bg-gray-800 rounded-3xl border-2 border-dashed border-slate-200 dark:border-gray-700">
                                <Cpu size={40} className="mx-auto text-slate-300 mb-4" />
                                <p className="text-slate-400 font-bold mb-2">No devices mapped to this room.</p>
                                <p className="text-slate-400 text-sm">Register a new IoT device to start monitoring.</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default RoomDetails;
