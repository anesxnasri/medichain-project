import { useState, useEffect } from 'react';
import { ethers } from 'ethers';
import { useWeb3 } from '../contexts/Web3Context';
import AppointmentSystemABI from '../contracts/AppointmentSystem.json';
import { CONTRACT_ADDRESSES } from '../utils/constants';

const AssistantDashboard = () => {
    const { userRegistry, signer, account } = useWeb3();
    const [appointmentSystem, setAppointmentSystem] = useState(null);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });

    // Appointment Form
    const [bookingForm, setBookingForm] = useState({
        patientAddress: '',
        doctorAddress: '',
        date: '',
        time: '',
        notes: ''
    });

    useEffect(() => {
        if (signer && CONTRACT_ADDRESSES.APPOINTMENT_SYSTEM) {
            const contract = new ethers.Contract(
                CONTRACT_ADDRESSES.APPOINTMENT_SYSTEM,
                AppointmentSystemABI.abi,
                signer
            );
            setAppointmentSystem(contract);
        }
    }, [signer]);

    const handleBookAppointment = async (e) => {
        e.preventDefault();
        setLoading(true);
        setMessage({ type: '', text: '' });

        try {
            if (!ethers.isAddress(bookingForm.patientAddress) || !ethers.isAddress(bookingForm.doctorAddress)) {
                throw new Error('Invalid address format');
            }

            // Convert date/time to timestamp
            const dateTimeString = `${bookingForm.date}T${bookingForm.time}`;
            const timestamp = Math.floor(new Date(dateTimeString).getTime() / 1000);

            if (timestamp < Date.now() / 1000) {
                throw new Error('Appointment time must be in the future');
            }

            setMessage({ type: 'info', text: 'Booking appointment...' });

            const tx = await appointmentSystem.bookAppointment(
                bookingForm.patientAddress,
                bookingForm.doctorAddress,
                timestamp,
                bookingForm.notes
            );
            await tx.wait();

            setMessage({ type: 'success', text: 'Appointment booked successfully!' });
            setBookingForm({ patientAddress: '', doctorAddress: '', date: '', time: '', notes: '' });
        } catch (err) {
            console.error('Error booking appointment:', err);
            setMessage({ type: 'error', text: err.message || 'Booking failed' });
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-purple-50 py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-4xl mx-auto">
                <div className="text-center mb-12">
                    <div className="inline-block p-4 bg-purple-600 rounded-full mb-4 shadow-lg">
                        <svg className="w-12 h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                    </div>
                    <h1 className="text-3xl font-extrabold text-gray-900">Assistant Dashboard</h1>
                    <p className="mt-2 text-gray-600">Manage appointments and patient flow</p>
                </div>

                {/* Message Alert */}
                {message.text && (
                    <div className={`mb-6 p-4 rounded-md ${message.type === 'error' ? 'bg-red-50 text-red-700' :
                            message.type === 'success' ? 'bg-green-50 text-green-700' :
                                'bg-blue-50 text-blue-700'
                        }`}>
                        {message.text}
                    </div>
                )}

                {/* Booking Form */}
                <div className="bg-white shadow rounded-lg p-6">
                    <h3 className="text-lg font-medium text-gray-900 mb-6">Book New Appointment</h3>
                    <form onSubmit={handleBookAppointment} className="space-y-6">
                        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Patient Wallet Address</label>
                                <input
                                    type="text"
                                    required
                                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                    value={bookingForm.patientAddress}
                                    onChange={(e) => setBookingForm({ ...bookingForm, patientAddress: e.target.value })}
                                    placeholder="0x..."
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Doctor Wallet Address</label>
                                <input
                                    type="text"
                                    required
                                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                    value={bookingForm.doctorAddress}
                                    onChange={(e) => setBookingForm({ ...bookingForm, doctorAddress: e.target.value })}
                                    placeholder="0x..."
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Date</label>
                                <input
                                    type="date"
                                    required
                                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                    value={bookingForm.date}
                                    onChange={(e) => setBookingForm({ ...bookingForm, date: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Time</label>
                                <input
                                    type="time"
                                    required
                                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                    value={bookingForm.time}
                                    onChange={(e) => setBookingForm({ ...bookingForm, time: e.target.value })}
                                />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="block text-sm font-medium text-gray-700">Notes</label>
                                <textarea
                                    rows={3}
                                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                    value={bookingForm.notes}
                                    onChange={(e) => setBookingForm({ ...bookingForm, notes: e.target.value })}
                                    placeholder="Reason for visit..."
                                />
                            </div>
                        </div>
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 disabled:opacity-50"
                        >
                            {loading ? 'Booking...' : 'Book Appointment'}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default AssistantDashboard;
