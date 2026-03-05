import React, { useState, useEffect } from 'react';
import { UserPlus, Mail, Phone, User, CheckCircle, Loader2, Stethoscope } from 'lucide-react';
import api from '../../utils/api';

const RegisterPatient = () => {
    const [form, setForm] = useState({
        fullName: '',
        email: '',
        phone: '',
        doctorId: ''
    });
    const [doctors, setDoctors] = useState([]);
    const [loading, setLoading] = useState(false);
    const [fetchingDoctors, setFetchingDoctors] = useState(true);
    const [success, setSuccess] = useState(false);

    useEffect(() => {
        const fetchDoctors = async () => {
            try {
                const response = await api.get('/assistant/doctors');
                setDoctors(response.data);
                if (response.data.length > 0) {
                    setForm(prev => ({ ...prev, doctorId: response.data[0].id }));
                }
            } catch (err) {
                console.error("Failed to fetch doctors:", err);
            } finally {
                setFetchingDoctors(false);
            }
        };
        fetchDoctors();
    }, []);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!form.doctorId) {
            alert("Please select a doctor.");
            return;
        }
        setLoading(true);
        try {
            await api.post('/assistant/invite', form);
            setSuccess(true);
            setForm({ fullName: '', email: '', phone: '', doctorId: doctors[0]?.id || '' });
            setTimeout(() => setSuccess(false), 3000); // Reset success after 3s
        } catch (err) {
            console.error(err);
            alert("Failed to send invitation. Check fields.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="max-w-lg mx-auto">
            <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2">
                <UserPlus className="text-indigo-600" size={20} />
                Register New Patient
            </h3>

            <div className="bg-white p-8 rounded-[2rem] shadow-xl shadow-slate-200/50 border border-slate-100">
                {success ? (
                    <div className="text-center py-10 animate-fade-in">
                        <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
                            <CheckCircle size={32} />
                        </div>
                        <h4 className="text-xl font-black text-slate-900 mb-2">Invitation Sent!</h4>
                        <p className="text-slate-500">The patient has received an email with setup instructions.</p>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-6">
                        <div className="space-y-2">
                            <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Full Name</label>
                            <div className="relative group">
                                <User className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors" size={20} />
                                <input
                                    type="text"
                                    required
                                    className="input-premium pl-12"
                                    placeholder="e.g. Jane Doe"
                                    value={form.fullName}
                                    onChange={e => setForm({ ...form, fullName: e.target.value })}
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Email Address</label>
                            <div className="relative group">
                                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors" size={20} />
                                <input
                                    type="email"
                                    required
                                    className="input-premium pl-12"
                                    placeholder="jane@example.com"
                                    value={form.email}
                                    onChange={e => setForm({ ...form, email: e.target.value })}
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Phone Number</label>
                            <div className="relative group">
                                <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors" size={20} />
                                <input
                                    type="tel"
                                    required
                                    className="input-premium pl-12"
                                    placeholder="+213 555 123 456"
                                    value={form.phone}
                                    onChange={e => setForm({ ...form, phone: e.target.value })}
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Assign to Doctor</label>
                            <div className="relative group">
                                <Stethoscope className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors" size={20} />
                                <select
                                    required
                                    className="input-premium pl-12 appearance-none bg-white"
                                    value={form.doctorId}
                                    onChange={e => setForm({ ...form, doctorId: e.target.value })}
                                    disabled={fetchingDoctors}
                                >
                                    <option value="" disabled>Select a doctor</option>
                                    {doctors.map(doc => (
                                        <option key={doc.id} value={doc.id}>
                                            Dr. {doc.name} - {doc.specialization}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            {fetchingDoctors && <p className="text-[10px] text-indigo-500 pl-1">Loading doctors...</p>}
                            {!fetchingDoctors && doctors.length === 0 && (
                                <p className="text-[10px] text-red-500 pl-1">No doctors available. Assign a doctor to this assistant first.</p>
                            )}
                        </div>

                        <button
                            type="submit"
                            disabled={loading || doctors.length === 0}
                            className="w-full btn-primary py-4 rounded-xl shadow-xl shadow-indigo-200 flex items-center justify-center gap-2 mt-4"
                        >
                            {loading ? <Loader2 className="animate-spin" /> : 'Send Invitation'}
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
};

export default RegisterPatient;
