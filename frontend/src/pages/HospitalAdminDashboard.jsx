import { useState } from 'react';
import { ethers } from 'ethers';
import { useWeb3 } from '../contexts/Web3Context';
import { ROLES } from '../utils/constants';
import { uploadToIPFS } from '../utils/ipfs';

const HospitalAdminDashboard = () => {
    const { userRegistry, account } = useWeb3();
    const [activeTab, setActiveTab] = useState('doctors');
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });

    // Form States
    const [doctorForm, setDoctorForm] = useState({
        wallet: '', name: '', specialization: '', license: '', phone: '', email: ''
    });
    const [patientForm, setPatientForm] = useState({
        wallet: '', name: '', dob: '', bloodType: '', address: '', emergencyContact: ''
    });
    const [assistantForm, setAssistantForm] = useState({
        wallet: '', name: '', department: '', phone: ''
    });

    const handleRegister = async (e, role, formData, resetForm) => {
        e.preventDefault();
        setLoading(true);
        setMessage({ type: '', text: '' });

        try {
            if (!ethers.isAddress(formData.wallet)) {
                throw new Error('Invalid wallet address');
            }

            setMessage({ type: 'info', text: 'Uploading profile to IPFS...' });

            // Upload profile to IPFS
            const ipfsHash = await uploadToIPFS(
                formData,
                'profile.json',
                `${role} Profile`
            );

            setMessage({ type: 'info', text: 'Registering on blockchain...' });

            // Determine role enum value
            let roleEnum;
            if (role === 'Doctor') roleEnum = ROLES.DOCTOR;
            else if (role === 'Patient') roleEnum = ROLES.PATIENT;
            else if (role === 'Assistant') roleEnum = ROLES.ASSISTANT;

            const tx = await userRegistry.registerUser(
                formData.wallet,
                roleEnum,
                ipfsHash
            );
            await tx.wait();

            setMessage({ type: 'success', text: `${role} registered successfully!` });
            resetForm();
        } catch (err) {
            console.error('Error registering user:', err);
            setMessage({ type: 'error', text: err.message || 'Registration failed' });
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-4xl mx-auto">
                <div className="text-center mb-12">
                    <h1 className="text-3xl font-extrabold text-gray-900">Hospital Administration</h1>
                    <p className="mt-2 text-gray-600">Manage hospital staff and patients</p>
                </div>

                {/* Tabs */}
                <div className="bg-white rounded-xl shadow-sm mb-8">
                    <div className="border-b border-gray-200">
                        <nav className="flex -mb-px">
                            {['doctors', 'patients', 'assistants'].map((tab) => (
                                <button
                                    key={tab}
                                    onClick={() => setActiveTab(tab)}
                                    className={`${activeTab === tab
                                            ? 'border-indigo-500 text-indigo-600'
                                            : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                                        } w-1/3 py-4 px-1 text-center border-b-2 font-medium text-sm capitalize`}
                                >
                                    {tab}
                                </button>
                            ))}
                        </nav>
                    </div>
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

                {/* Doctor Registration Form */}
                {activeTab === 'doctors' && (
                    <div className="bg-white shadow rounded-lg p-6">
                        <h3 className="text-lg font-medium text-gray-900 mb-6">Register New Doctor</h3>
                        <form onSubmit={(e) => handleRegister(e, 'Doctor', doctorForm, () => setDoctorForm({ wallet: '', name: '', specialization: '', license: '', phone: '', email: '' }))} className="space-y-6">
                            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Wallet Address</label>
                                    <input
                                        type="text"
                                        required
                                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                        value={doctorForm.wallet}
                                        onChange={(e) => setDoctorForm({ ...doctorForm, wallet: e.target.value })}
                                        placeholder="0x..."
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Full Name</label>
                                    <input
                                        type="text"
                                        required
                                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                        value={doctorForm.name}
                                        onChange={(e) => setDoctorForm({ ...doctorForm, name: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Specialization</label>
                                    <input
                                        type="text"
                                        required
                                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                        value={doctorForm.specialization}
                                        onChange={(e) => setDoctorForm({ ...doctorForm, specialization: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">License Number</label>
                                    <input
                                        type="text"
                                        required
                                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                        value={doctorForm.license}
                                        onChange={(e) => setDoctorForm({ ...doctorForm, license: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Phone</label>
                                    <input
                                        type="tel"
                                        required
                                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                        value={doctorForm.phone}
                                        onChange={(e) => setDoctorForm({ ...doctorForm, phone: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Email</label>
                                    <input
                                        type="email"
                                        required
                                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                        value={doctorForm.email}
                                        onChange={(e) => setDoctorForm({ ...doctorForm, email: e.target.value })}
                                    />
                                </div>
                            </div>
                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
                            >
                                {loading ? 'Registering...' : 'Register Doctor'}
                            </button>
                        </form>
                    </div>
                )}

                {/* Patient Registration Form */}
                {activeTab === 'patients' && (
                    <div className="bg-white shadow rounded-lg p-6">
                        <h3 className="text-lg font-medium text-gray-900 mb-6">Register New Patient</h3>
                        <form onSubmit={(e) => handleRegister(e, 'Patient', patientForm, () => setPatientForm({ wallet: '', name: '', dob: '', bloodType: '', address: '', emergencyContact: '' }))} className="space-y-6">
                            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Wallet Address</label>
                                    <input
                                        type="text"
                                        required
                                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                        value={patientForm.wallet}
                                        onChange={(e) => setPatientForm({ ...patientForm, wallet: e.target.value })}
                                        placeholder="0x..."
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Full Name</label>
                                    <input
                                        type="text"
                                        required
                                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                        value={patientForm.name}
                                        onChange={(e) => setPatientForm({ ...patientForm, name: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Date of Birth</label>
                                    <input
                                        type="date"
                                        required
                                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                        value={patientForm.dob}
                                        onChange={(e) => setPatientForm({ ...patientForm, dob: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Blood Type</label>
                                    <select
                                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                        value={patientForm.bloodType}
                                        onChange={(e) => setPatientForm({ ...patientForm, bloodType: e.target.value })}
                                    >
                                        <option value="">Select Type</option>
                                        <option value="A+">A+</option>
                                        <option value="A-">A-</option>
                                        <option value="B+">B+</option>
                                        <option value="B-">B-</option>
                                        <option value="O+">O+</option>
                                        <option value="O-">O-</option>
                                        <option value="AB+">AB+</option>
                                        <option value="AB-">AB-</option>
                                    </select>
                                </div>
                                <div className="sm:col-span-2">
                                    <label className="block text-sm font-medium text-gray-700">Address</label>
                                    <input
                                        type="text"
                                        required
                                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                        value={patientForm.address}
                                        onChange={(e) => setPatientForm({ ...patientForm, address: e.target.value })}
                                    />
                                </div>
                                <div className="sm:col-span-2">
                                    <label className="block text-sm font-medium text-gray-700">Emergency Contact</label>
                                    <input
                                        type="text"
                                        required
                                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                        value={patientForm.emergencyContact}
                                        onChange={(e) => setPatientForm({ ...patientForm, emergencyContact: e.target.value })}
                                        placeholder="Name - Phone Number"
                                    />
                                </div>
                            </div>
                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-pink-600 hover:bg-pink-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-pink-500 disabled:opacity-50"
                            >
                                {loading ? 'Registering...' : 'Register Patient'}
                            </button>
                        </form>
                    </div>
                )}

                {/* Assistant Registration Form */}
                {activeTab === 'assistants' && (
                    <div className="bg-white shadow rounded-lg p-6">
                        <h3 className="text-lg font-medium text-gray-900 mb-6">Register New Assistant</h3>
                        <form onSubmit={(e) => handleRegister(e, 'Assistant', assistantForm, () => setAssistantForm({ wallet: '', name: '', department: '', phone: '' }))} className="space-y-6">
                            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Wallet Address</label>
                                    <input
                                        type="text"
                                        required
                                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                        value={assistantForm.wallet}
                                        onChange={(e) => setAssistantForm({ ...assistantForm, wallet: e.target.value })}
                                        placeholder="0x..."
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Full Name</label>
                                    <input
                                        type="text"
                                        required
                                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                        value={assistantForm.name}
                                        onChange={(e) => setAssistantForm({ ...assistantForm, name: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Department</label>
                                    <input
                                        type="text"
                                        required
                                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                        value={assistantForm.department}
                                        onChange={(e) => setAssistantForm({ ...assistantForm, department: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700">Phone</label>
                                    <input
                                        type="tel"
                                        required
                                        className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm p-2"
                                        value={assistantForm.phone}
                                        onChange={(e) => setAssistantForm({ ...assistantForm, phone: e.target.value })}
                                    />
                                </div>
                            </div>
                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 disabled:opacity-50"
                            >
                                {loading ? 'Registering...' : 'Register Assistant'}
                            </button>
                        </form>
                    </div>
                )}
            </div>
        </div>
    );
};

export default HospitalAdminDashboard;
