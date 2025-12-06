import { useState, useEffect } from 'react';
import { useWeb3 } from '../contexts/Web3Context';
import { formatDate } from '../utils/constants';
import { fetchFromIPFS } from '../utils/ipfs';

const PatientDashboard = () => {
    const { medicalRecords, account, userInfo } = useWeb3();
    const [activeTab, setActiveTab] = useState('records');
    const [myRecords, setMyRecords] = useState([]);
    const [doctorAddress, setDoctorAddress] = useState('');
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });
    const [patientProfile, setPatientProfile] = useState(null);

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

    useEffect(() => {
        if (account && medicalRecords && activeTab === 'records') {
            loadMyRecords();
        }
    }, [account, medicalRecords, activeTab]);

    const loadMyRecords = async () => {
        try {
            setLoading(true);
            const recordHashes = await medicalRecords.getPatientRecords(account);

            const records = await Promise.all(
                recordHashes.map(async (hash) => {
                    const record = await medicalRecords.getMedicalRecord(hash);

                    // Fetch details from IPFS
                    let ipfsData = {};
                    try {
                        ipfsData = await fetchFromIPFS(record.ipfsHash);
                    } catch (e) {
                        console.error("Failed to fetch IPFS data for", record.ipfsHash);
                        ipfsData = { diagnosis: 'Error loading data', medications: 'Error loading data' };
                    }

                    return {
                        hash,
                        patient: record.patient,
                        doctor: record.doctor,
                        diagnosis: ipfsData.diagnosis,
                        medications: ipfsData.medications,
                        createdAt: record.createdAt
                    };
                })
            );

            setMyRecords(records);
        } catch (err) {
            console.error('Error loading records:', err);
            setMessage({ type: 'error', text: 'Failed to load records' });
        } finally {
            setLoading(false);
        }
    };

    const handleGrantAccess = async (e) => {
        e.preventDefault();
        setLoading(true);
        setMessage({ type: '', text: '' });

        try {
            const tx = await medicalRecords.grantAccess(doctorAddress);
            setMessage({ type: 'info', text: 'Granting access...' });
            await tx.wait();

            setMessage({ type: 'success', text: 'Access granted successfully!' });
            setDoctorAddress('');
        } catch (err) {
            console.error('Error granting access:', err);
            setMessage({ type: 'error', text: err.message || 'Failed to grant access' });
        } finally {
            setLoading(false);
        }
    };

    const handleRevokeAccess = async (e) => {
        e.preventDefault();
        setLoading(true);
        setMessage({ type: '', text: '' });

        try {
            const tx = await medicalRecords.revokeAccess(doctorAddress);
            setMessage({ type: 'info', text: 'Revoking access...' });
            await tx.wait();

            setMessage({ type: 'success', text: 'Access revoked successfully!' });
            setDoctorAddress('');
        } catch (err) {
            console.error('Error revoking access:', err);
            setMessage({ type: 'error', text: err.message || 'Failed to revoke access' });
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-pink-50 via-white to-purple-50 py-12">
            <div className="max-w-6xl mx-auto px-4">
                {/* Header */}
                <div className="text-center mb-12 animate-fade-in">
                    <div className="inline-block p-4 bg-gradient-to-r from-pink-500 to-purple-600 rounded-2xl mb-4 shadow-xl">
                        <svg className="w-12 h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                        </svg>
                    </div>
                    <h1 className="text-4xl font-bold text-gray-900 mb-2">
                        {patientProfile ? patientProfile.fullName : 'Patient Dashboard'}
                    </h1>
                    {patientProfile && (
                        <div className="flex justify-center gap-4 mt-2 text-sm text-gray-600">
                            <span className="bg-pink-100 text-pink-800 px-3 py-1 rounded-full">
                                Blood Type: {patientProfile.bloodType}
                            </span>
                            <span className="bg-purple-100 text-purple-800 px-3 py-1 rounded-full">
                                DOB: {patientProfile.dob}
                            </span>
                        </div>
                    )}
                    <p className="text-gray-600 mt-4">View your medical records and manage access</p>
                </div>

                {/* Tabs */}
                <div className="flex space-x-1 bg-gray-100 p-1 rounded-xl mb-8 animate-slide-up">
                    <button
                        onClick={() => setActiveTab('records')}
                        className={`flex-1 py-3 px-4 rounded-lg font-medium transition-all ${activeTab === 'records'
                            ? 'bg-white text-pink-600 shadow-md'
                            : 'text-gray-600 hover:text-gray-900'
                            }`}
                    >
                        <svg className="w-5 h-5 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                        My Records
                    </button>
                    <button
                        onClick={() => setActiveTab('access')}
                        className={`flex-1 py-3 px-4 rounded-lg font-medium transition-all ${activeTab === 'access'
                            ? 'bg-white text-pink-600 shadow-md'
                            : 'text-gray-600 hover:text-gray-900'
                            }`}
                    >
                        <svg className="w-5 h-5 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                        </svg>
                        Manage Access
                    </button>
                </div>

                {/* My Records Tab */}
                {activeTab === 'records' && (
                    <div className="card animate-slide-up">
                        <div className="card-header">
                            <h2 className="text-2xl font-bold text-gray-900">My Medical Records</h2>
                            <button onClick={loadMyRecords} className="btn-secondary">
                                <svg className="w-5 h-5 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                </svg>
                                Refresh
                            </button>
                        </div>

                        {loading ? (
                            <div className="text-center py-12">
                                <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-pink-600"></div>
                                <p className="mt-4 text-gray-600">Loading records...</p>
                            </div>
                        ) : myRecords.length === 0 ? (
                            <div className="text-center py-12">
                                <svg className="w-16 h-16 mx-auto text-gray-300 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                </svg>
                                <p className="text-gray-500">No medical records yet</p>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {myRecords.map((record, index) => (
                                    <div key={index} className="border-l-4 border-pink-500 bg-gradient-to-r from-pink-50 to-white rounded-lg p-6 hover:shadow-lg transition-all">
                                        <div className="flex justify-between items-start mb-4">
                                            <div>
                                                <h3 className="text-lg font-bold text-gray-900 mb-1">Record #{index + 1}</h3>
                                                <p className="text-sm text-gray-500">
                                                    Created: {formatDate(record.createdAt)}
                                                </p>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-xs text-gray-500">Doctor</p>
                                                <p className="text-sm font-mono text-gray-700">{record.doctor.slice(0, 10)}...</p>
                                            </div>
                                        </div>

                                        <div className="bg-white rounded-lg p-4 space-y-3">
                                            <div>
                                                <h4 className="text-sm font-semibold text-gray-900 mb-1 flex items-center">
                                                    <svg className="w-4 h-4 mr-2 text-pink-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                                                    </svg>
                                                    Diagnosis:
                                                </h4>
                                                <p className="text-gray-700 pl-6">{record.diagnosis}</p>
                                            </div>
                                            {record.medications && (
                                                <div>
                                                    <h4 className="text-sm font-semibold text-gray-900 mb-1 flex items-center">
                                                        <svg className="w-4 h-4 mr-2 text-pink-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
                                                        </svg>
                                                        Medications:
                                                    </h4>
                                                    <p className="text-gray-700 pl-6">{record.medications}</p>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* Manage Access Tab */}
                {activeTab === 'access' && (
                    <div className="grid md:grid-cols-2 gap-6 animate-slide-up">
                        {/* Grant Access */}
                        <div className="card">
                            <div className="card-header">
                                <h2 className="text-xl font-bold text-gray-900">Grant Access</h2>
                            </div>
                            <form onSubmit={handleGrantAccess} className="space-y-4">
                                <div>
                                    <label className="label">Doctor Address</label>
                                    <input
                                        type="text"
                                        className="input-field"
                                        placeholder="0x..."
                                        value={doctorAddress}
                                        onChange={(e) => setDoctorAddress(e.target.value)}
                                        required
                                    />
                                </div>
                                <button type="submit" disabled={loading} className="btn-success w-full">
                                    <svg className="w-5 h-5 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" />
                                    </svg>
                                    Grant Access
                                </button>
                            </form>
                        </div>

                        {/* Revoke Access */}
                        <div className="card">
                            <div className="card-header">
                                <h2 className="text-xl font-bold text-gray-900">Revoke Access</h2>
                            </div>
                            <form onSubmit={handleRevokeAccess} className="space-y-4">
                                <div>
                                    <label className="label">Doctor Address</label>
                                    <input
                                        type="text"
                                        className="input-field"
                                        placeholder="0x..."
                                        value={doctorAddress}
                                        onChange={(e) => setDoctorAddress(e.target.value)}
                                        required
                                    />
                                </div>
                                <button type="submit" disabled={loading} className="btn-danger w-full">
                                    <svg className="w-5 h-5 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                    </svg>
                                    Revoke Access
                                </button>
                            </form>
                        </div>
                    </div>
                )}

                {message.text && (
                    <div className={`mt-6 p-4 rounded-lg animate-fade-in ${message.type === 'success' ? 'bg-green-50 text-green-800 border border-green-200' :
                        message.type === 'error' ? 'bg-red-50 text-red-800 border border-red-200' :
                            'bg-blue-50 text-blue-800 border border-blue-200'
                        }`}>
                        {message.text}
                    </div>
                )}
            </div>
        </div>
    );
};

export default PatientDashboard;
