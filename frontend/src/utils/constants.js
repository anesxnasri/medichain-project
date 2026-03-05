import { ethers } from 'ethers';
import contractAddresses from '../contract-addresses.json';

export const ROLES = {
    NONE: 0,
    SUPER_ADMIN: 1,
    HOSPITAL_ADMIN: 2,
    DOCTOR: 3,
    PATIENT: 4,
    IOT_DEVICE: 5,
    ASSISTANT: 6,
    GUEST: 7
};

export const ROLE_NAMES = {
    0: 'None',
    1: 'Super Admin',
    2: 'Hospital Admin',
    3: 'Doctor',
    4: 'Patient',
    5: 'IoT Device',
    6: 'Assistant',
    7: 'Guest'
};

export const CONTRACT_ADDRESSES = {
    USER_REGISTRY: import.meta.env.VITE_USER_REGISTRY_ADDRESS || contractAddresses.userRegistry || '',
    MEDICAL_RECORDS: import.meta.env.VITE_MEDICAL_RECORDS_ADDRESS || contractAddresses.medicalRecords || '',
    APPOINTMENT_SYSTEM: import.meta.env.VITE_APPOINTMENT_SYSTEM_ADDRESS || contractAddresses.appointmentSystem || '',
    FORWARDER: import.meta.env.VITE_FORWARDER_ADDRESS || contractAddresses.forwarder || ''
};

export const truncateAddress = (address) => {
    if (!address) return '';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
};

export const formatDate = (timestamp) => {
    if (!timestamp) return '';
    const date = new Date(Number(timestamp) * 1000);
    return date.toLocaleDateString();
};

export const formatTime = (timestamp) => {
    if (!timestamp) return '';
    const date = new Date(Number(timestamp) * 1000);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export const hashString = (value) => {
    return ethers.keccak256(ethers.toUtf8Bytes(value));
};
