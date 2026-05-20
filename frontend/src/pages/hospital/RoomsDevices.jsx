import React, { useState, useEffect } from 'react';
import {
    LayoutDashboard,
    Building,
    Plus,
    Search,
    Cpu,
    Activity,
    ChevronRight,
    Wifi,
    Settings,
    MoreVertical,
    X,
    Loader2
} from 'lucide-react';
import api from '../../utils/api';

const RoomsDevices = () => {
    const [searchTerm, setSearchTerm] = useState('');
    const [rooms, setRooms] = useState([]);
    const [devices, setDevices] = useState([]);
    const [loading, setLoading] = useState(true);

    // Modals
    const [isAddRoomOpen, setIsAddRoomOpen] = useState(false);
    const [isAddDeviceOpen, setIsAddDeviceOpen] = useState(false);
    const [isDetailsOpen, setIsDetailsOpen] = useState(false);
    const [currentDetailsRoom, setCurrentDetailsRoom] = useState(null);
    const [selectedRoomId, setSelectedRoomId] = useState(null);
    const [submitting, setSubmitting] = useState(false);

    const handleToggleDevice = async (deviceId) => {
        try {
            await api.patch(`/admin/iot/devices/${deviceId}/activate`);
            fetchData();
        } catch (err) {
            alert("Failed to update status: " + (err.response?.data?.message || err.message));
        }
    };

    // Forms
    const [roomForm, setRoomForm] = useState({ name: '', roomCode: '' });
    const [deviceForm, setDeviceForm] = useState({ deviceId: '', deviceName: '', deviceType: 'HEART_RATE_MONITOR', publicKey: '' });

    const fetchData = async () => {
        try {
            setLoading(true);
            const [roomsRes, devicesRes] = await Promise.all([
                api.get('/admin/rooms'),
                api.get('/admin/iot/devices')
            ]);
            setRooms(roomsRes.data || []);
            setDevices(devicesRes.data || []);
        } catch (error) {
            console.error("Error fetching rooms and devices:", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const handleCreateRoom = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            // hospitalId is added automatically by backend based on auth
            await api.post('/admin/rooms', roomForm);
            setIsAddRoomOpen(false);
            setRoomForm({ name: '', roomCode: '' });
            fetchData();
        } catch (err) {
            const errorMsg = err.response?.data?.message;
            const finalMsg = Array.isArray(errorMsg) ? errorMsg.join(", ") : errorMsg || err.message;
            alert("⚠️ Room Creation Refused: " + finalMsg);
        } finally {
            setSubmitting(false);
        }
    };

    const handleCreateDevice = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            await api.post('/admin/iot/devices/register', {
                ...deviceForm,
                roomId: selectedRoomId
            });
            setIsAddDeviceOpen(false);
            setDeviceForm({ deviceId: '', deviceName: '', deviceType: 'HEART_RATE_MONITOR', publicKey: '' });
            fetchData();
        } catch (err) {
            const errorMsg = err.response?.data?.message;
            const finalMsg = Array.isArray(errorMsg) ? errorMsg.join(", ") : errorMsg || err.message;
            alert("❌ Device Registration Failed: " + finalMsg);
        } finally {
            setSubmitting(false);
        }
    };

    const displayRooms = rooms.filter(r => r.name.toLowerCase().includes(searchTerm.toLowerCase()) || r.roomCode.toLowerCase().includes(searchTerm.toLowerCase()));

    return (
        <div className="space-y-8 animate-fade-in">
            {/* Header Section */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-white p-8 rounded-[2.5rem] shadow-sm border border-slate-100">
                <div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight">Rooms & Devices</h1>
                    <p className="text-slate-500 font-medium mt-1 flex items-center gap-2">
                        <Building size={18} className="text-indigo-600" />
                        Infrastructure management hub for hospital assets
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <div className="relative">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                        <input
                            type="text"
                            placeholder="Search infrastructure..."
                            className="pl-12 pr-6 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none font-medium w-64 transition-all"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                    <button onClick={() => setIsAddRoomOpen(true)} className="bg-indigo-600 hover:bg-indigo-700 text-white font-black px-8 py-4 rounded-2xl flex items-center gap-3 transition-all shadow-xl shadow-indigo-100 active:scale-95">
                        <Plus size={20} />
                        Add Room
                    </button>
                </div>
            </div>

            {/* Stats Overview */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {[
                    { label: 'Total Rooms', value: rooms.length.toString(), icon: Building, color: 'text-indigo-600', bg: 'bg-indigo-50' },
                    { label: 'Registered Devices', value: devices.length.toString(), icon: Cpu, color: 'text-emerald-600', bg: 'bg-emerald-50' },
                    { label: 'Active Devices', value: devices.filter(d => d.isActive).length.toString(), icon: Activity, color: 'text-amber-600', bg: 'bg-amber-50' },
                ].map((stat, i) => (
                    <div key={i} className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
                        <div>
                            <p className="text-xs font-black text-slate-400 uppercase tracking-widest">{stat.label}</p>
                            <p className="text-2xl font-black text-slate-900 mt-1">{stat.value}</p>
                        </div>
                        <div className={`w-12 h-12 ${stat.bg} ${stat.color} rounded-2xl flex items-center justify-center`}>
                            <stat.icon size={24} />
                        </div>
                    </div>
                ))}
            </div>

            {/* Main Content: Grid of Rooms */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {loading ? (
                    <div className="col-span-full py-12 flex justify-center text-indigo-500">
                        <Loader2 className="animate-spin" size={40} />
                    </div>
                ) : displayRooms.map((room) => {
                    const roomDevices = devices.filter(d => d.roomId === room.id);
                    const activeCount = roomDevices.filter(d => d.isActive).length;
                    const status = activeCount > 0 ? 'Active' : roomDevices.length > 0 ? 'Pending' : 'Idle';

                    return (
                        <div key={room.id} className="group bg-white rounded-[2.5rem] border border-slate-100 shadow-sm hover:shadow-xl hover:shadow-indigo-500/5 transition-all duration-500 overflow-hidden">
                            <div className="p-8">
                                <div className="flex justify-between items-start mb-6">
                                    <div className="flex items-center gap-4">
                                        <div className="w-14 h-14 bg-slate-50 text-slate-400 group-hover:bg-indigo-50 group-hover:text-indigo-600 rounded-[1.25rem] flex items-center justify-center transition-colors">
                                            <Building size={28} />
                                        </div>
                                        <div>
                                            <h3 className="text-xl font-black text-slate-900">{room.name}</h3>
                                            <span className="font-mono text-xs font-bold text-slate-400 uppercase tracking-widest bg-slate-50 px-2 py-0.5 rounded mt-1 inline-block">
                                                {room.roomCode}
                                            </span>
                                        </div>
                                    </div>
                                    <button className="p-2 text-slate-300 hover:text-slate-600 transition-colors">
                                        <MoreVertical size={20} />
                                    </button>
                                </div>

                                <div className="grid grid-cols-2 gap-4 mb-8">
                                    <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100/50">
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Registered Devices</p>
                                        <div className="flex items-center gap-2">
                                            <Cpu size={16} className="text-indigo-500" />
                                            <span className="text-lg font-black text-slate-700">{roomDevices.length} Nodes</span>
                                        </div>
                                    </div>
                                    <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100/50">
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Active Now</p>
                                        <div className="flex items-center gap-2">
                                            <Activity size={16} className="text-emerald-500" />
                                            <span className="text-lg font-black text-slate-700">{activeCount} Nodes</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex gap-3">
                                    <button
                                        onClick={() => { setCurrentDetailsRoom(room); setIsDetailsOpen(true); }}
                                        className="flex-1 py-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 font-bold rounded-xl text-sm transition-all flex items-center justify-center gap-2"
                                    >
                                        <Eye size={16} />
                                        View Details
                                    </button>
                                    <button onClick={() => { setSelectedRoomId(room.id); setIsAddDeviceOpen(true); }} className="flex-1 py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-sm transition-all flex items-center justify-center gap-2">
                                        <Plus size={16} />
                                        Add Device
                                    </button>
                                </div>
                            </div>

                            {/* Status bar */}
                            <div className={`h-1.5 w-full ${status === 'Active' ? 'bg-emerald-500' :
                                status === 'Pending' ? 'bg-amber-500' : 'bg-slate-200'
                                }`}></div>
                        </div>
                    )
                })}
            </div>

            {/* Add Room Modal */}
            {isAddRoomOpen && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-[2.5rem] w-full max-w-xl shadow-2xl p-8 animate-in fade-in zoom-in duration-200">
                        <div className="flex justify-between items-center mb-6">
                            <h2 className="text-2xl font-black text-slate-900">Add New Room</h2>
                            <button onClick={() => setIsAddRoomOpen(false)} className="text-slate-400 hover:text-slate-600">
                                <X size={24} />
                            </button>
                        </div>
                        <form onSubmit={handleCreateRoom} className="space-y-6">
                            <div>
                                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Room Name</label>
                                <input
                                    required
                                    type="text"
                                    placeholder="e.g. ICU Unit A"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 mt-2 focus:ring-2 focus:ring-indigo-500 outline-none"
                                    value={roomForm.name}
                                    onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Room Code</label>
                                <input
                                    required
                                    type="text"
                                    placeholder="e.g. ICU-A1"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 mt-2 focus:ring-2 focus:ring-indigo-500 outline-none"
                                    value={roomForm.roomCode}
                                    onChange={(e) => setRoomForm({ ...roomForm, roomCode: e.target.value })}
                                />
                            </div>
                            <button disabled={submitting} type="submit" className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-black py-4 rounded-2xl flex justify-center items-center gap-2 transition-all">
                                {submitting ? <Loader2 className="animate-spin" size={20} /> : 'Create Room'}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* Add Device Modal */}
            {isAddDeviceOpen && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-[2.5rem] w-full max-w-xl shadow-2xl p-8 animate-in fade-in zoom-in duration-200">
                        <div className="flex justify-between items-center mb-6">
                            <h2 className="text-2xl font-black text-slate-900">Add IoT Device</h2>
                            <button onClick={() => setIsAddDeviceOpen(false)} className="text-slate-400 hover:text-slate-600">
                                <X size={24} />
                            </button>
                        </div>
                        <form onSubmit={handleCreateDevice} className="space-y-4">
                            <div>
                                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Device UUID</label>
                                <input required type="text" placeholder="Unique identifier" className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 mt-1 outline-none" value={deviceForm.deviceId} onChange={(e) => setDeviceForm({ ...deviceForm, deviceId: e.target.value })} />
                            </div>
                            <div>
                                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Device Name</label>
                                <input required type="text" placeholder="e.g. Pulse Oximeter #3" className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 mt-1 outline-none" value={deviceForm.deviceName} onChange={(e) => setDeviceForm({ ...deviceForm, deviceName: e.target.value })} />
                            </div>
                            <div>
                                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Device Type</label>
                                <select required className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 mt-1 outline-none" value={deviceForm.deviceType} onChange={(e) => setDeviceForm({ ...deviceForm, deviceType: e.target.value })}>
                                    <option value="HEART_RATE_MONITOR">Heart Rate Monitor</option>
                                    <option value="OXYGEN_SENSOR">SpO2 Sensor</option>
                                    <option value="BLOOD_PRESSURE">Blood Pressure</option>
                                    <option value="THERMOMETER">Thermometer</option>
                                    <option value="RESPIRATORY_RATE">Respiratory Rate</option>
                                </select>
                            </div>
                            <div>
                                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Public Key (Ed25519 Hex)</label>
                                <input required type="text" placeholder="Hex string representing public key" className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 mt-1 outline-none font-mono text-sm" value={deviceForm.publicKey} onChange={(e) => setDeviceForm({ ...deviceForm, publicKey: e.target.value })} />
                            </div>
                            <button disabled={submitting} type="submit" className="w-full bg-slate-900 hover:bg-slate-800 text-white font-black py-4 rounded-2xl flex justify-center items-center gap-2 mt-4 transition-all">
                                {submitting ? <Loader2 className="animate-spin" size={20} /> : 'Register Device'}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* Room Details Modal */}
            {isDetailsOpen && currentDetailsRoom && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
                    <div className="bg-white rounded-[2.5rem] w-full max-w-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 flex flex-col my-8">
                        <div className="p-8 bg-slate-50 border-b border-slate-100 flex items-center justify-between shrink-0">
                            <div>
                                <h2 className="text-2xl font-black text-slate-900 tracking-tight">{currentDetailsRoom.name}</h2>
                                <p className="text-[10px] font-bold text-indigo-600 font-mono uppercase tracking-[0.2em] mt-1.5 bg-indigo-50 px-2 py-0.5 rounded-lg inline-block">{currentDetailsRoom.roomCode}</p>
                            </div>
                            <button onClick={() => setIsDetailsOpen(false)} className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-all hover:rotate-90">
                                <X size={20} />
                            </button>
                        </div>

                        <div className="p-8">
                            <div className="flex items-center justify-between mb-8">
                                <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                    <Cpu size={14} className="text-indigo-500" />
                                    Managed IoT Nodes
                                </h3>
                                <span className="bg-indigo-600 text-white px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest shadow-lg shadow-indigo-100">
                                    {(devices.filter(d => d.roomId === currentDetailsRoom.id)).length} Nodes
                                </span>
                            </div>

                            <div className="grid grid-cols-1 gap-4 max-h-[40vh] overflow-y-auto pr-4 custom-scrollbar">
                                {(devices.filter(d => d.roomId === currentDetailsRoom.id)).map(device => (
                                    <div key={device.id} className="group flex items-center justify-between p-5 bg-white rounded-3xl border border-slate-100 hover:border-indigo-100 hover:shadow-sm transition-all duration-300">
                                        <div className="flex items-center gap-4">
                                            <div className="w-14 h-14 bg-slate-50 group-hover:bg-indigo-50 rounded-2xl flex items-center justify-center text-slate-400 group-hover:text-indigo-600 transition-colors">
                                                <Cpu size={28} />
                                            </div>
                                            <div>
                                                <p className="font-black text-slate-900 leading-tight">{device.deviceName}</p>
                                                <div className="flex items-center gap-2 mt-1.5">
                                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest bg-slate-50 px-2 py-0.5 rounded">{device.deviceType}</span>
                                                    <span className="text-[10px] font-mono text-slate-300">#{device.deviceId.substring(0, 8)}</span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <button
                                                onClick={() => handleToggleDevice(device.id)}
                                                className={`px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all ${device.isActive ? 'bg-red-50 text-red-600 hover:bg-red-100' : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'}`}
                                            >
                                                {device.isActive ? 'Deactivate' : 'Activate'}
                                            </button>
                                            <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-2xl">
                                                <div className={`w-2 h-2 rounded-full ${device.isActive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`}></div>
                                                <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                                                    {device.isActive ? 'Online' : 'Standby'}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                ))}

                                {(devices.filter(d => d.roomId === currentDetailsRoom.id)).length === 0 && (
                                    <div className="text-center py-16 bg-slate-50 rounded-[2.5rem] border border-dashed border-slate-200">
                                        <Activity size={40} className="mx-auto text-slate-300 mb-4 opacity-20" />
                                        <p className="text-slate-500 font-bold tracking-tight">No devices registered</p>
                                        <p className="text-slate-400 text-xs font-medium mt-1">This room has no telemetry nodes assigned.</p>
                                        <button
                                            onClick={() => { setIsDetailsOpen(false); setSelectedRoomId(currentDetailsRoom.id); setIsAddDeviceOpen(true); }}
                                            className="bg-white border border-slate-200 text-indigo-600 font-black text-[10px] uppercase tracking-widest px-6 py-3 rounded-xl mt-6 hover:bg-indigo-50 transition-all shadow-sm active:scale-95"
                                        >
                                            + Register Room Node
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="p-8 bg-slate-50 border-t border-slate-100 flex gap-4">
                            <button
                                onClick={() => { setIsDetailsOpen(false); setSelectedRoomId(currentDetailsRoom.id); setIsAddDeviceOpen(true); }}
                                className="flex-1 bg-indigo-600 text-white font-black py-4 rounded-2xl transition-all shadow-xl shadow-indigo-100 hover:bg-indigo-700 active:scale-95 flex items-center justify-center gap-2"
                            >
                                <Plus size={20} />
                                Add Device
                            </button>
                            <button
                                onClick={() => setIsDetailsOpen(false)}
                                className="px-8 bg-white border border-slate-200 text-slate-600 font-black py-4 rounded-2xl hover:bg-slate-100 transition-all active:scale-95"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

// Simple Eye icon fallback if not in lucide
const Eye = ({ size, className }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
    >
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
        <circle cx="12" cy="12" r="3" />
    </svg>
);

export default RoomsDevices;
