// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

library DataTypes {
    enum UserRole {
        NONE,
        SUPER_ADMIN,
        HOSPITAL_ADMIN,
        DOCTOR,
        PATIENT,
        IOT_DEVICE,
        ASSISTANT,
        GUEST
    }

    struct User {
        address wallet;
        UserRole role;
        string profileIpfsHash;
        uint256 registeredAt;
        bool isActive;
        bytes32 patientIdHash; // For ID-based mapping
        bool isClaimed; // For activation code logic
    }

    struct Hospital {
        address adminWallet;
        string name;
        string location;
        uint256 createdAt;
        bool isActive;
    }

    /**
     * @dev MedicalRecord - Contains only pointers to IPFS, no medical data on-chain
     * @param ipfsCid IPFS Content Identifier for the encrypted medical data
     * @param encryptionHash Hash of encrypted data for tamper verification
     * @param timestamp When the record was created
     * @param addedBy Address of the doctor who created the record
     * @param patientIdHash Patient identifier hash for linking records
     */
    struct MedicalRecord {
        string ipfsCid; // IPFS CID (e.g., "Qm...")
        bytes32 encryptionHash; // SHA256 hash of encrypted data for integrity
        uint256 timestamp; // Block timestamp when created
        address addedBy; // Doctor who added this record
        bytes32 patientIdHash; // Patient identifier for record linking
    }

    struct DoctorSchedule {
        address doctor;
        uint8 dayOfWeek; // 0-6
        uint16 startMinute; // Minutes from midnight (e.g., 540 for 9:00 AM)
        uint16 endMinute; // Minutes from midnight
        uint16 slotDuration; // Duration of each appointment in minutes
    }

    struct Appointment {
        bytes32 id;
        address doctor;
        bytes32 patientIdHash;
        uint256 timestamp;
        bool isCompleted;
        bool isCancelled;
    }

    struct IoTDevice {
        address deviceWallet;
        string deviceType;
        string deviceName;
        uint256 lastUpdate;
        bool isActive;
    }
}
