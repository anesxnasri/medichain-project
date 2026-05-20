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

    /**
     * @dev IoTDevice — on-chain identity record for a registered wearable/sensor.
     *
     * @param deviceWallet   Ethereum address acting as the device's unique on-chain identity.
     * @param deviceType     Machine-readable category string  (e.g. "heart_rate_monitor", "spo2_sensor").
     * @param deviceName     Human-readable label               (e.g. "Polar H10 — Bed 4").
     * @param metadataHash   keccak256 or CID of off-chain JSON with extended device specs / firmware info.
     * @param publicKeyHash  keccak256 of the device's secp256k1 public key used for signature verification.
     * @param roomId         Permanent room identifier where the device is located.
     * @param hospitalAdmin  Address of the Hospital Admin who registered this device (ownership anchor).
     * @param registeredAt   Block timestamp at registration.
     * @param lastUpdate     Block timestamp of the most recent reading submission.
     * @param isActive       Whether the device is authorised to submit readings.
     */
    struct IoTDevice {
        address deviceWallet;
        string deviceType;
        string deviceName;
        bytes32 metadataHash; // keccak256 / CID of off-chain device spec document
        bytes32 publicKeyHash; // keccak256 of the device's raw public key bytes
        string roomId; // Permanent room binding
        address hospitalAdmin; // which hospital admin owns this device
        uint256 registeredAt; // immutable creation timestamp
        uint256 lastUpdate; // updated on every reading
        bool isActive;
    }

    /**
     * @dev AdmissionSession - Links a patient to a room for a specific timeframe.
     * @param sessionId      Unique identifier for the admission session.
     * @param roomId         Room identifier.
     * @param patientId      Patient identifier (can be patientIdHash).
     * @param startTime      When the session started.
     * @param endTime        When the session ended (0 if active).
     * @param isActive       Whether the session is currently active.
     */
    struct AdmissionSession {
        bytes32 sessionId;
        string roomId;
        bytes32 patientId;
        uint256 startTime;
        uint256 endTime;
        bool isActive;
    }
}
