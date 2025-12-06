import { useState } from 'react';
import { useWeb3 } from '../contexts/Web3Context';
import { ROLES } from '../utils/constants';
import { ethers } from 'ethers';

const SuperAdminDashboard = () => {
    const { userRegistry, account } = useWeb3();
    const [hospitalData, setHospitalData] = useState({
        adminAddress: '',
        name: '',
        location: ''
    });
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });

    const handleRegisterHospital = async (e) => {
        e.preventDefault();
        setLoading(true);
        setMessage({ type: '', text: '' });

        try {
            if (!ethers.isAddress(hospitalData.adminAddress)) {
                throw new Error('Invalid Ethereum address');
            }

            const tx = await userRegistry.registerHospital(
                hospitalData.adminAddress,
                hospitalData.name,
                hospitalData.location
            );

            setMessage({ type: 'info', text: 'Transaction submitted. Waiting for confirmation...' });
            await tx.wait();

            setMessage({ type: 'success', text: 'Hospital registered successfully!' });
            setHospitalData({ adminAddress: '', name: '', location: '' });
        } catch (err) {
            console.error('Error registering hospital:', err);
            setMessage({ type: 'error', text: err.message || 'Failed to register hospital' });
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 py-12">
            <div className="max-w-4xl mx-auto px-4">
                {/* Header */}
                <div className="text-center mb-12 animate-fade-in">
                    <div className="inline-block p-4 bg-gradient-to-r from-blue-500 to-purple-600 rounded-2xl mb-4 shadow-xl">
                        <svg className="w-12 h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                        </svg>
                    </div>
                    <h1 className="text-4xl font-bold text-gray-900 mb-2">Super Admin Dashboard</h1>
                    <p className="text-gray-600">Manage hospitals and system-wide settings</p>
                </div>

                {/* Register Hospital Card */}
                <div className="card animate-slide-up">
                    <div className="card-header">
                        <h2 className="text-2xl font-bold text-gray-900 flex items-center">
                            <svg className="w-6 h-6 mr-2 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                            </svg>
                            Register New Hospital
                        </h2>
                    </div>

                    <form onSubmit={handleRegisterHospital} className="space-y-6">
                        <div>
                            <label className="label">
                                <span className="flex items-center">
                                    <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                    </svg>
                                    Hospital Admin Address
                                </span>
                            </label>
                            <input
                                type="text"
                                className="input-field"
                                placeholder="0x..."
                                value={hospitalData.adminAddress}
                                onChange={(e) => setHospitalData({ ...hospitalData, adminAddress: e.target.value })}
                                required
                            />
                        </div>

                        <div>
                            <label className="label">
                                <span className="flex items-center">
                                    <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                                    </svg>
                                    Hospital Name
                                </span>
                            </label>
                            <input
                                type="text"
                                className="input-field"
                                placeholder="City General Hospital"
                                value={hospitalData.name}
                                onChange={(e) => setHospitalData({ ...hospitalData, name: e.target.value })}
                                required
                            />
                        </div>

                        <div>
                            <label className="label">
                                <span className="flex items-center">
                                    <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                    </svg>
                                    Location
                                </span>
                            </label>
                            <input
                                type="text"
                                className="input-field"
                                placeholder="123 Main St, City, Country"
                                value={hospitalData.location}
                                onChange={(e) => setHospitalData({ ...hospitalData, location: e.target.value })}
                                required
                            />
                        </div>

                        {message.text && (
                            <div className={`p-4 rounded-lg ${message.type === 'success' ? 'bg-green-50 text-green-800 border border-green-200' :
                                    message.type === 'error' ? 'bg-red-50 text-red-800 border border-red-200' :
                                        'bg-blue-50 text-blue-800 border border-blue-200'
                                } animate-fade-in`}>
                                <div className="flex items-center">
                                    {message.type === 'success' && (
                                        <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
                                            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                                        </svg>
                                    )}
                                    {message.type === 'error' && (
                                        <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
                                            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                                        </svg>
                                    )}
                                    <span>{message.text}</span>
                                </div>
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="btn-primary w-full"
                        >
                            {loading ? (
                                <>
                                    <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white inline" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                    Processing...
                                </>
                            ) : (
                                <>
                                    <svg className="w-5 h-5 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                    </svg>
                                    Register Hospital
                                </>
                            )}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default SuperAdminDashboard;
