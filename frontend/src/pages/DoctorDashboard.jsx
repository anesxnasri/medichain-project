import { useState, useEffect } from 'react';
import { useWeb3 } from '../contexts/Web3Context';
import { ethers } from 'ethers';
import { formatDate } from '../utils/constants';
import { uploadToIPFS, fetchFromIPFS } from '../utils/ipfs';

const DoctorDashboard = () => {
    const { medicalRecords, account, userInfo } = useWeb3();
    const [activeTab, setActiveTab] = useState('create');
    const [recordData, setRecordData] = useState({
        patientAddress: '',
        diagnosis: '',
        medications: ''
    });
    const [patientAddress, setPatientAddress] = useState('');
    const [patientRecords, setPatientRecords] = useState([]);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });
    const [doctorProfile, setDoctorProfile] = useState(null);

    useEffect(() => {
        const loadProfile = async () => {
            if (userInfo?.profileIpfsHash) {
                try {
                    const data = await fetchFromIPFS(userInfo.profileIpfsHash);
                    setDoctorProfile(data);
                } catch (err) {
                    console.error("Error loading profile:", err);
                }
            }
        };
        loadProfile();
    }, [userInfo]);

    const handleCreateRecord = async (e) => {
        e.preventDefault();
        setLoading(true);
        setMessage({ type: '', text: '' });

        try {
            if (!ethers.isAddress(recordData.patientAddress)) {
                throw new Error('Invalid patient address');
            }

            setMessage({ type: 'info', text: 'Uploading to IPFS...' });

            // Upload to IPFS
            const ipfsHash = await uploadToIPFS({
                ...recordData,
                doctorInfo: doctorProfile, // Include doctor info in record
                timestamp: Date.now()
            }, 'medical-record.json', 'Medical Record');

            // Create unique record hash
            const recordHash = ethers.encodeBytes32String(
                `${Date.now()}-${recordData.patientAddress.slice(0, 8)}`
            );

            setMessage({ type: 'info', text: 'Creating record on blockchain...' });

            const tx = await medicalRecords.createMedicalRecord(
                recordHash,
                recordData.patientAddress,
                ipfsHash
            );

            await tx.wait();

            setMessage({ type: 'success', text: 'Medical record created successfully!' });
            setRecordData({ patientAddress: '', diagnosis: '', medications: '' });
        } catch (err) {
            console.error('Error creating record:', err);
            setMessage({ type: 'error', text: err.message || 'Failed to create record' });
        } finally {
            setLoading(false);
        }
    };

    const handleViewRecords = async () => {
        setLoading(true);
        setMessage({ type: '', text: '' });

        try {
            if (!ethers.isAddress(patientAddress)) {
                throw new Error('Invalid patient address');
            }

            const recordHashes = await medicalRecords.getPatientRecords(patientAddress);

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

            setPatientRecords(records);
        } catch (err) {
            console.error('Error loading records:', err);
            setMessage({ type: 'error', text: err.message || 'Failed to load records' });
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-green-50 via-white to-blue-50 py-12">
            <div className="max-w-6xl mx-auto px-4">
                {/* Header */}
                <div className="text-center mb-12 animate-fade-in">
                    <div className="inline-block p-4 bg-gradient-to-r from-green-500 to-teal-600 rounded-2xl mb-4 shadow-xl">
                        <svg className="w-12 h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                    </div>
                    <h1 className="text-4xl font-bold text-gray-900 mb-2">
                        {doctorProfile ? `Dr. ${doctorProfile.fullName}` : 'Doctor Dashboard'}
                    </h1>
                    {doctorProfile && (
                        <p className="text-green-700 font-medium">
                            {doctorProfile.specialization} • {doctorProfile.hospitalName}
                        </p>
                    )}
                    <p className="text-gray-600 mt-2">Manage patient medical records</p>
                </div>

                {/* Tabs */}
                <div className="flex space-x-1 bg-gray-100 p-1 rounded-xl mb-8 animate-slide-up">
                    <button
                        onClick={() => setActiveTab('create')}
                        className={`flex-1 py-3 px-4 rounded-lg font-medium transition-all ${activeTab === 'create'
                            ? 'bg-white text-green-600 shadow-md'
                            : 'text-gray-600 hover:text-gray-900'
                            }`}
                    >
                        <svg className="w-5 h-5 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                        </svg>
                        Create Record
                    </button>
                    <button
                        onClick={() => setActiveTab('view')}
                        className={`flex-1 py-3 px-4 rounded-lg font-medium transition-all ${activeTab === 'view'
                            ? 'bg-white text-green-600 shadow-md'
                            : 'text-gray-600 hover:text-gray-900'
                            }`}
                    >
                        <svg className="w-5 h-5 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                        View Records
                    </button>
                </div>

                {/* Create Record Tab */}
                {activeTab === 'create' && (
                    <div className="card animate-slide-up">
                        <div className="card-header">
                            <h2 className="text-2xl font-bold text-gray-900">Create Medical Record</h2>
                        </div>

                        <form onSubmit={handleCreateRecord} className="space-y-6">
                            <div>
                                <label className="label">Patient Address</label>
                                <input
                                    type="text"
                                    className="input-field"
                                    placeholder="0x..."
                                    value={recordData.patientAddress}
                                    onChange={(e) => setRecordData({ ...recordData, patientAddress: e.target.value })}
                                    required
                                />
                            </div>

                            <div>
                                <label className="label">Diagnosis</label>
                                <textarea
                                    className="input-field"
                                    rows="4"
                                    placeholder="Enter diagnosis..."
                                    value={recordData.diagnosis}
                                    onChange={(e) => setRecordData({ ...recordData, diagnosis: e.target.value })}
                                    required
                                />
                            </div>

                            <div>
                                <label className="label">Medications</label>
                                <textarea
                                    className="input-field"
                                    rows="3"
                                    placeholder="Enter medications..."
                                    value={recordData.medications}
                                    onChange={(e) => setRecordData({ ...recordData, medications: e.target.value })}
                                />
                            </div>

                            {message.text && (
                                <div className={`p-4 rounded-lg animate-fade-in ${message.type === 'success' ? 'bg-green-50 text-green-800 border border-green-200' :
                                    message.type === 'error' ? 'bg-red-50 text-red-800 border border-red-200' :
                                        'bg-blue-50 text-blue-800 border border-blue-200'
                                    }`}>
                                    {message.text}
                                </div>
                            )}

                            <button type="submit" disabled={loading} className="btn-success w-full">
                                {loading ? 'Creating...' : 'Create Medical Record'}
                            </button>
                        </form>
                    </div>
                )}

                {/* View Records Tab */}
                {activeTab === 'view' && (
                    <div className="card animate-slide-up">
                        <div className="card-header">
                            <h2 className="text-2xl font-bold text-gray-900">View Patient Records</h2>
                        </div>

                        <div className="space-y-6">
                            <div className="flex gap-4">
                                <input
                                    type="text"
                                    className="input-field flex-1"
                                    placeholder="Enter patient address..."
                                    value={patientAddress}
                                    onChange={(e) => setPatientAddress(e.target.value)}
                                />
                                <button onClick={handleViewRecords} disabled={loading} className="btn-primary">
                                    Load Records
                                </button>
                            </div>

                            {message.text && activeTab === 'view' && (
                                <div className={`p-4 rounded-lg animate-fade-in ${message.type === 'error' ? 'bg-red-50 text-red-800 border border-red-200' :
                                    'bg-blue-50 text-blue-800 border border-blue-200'
                                    }`}>
                                    {message.text}
                                </div>
                            )}

                            {loading ? (
                                <div className="text-center py-12">
                                    <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-green-600"></div>
                                    <p className="mt-4 text-gray-600">Loading records...</p>
                                </div>
                            ) : patientRecords.length === 0 ? (
                                <div className="text-center py-12">
                                    <svg className="w-16 h-16 mx-auto text-gray-300 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                    </svg>
                                    <p className="text-gray-500">No records found</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {patientRecords.map((record, index) => (
                                        <div key={index} className="border border-gray-200 rounded-lg p-6 hover:shadow-md transition-shadow bg-gradient-to-r from-white to-gray-5 0">
                                            <div className="flex justify-between items-start mb-4">
                                                <div>
                                                    <span className="badge badge-info">Record #{index + 1}</span>
                                                    <p className="text-xs text-gray-500 mt-2">
                                                        Created: {formatDate(record.createdAt)}
                                                    </p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-xs text-gray-500">Doctor</p>
                                                    <p className="text-sm font-mono">{record.doctor.slice(0, 10)}...</p>
                                                </div>
                                            </div>
                                            <div className="space-y-3">
                                                <div>
                                                    <h4 className="font-semibold text-gray-900 mb-1">Diagnosis:</h4>
                                                    <p className="text-gray-700">{record.diagnosis}</p>
                                                </div>
                                                {record.medications && (
                                                    <div>
                                                        <h4 className="font-semibold text-gray-900 mb-1">Medications:</h4>
                                                        <p className="text-gray-700">{record.medications}</p>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default DoctorDashboard;
