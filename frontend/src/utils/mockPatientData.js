/**
 * TEMPORARY DEMO-ONLY MOCK DATA
 * 
 * This file provides fallback mock data for patient dashboard when:
 * - API is unavailable
 * - Blockchain is unreachable
 * - Wallet is disconnected
 * - Initial loading/testing
 * 
 * THIS IS NOT PRODUCTION DATA AND WILL BE REMOVED AFTER DEMO.
 * The real pipeline remains untouched.
 */

// Mock Medical Records - realistic demo data
export const MOCK_MEDICAL_RECORDS = [
    {
        id: 'mr-001',
        visitDate: new Date(2025, 4, 10).toISOString(),
        doctorName: 'Dr. Anes',
        diagnosis: 'Mild Viral Infection',
        specialization: 'General Consultation',
        metadata: {
            diagnosis: 'Mild Viral Infection',
            notes: 'Patient presented with mild fever and cough. Prescribed rest and over-the-counter cold medicine. Follow-up not required.',
            prescriptions: ['Ibuprofen 400mg - 3x daily for 5 days', 'Cough syrup - as needed'],
        },
        ipfsCid: 'demo-ipfs-001',
        status: 'Completed',
    },
    {
        id: 'mr-002',
        visitDate: new Date(2025, 3, 28).toISOString(),
        doctorName: 'Dr. Anes',
        diagnosis: 'Elevated Heart Rate',
        specialization: 'Cardiology Follow-up',
        metadata: {
            diagnosis: 'Elevated Heart Rate',
            notes: 'Routine cardiology follow-up. Patient reported slightly elevated resting heart rate (85 bpm). ECG performed and results normal. Recommended light exercise and stress management.',
            prescriptions: ['Continue current medications', 'Monitor heart rate daily'],
        },
        ipfsCid: 'demo-ipfs-002',
        status: 'Completed',
    },
    {
        id: 'mr-003',
        visitDate: new Date(2025, 2, 15).toISOString(),
        doctorName: 'Dr. Anes',
        diagnosis: 'Iron Deficiency',
        specialization: 'Laboratory Review',
        metadata: {
            diagnosis: 'Iron Deficiency',
            notes: 'Lab work shows mild iron deficiency anemia (Hgb: 11.8 g/dL). Recommended dietary increase in iron-rich foods and iron supplementation.',
            prescriptions: ['Iron supplement 325mg ferrous sulfate - 1x daily with orange juice', 'Retest in 6 weeks'],
        },
        ipfsCid: 'demo-ipfs-003',
        status: 'Completed',
    },
    {
        id: 'mr-004',
        visitDate: new Date(2025, 1, 5).toISOString(),
        doctorName: 'Dr. Anes',
        diagnosis: 'Mild Asthma Symptoms',
        specialization: 'Respiratory Check',
        metadata: {
            diagnosis: 'Mild Asthma Symptoms',
            notes: 'Patient reports occasional shortness of breath during exercise. Spirometry test performed. Results show mild airway obstruction. Inhaler prescribed as needed.',
            prescriptions: ['Albuterol inhaler - as needed before exercise', 'Follow-up in 3 months'],
        },
        ipfsCid: 'demo-ipfs-004',
        status: 'Completed',
    },
    {
        id: 'mr-005',
        visitDate: new Date(2024, 12, 20).toISOString(),
        doctorName: 'Dr. Anes',
        diagnosis: 'Stable Condition',
        specialization: 'Routine Medical Examination',
        metadata: {
            diagnosis: 'Stable Condition',
            notes: 'Annual routine physical examination. All vital signs normal. Blood pressure: 118/76 mmHg, Heart rate: 72 bpm, Temperature: 98.6°F. No acute concerns noted.',
            prescriptions: ['Continue healthy lifestyle', 'Annual checkup recommended'],
        },
        ipfsCid: 'demo-ipfs-005',
        status: 'Completed',
    },
];

// Mock Appointments - realistic demo data
export const MOCK_APPOINTMENTS = [
    {
        id: 'apt-001',
        doctor: 'Dr. Anes',
        specialty: 'General Medicine',
        date: new Date(2025, 5, 15).toISOString().split('T')[0],
        time: '10:00 AM',
        reason: 'Routine Follow-up',
        status: 'SCHEDULED',
        location: 'Room 304, West Wing',
    },
    {
        id: 'apt-002',
        doctor: 'Dr. Anes',
        specialty: 'General Medicine',
        date: new Date(2025, 4, 5).toISOString().split('T')[0],
        time: '02:30 PM',
        reason: 'Viral Infection Check-in',
        status: 'COMPLETED',
        location: 'Room 102, East Wing',
    },
    {
        id: 'apt-003',
        doctor: 'Dr. Anes',
        specialty: 'Cardiology',
        date: new Date(2025, 3, 20).toISOString().split('T')[0],
        time: '11:15 AM',
        reason: 'Heart Rate Consultation',
        status: 'COMPLETED',
        location: 'Room 205, North Wing',
    },
];

/**
 * Safe data fallback function
 * Returns mock data only if API data is empty/undefined/null
 * 
 * @param {Array} apiData - Data from API
 * @param {Array} mockData - Fallback mock data
 * @returns {Array} Either API data or mock data
 */
export const getDataWithFallback = (apiData, mockData) => {
    // Return API data if it exists and is not empty
    if (Array.isArray(apiData) && apiData.length > 0) {
        return apiData;
    }
    // Return mock data as fallback
    return mockData;
};

/**
 * Check if we're using mock data
 * @param {Array} apiData - Data from API
 * @returns {boolean} True if using fallback mock data
 */
export const isUsingMockData = (apiData) => {
    return !Array.isArray(apiData) || apiData.length === 0;
};

export default {
    MOCK_MEDICAL_RECORDS,
    MOCK_APPOINTMENTS,
    getDataWithFallback,
    isUsingMockData,
};
