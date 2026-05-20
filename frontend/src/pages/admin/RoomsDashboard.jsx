import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWeb3 } from '../../contexts/Web3Context';
import api, { setWalletHeader } from '../../utils/api';
import { Building, Plus, Search, CheckCircle, AlertCircle, Eye, DoorOpen } from 'lucide-react';

const RoomsDashboard = () => {
    const { account } = useWeb3();
    const navigate = useNavigate();

    const [rooms, setRooms] = useState([]);
    const [loading, setLoading] = useState(false);
    const [fetching, setFetching] = useState(true);
    const [message, setMessage] = useState({ type: '', text: '' });

    // Modal State
    const [showAddRoomModal, setShowAddRoomModal] = useState(false);
    const [roomForm, setRoomForm] = useState({ name: '', roomCode: '' });

    useEffect(() => {
        if (account) {
            setWalletHeader(account);
            fetchRooms();
        }
    }, [account]);

    const fetchRooms = async () => {
        setFetching(true);
        try {
            // Adjust endpoint if necessary, assuming /rooms or /hospitals/rooms
            const response = await api.get('/admin/rooms');
            setRooms(response.data || []);
        } catch (err) {
            console.error("Error fetching rooms:", err);
            setRooms([]);
        } finally {
            setFetching(false);
        }
    };

    const handleAddRoom = async (e) => {
        e.preventDefault();
        setLoading(true);
        setMessage({ type: '', text: '' });

        try {
            await api.post('/admin/rooms', {
                name: roomForm.name,
                roomCode: roomForm.roomCode,
            });

            setMessage({ type: 'success', text: `Room ${roomForm.name} created successfully` });
            setShowAddRoomModal(false);
            setRoomForm({ name: '', roomCode: '' });
            fetchRooms();
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to create room' });
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-50/50 pt-24 pb-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-7xl mx-auto">
                {/* Header */}
                <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div>
                        <h1 className="text-3xl font-black text-slate-900 tracking-tight">Hospital Rooms</h1>
                        <p className="text-slate-500 font-medium flex items-center gap-2 mt-1">
                            <Building size={18} className="text-indigo-600" />
                            Manage hospital rooms and associated IoT devices
                        </p>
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
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="relative flex-1 max-w-md">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                            <input
                                type="text"
                                placeholder="Search rooms..."
                                className="w-full pl-12 pr-4 py-3 bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none font-medium transition-all dark:text-gray-100 dark:placeholder-gray-500"
                            />
                        </div>
                        <button
                            onClick={() => setShowAddRoomModal(true)}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-8 py-3.5 rounded-2xl flex items-center gap-2 transition-all shadow-lg shadow-indigo-200"
                        >
                            <Plus size={20} />
                            Add Room
                        </button>
                    </div>

                    <div className="bg-white dark:bg-gray-800 rounded-3xl border border-slate-200 dark:border-gray-700 overflow-hidden shadow-sm">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-50/80 dark:bg-gray-700/50 border-b border-slate-200 dark:border-gray-700">
                                    <th className="px-6 py-4 text-xs font-black text-slate-500 dark:text-gray-400 uppercase tracking-widest">Room Name</th>
                                    <th className="px-6 py-4 text-xs font-black text-slate-500 dark:text-gray-400 uppercase tracking-widest">Room Code</th>
                                    <th className="px-6 py-4 text-xs font-black text-slate-500 dark:text-gray-400 uppercase tracking-widest">Devices</th>
                                    <th className="px-6 py-4 text-xs font-black text-slate-500 dark:text-gray-400 uppercase tracking-widest text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-gray-700">
                                {rooms.map((room) => (
                                    <tr key={room.id} className="hover:bg-slate-50/50 dark:hover:bg-gray-700/50 transition-colors">
                                        <td className="px-6 py-5">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center font-bold">
                                                    <DoorOpen size={20} />
                                                </div>
                                                <div>
                                                    <p className="font-bold text-slate-900 dark:text-gray-100">{room.name}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-5">
                                            <span className="px-3 py-1 bg-slate-100 dark:bg-gray-700 text-slate-600 dark:text-gray-300 rounded-full text-xs font-bold font-mono">
                                                {room.roomCode}
                                            </span>
                                        </td>
                                        <td className="px-6 py-5">
                                            <span className="text-sm font-bold text-slate-600 dark:text-gray-400">
                                                {room.devices?.length || 0} Devices
                                            </span>
                                        </td>
                                        <td className="px-6 py-5 text-right">
                                            <button
                                                onClick={() => navigate(`/admin/rooms/${room.id}`)}
                                                className="px-4 py-2 bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 rounded-lg font-bold text-sm transition-all flex items-center gap-2 inline-flex"
                                            >
                                                <Eye size={16} />
                                                Details
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {rooms.length === 0 && !fetching && (
                            <div className="p-20 text-center">
                                <div className="w-16 h-16 bg-slate-50 dark:bg-gray-700 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-300 dark:text-gray-500">
                                    <Building size={32} />
                                </div>
                                <p className="text-slate-400 font-medium">No rooms created yet. Add one to get started.</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Add Room Modal */}
            {showAddRoomModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
                    <div className="bg-white dark:bg-gray-800 w-full max-w-xl rounded-[40px] shadow-2xl overflow-hidden animate-slide-up">
                        <div className="p-8 pb-0 flex items-center justify-between">
                            <div className="flex items-center gap-4">
                                <div className="p-3 bg-indigo-100 text-indigo-600 rounded-2xl">
                                    <Plus size={24} />
                                </div>
                                <div>
                                    <h3 className="text-2xl font-black text-slate-900 dark:text-gray-100">Add New Room</h3>
                                    <p className="text-slate-500 dark:text-gray-400 font-medium">Create a new hospital room</p>
                                </div>
                            </div>
                            <button onClick={() => setShowAddRoomModal(false)} className="text-slate-400 hover:text-slate-900 p-2">✕</button>
                        </div>

                        <form onSubmit={handleAddRoom} className="p-8 space-y-6">
                            <div className="space-y-4">
                                <div className="space-y-1.5">
                                    <label className="text-xs font-black text-slate-500 uppercase tracking-widest ml-1">Room Name</label>
                                    <input
                                        type="text" required className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none font-medium" placeholder="E.g., ICU 1"
                                        value={roomForm.name} onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-black text-slate-500 uppercase tracking-widest ml-1">Room Code</label>
                                    <input
                                        type="text" required className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none font-medium" placeholder="E.g., ICU-01"
                                        value={roomForm.roomCode} onChange={(e) => setRoomForm({ ...roomForm, roomCode: e.target.value })}
                                    />
                                </div>
                            </div>
                            <button type="submit" disabled={loading} className="w-full py-4 text-lg mt-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-2xl shadow-lg shadow-indigo-200 transition-all disabled:opacity-50">
                                {loading ? 'Creating...' : 'Create Room'}
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default RoomsDashboard;
