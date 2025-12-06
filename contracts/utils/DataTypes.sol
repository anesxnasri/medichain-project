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
        ASSISTANT
    }

    struct User {
        address wallet;
        UserRole role;
        string profileIpfsHash;
        uint256 registeredAt;
        bool isActive;
    }

    struct Hospital {
        address adminWallet;
        string name;
        string location;
        uint256 createdAt;
        bool isActive;
    }

    struct MedicalRecord {
        bytes32 recordHash;
        address patient;
        address doctor;
        uint256 createdAt;
        string ipfsHash;
    }

    struct IoTDevice {
        address deviceWallet;
        string deviceType;
        string deviceName;
        uint256 lastUpdate;
        bool isActive;
    }
}
