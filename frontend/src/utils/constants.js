export const ROLES = {
    NONE: 0,
    SUPER_ADMIN: 1,
    HOSPITAL_ADMIN: 2,
    DOCTOR: 3,
    PATIENT: 4,
    IOT_DEVICE: 5,
    ASSISTANT: 6
};

export const ROLE_NAMES = {
    0: 'None',
    1: 'Super Admin',
    2: 'Hospital Admin',
    3: 'Doctor',
    4: 'Patient',
    5: 'IoT Device',
    6: 'Assistant'
};

export const CONTRACT_ADDRESSES = {
    USER_REGISTRY: import.meta.env.VITE_USER_REGISTRY_ADDRESS || '',
    MEDICAL_RECORDS: import.meta.env.VITE_MEDICAL_RECORDS_ADDRESS || '',
    APPOINTMENT_SYSTEM: import.meta.env.VITE_APPOINTMENT_SYSTEM_ADDRESS || ''
};

export const truncateAddress = (address) => {
    if (!address) return '';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
};

export const formatDate = (timestamp) => {
    if (!timestamp) return '';
    const date = new Date(Number(timestamp) * 1000);
    return date.toLocaleString();
};

export const hashString = (str) => {
    return ethers.encodeBytes32String(str.substring(0, 31));
};
