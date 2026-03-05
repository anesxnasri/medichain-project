import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWeb3 } from '../contexts/Web3Context';
import { fetchFromIPFS } from '../utils/ipfs';
import { getPatientRecords, getDoctorProfile, getMyAppointments } from '../utils/api';
import { uploadSecureRecord } from '../utils/recordManager';
import { sendGaslessTransaction } from '../utils/gasless';
import { formatDate, formatTime } from '../utils/constants';
import { FileText, Search, PlusCircle, Activity, Clipboard, User, Clock } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const DoctorDashboard = () => {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const { medicalRecords, signer, userInfo, isLoading: web3Loading, error: web3Error, hashId } = useWeb3();
    const [activeTab, setActiveTab] = useState('create');
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });

    const [recordForm, setRecordForm] = useState({
        nationalId: '',
        diagnosis: '',
        medications: '',
        notes: ''
    });

    const [searchId, setSearchId] = useState('');
    const [patientRecords, setPatientRecords] = useState([]);
    const [doctorProfile, setDoctorProfile] = useState(null);
    const [scheduledAppointments, setScheduledAppointments] = useState([]);

    const loadDashboardData = React.useCallback(async (isBackground = false) => {
        // Efficiency: Only poll when window is focused (if background poll)
        if (isBackground && document.visibilityState !== 'visible') return;

        try {
            if (!isBackground) setLoading(true);

            // Fetch doctor details (only if not already loaded or if background)
            if (!doctorProfile || isBackground) {
                const profile = await getDoctorProfile(userInfo?.wallet);
                setDoctorProfile(profile);
            }

            // Fetch scheduled appointments
            const appointments = await getMyAppointments('SCHEDULED');
            setScheduledAppointments(appointments);
        } catch (err) {
            console.error("Error loading dashboard data:", err);
        } finally {
            if (!isBackground) setLoading(false);
        }
    }, [userInfo?.wallet, doctorProfile]);

    useEffect(() => {
        if (userInfo?.wallet) {
            // Initial fetch
            loadDashboardData(false);

            // Poll every 5 seconds
            const intervalId = setInterval(() => loadDashboardData(true), 5000);

            return () => clearInterval(intervalId);
        }
    }, [userInfo?.wallet, loadDashboardData]);

    const handleCreateRecord = async (e) => {
        e.preventDefault();
        setLoading(true);
        setMessage({ type: '', text: '' });

        try {
            setMessage({ type: 'info', text: t('dashboard.messages.encrypting_uploading') });

            // Prepare the data to be encrypted
            const medicalData = {
                diagnosis: recordForm.diagnosis,
                medications: recordForm.medications,
                notes: recordForm.notes,
                doctorName: doctorProfile?.fullName || t('dashboard.header.default_doctor'),
                timestamp: Date.now()
            };

            // 1-3. Encrypt and Upload using the new secure utility
            const { ipfsCid, encryptionHash } = await uploadSecureRecord(
                medicalData,
                recordForm.nationalId
            );

            setMessage({ type: 'info', text: t('dashboard.messages.securing_blockchain') });

            // 4. Send CID and Hash to the smart contract via Relayer (Gasless)
            // No ETH needed by the doctor!
            const success = await sendGaslessTransaction(
                signer,
                medicalRecords,
                'createRecordByID',
                [recordForm.nationalId, ipfsCid, encryptionHash]
            );

            if (success) {
                setMessage({ type: 'success', text: t('dashboard.messages.record_created_success') });
                setRecordForm({ nationalId: '', diagnosis: '', medications: '', notes: '' });
            }
        } catch (err) {
            console.error(err);
            setMessage({ type: 'error', text: `${t('dashboard.messages.create_failed')}: ${err.message}` });
        } finally {
            setLoading(false);
        }
    };

    const handleSearchRecords = async () => {
        if (!searchId) return;
        setLoading(true);
        setMessage({ type: '', text: '' });
        try {
            const idHash = hashId(searchId);

            // Fetch from Backend API instead of Blockchain (Read operation)
            setMessage({ type: 'info', text: t('dashboard.messages.fetching_indexed_records') });
            const indexedRecords = await getPatientRecords(idHash);

            // Note: In a real app, we would decrypt the records here if we had the keys
            setPatientRecords(indexedRecords);

            if (indexedRecords.length === 0) {
                setMessage({ type: 'info', text: t('dashboard.messages.no_records_found') });
            }
        } catch (err) {
            console.error(err);
            setMessage({ type: 'error', text: t('dashboard.messages.search_error') });
        } finally {
            setLoading(false);
        }
    };

    
};

export default DoctorDashboard;
