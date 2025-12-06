// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "../core/UserRegistry.sol";
import "../utils/DataTypes.sol";

contract MedicalRecords {
    UserRegistry public userRegistry;

    mapping(bytes32 => DataTypes.MedicalRecord) public medicalRecords;
    mapping(address => bytes32[]) public patientRecords;
    mapping(address => mapping(address => bool)) public accessPermissions;
    mapping(bytes32 => bool) public recordExists;

    uint256 public totalRecords;
    uint256 public totalAccessGrants;

    // الأحداث المحسنة
    event RecordCreated(
        bytes32 indexed recordHash,
        address indexed patient,
        address indexed doctor,
        string ipfsHash,
        uint256 timestamp
    );

    event RecordUpdated(
        bytes32 indexed recordHash,
        address indexed patient,
        address indexed doctor,
        string oldIpfsHash,
        string newIpfsHash,
        uint256 timestamp
    );

    event AccessGranted(
        address indexed patient,
        address indexed doctor,
        address indexed grantedBy,
        uint256 timestamp
    );

    event AccessRevoked(
        address indexed patient,
        address indexed doctor,
        address indexed revokedBy,
        uint256 timestamp
    );

    event EmergencyAccessGranted(
        address indexed patient,
        address indexed doctor,
        address indexed grantedBy,
        uint256 expiryTime,
        uint256 timestamp
    );

    event RecordAccessed(
        bytes32 indexed recordHash,
        address indexed accessedBy,
        address indexed patient,
        uint256 timestamp
    );

    constructor(address _userRegistry) {
        require(_userRegistry != address(0), "Invalid user registry address");
        userRegistry = UserRegistry(_userRegistry);
    }

    function createMedicalRecord(
        bytes32 recordHash,
        address patient,
        string memory ipfsHash
    ) external onlyDoctor onlyActiveUser(patient) {
        require(!recordExists[recordHash], "Record already exists");
        require(patient != address(0), "Invalid patient address");
        require(bytes(ipfsHash).length > 0, "IPFS hash cannot be empty");

        DataTypes.MedicalRecord memory newRecord = DataTypes.MedicalRecord({
            recordHash: recordHash,
            patient: patient,
            doctor: msg.sender,
            createdAt: block.timestamp,
            ipfsHash: ipfsHash
        });

        medicalRecords[recordHash] = newRecord;
        patientRecords[patient].push(recordHash);
        recordExists[recordHash] = true;
        totalRecords++;

        emit RecordCreated(
            recordHash,
            patient,
            msg.sender,
            ipfsHash,
            block.timestamp
        );
    }

    function updateMedicalRecord(
        bytes32 recordHash,
        string memory newIpfsHash
    ) external onlyRecordDoctor(recordHash) {
        require(recordExists[recordHash], "Record does not exist");
        require(bytes(newIpfsHash).length > 0, "IPFS hash cannot be empty");

        DataTypes.MedicalRecord storage record = medicalRecords[recordHash];

        string memory oldIpfsHash = record.ipfsHash;

        record.ipfsHash = newIpfsHash;

        emit RecordUpdated(
            recordHash,
            record.patient,
            msg.sender,
            oldIpfsHash,
            newIpfsHash,
            block.timestamp
        );
    }

    function grantAccess(
        address doctor
    ) external onlyPatient onlyActiveUser(doctor) {
        require(
            userRegistry.userRoles(doctor) == DataTypes.UserRole.DOCTOR,
            "Can only grant access to doctors"
        );
        require(
            !accessPermissions[msg.sender][doctor],
            "Access already granted"
        );

        accessPermissions[msg.sender][doctor] = true;
        totalAccessGrants++;

        emit AccessGranted(msg.sender, doctor, msg.sender, block.timestamp);
    }

    function grantAccessByAdmin(
        address patient,
        address doctor
    )
        external
        onlyHospitalAdmin
        onlyActiveUser(patient)
        onlyActiveUser(doctor)
    {
        require(
            userRegistry.userRoles(doctor) == DataTypes.UserRole.DOCTOR,
            "Can only grant access to doctors"
        );
        require(
            userRegistry.userRoles(patient) == DataTypes.UserRole.PATIENT,
            "Can only grant access for patients"
        );
        require(!accessPermissions[patient][doctor], "Access already granted");

        accessPermissions[patient][doctor] = true;
        totalAccessGrants++;

        emit AccessGranted(patient, doctor, msg.sender, block.timestamp);
    }

    function revokeAccess(address doctor) external onlyPatient {
        require(accessPermissions[msg.sender][doctor], "Access not granted");

        accessPermissions[msg.sender][doctor] = false;

        emit AccessRevoked(msg.sender, doctor, msg.sender, block.timestamp);
    }

    function revokeAccessByAdmin(
        address patient,
        address doctor
    ) external onlyHospitalAdmin {
        require(accessPermissions[patient][doctor], "Access not granted");

        accessPermissions[patient][doctor] = false;

        emit AccessRevoked(patient, doctor, msg.sender, block.timestamp);
    }

    function getPatientRecords(
        address patient
    ) external view onlyWithAccess(patient) returns (bytes32[] memory) {
        return patientRecords[patient];
    }

    function getMedicalRecord(
        bytes32 recordHash
    )
        external
        view
        onlyWithRecordAccess(recordHash)
        returns (DataTypes.MedicalRecord memory)
    {
        require(recordExists[recordHash], "Record does not exist");
        return medicalRecords[recordHash];
    }

    function getRecordCount(
        address patient
    ) external view onlyWithAccess(patient) returns (uint256) {
        return patientRecords[patient].length;
    }

    function hasAccess(
        address doctor,
        address patient
    ) external view returns (bool) {
        return _hasAccess(doctor, patient);
    }

    // ============ Modifiers المحسنة ============

    modifier onlyDoctor() {
        require(
            userRegistry.userRoles(msg.sender) == DataTypes.UserRole.DOCTOR,
            "Only doctors can call this"
        );
        require(userRegistry.isUserActive(msg.sender), "Doctor is not active");
        _;
    }

    modifier onlyPatient() {
        require(
            userRegistry.userRoles(msg.sender) == DataTypes.UserRole.PATIENT,
            "Only patients can call this"
        );
        require(userRegistry.isUserActive(msg.sender), "Patient is not active");
        _;
    }

    modifier onlyHospitalAdmin() {
        require(
            userRegistry.userRoles(msg.sender) ==
                DataTypes.UserRole.HOSPITAL_ADMIN,
            "Only hospital admins can call this"
        );
        require(
            userRegistry.isUserActive(msg.sender),
            "Hospital admin is not active"
        );
        _;
    }

    modifier onlyActiveUser(address user) {
        require(userRegistry.isUserActive(user), "User is not active");
        _;
    }

    modifier onlyWithAccess(address patient) {
        require(
            msg.sender == patient ||
                accessPermissions[patient][msg.sender] ||
                userRegistry.userRoles(msg.sender) ==
                DataTypes.UserRole.HOSPITAL_ADMIN ||
                _isSuperAdmin(msg.sender),
            "No access to patient records"
        );
        _;
    }

    modifier onlyWithRecordAccess(bytes32 recordHash) {
        require(recordExists[recordHash], "Record does not exist");
        DataTypes.MedicalRecord memory record = medicalRecords[recordHash];
        require(
            msg.sender == record.patient ||
                accessPermissions[record.patient][msg.sender] ||
                userRegistry.userRoles(msg.sender) ==
                DataTypes.UserRole.HOSPITAL_ADMIN ||
                _isSuperAdmin(msg.sender),
            "No access to this medical record"
        );
        _;
    }

    modifier onlyRecordDoctor(bytes32 recordHash) {
        require(recordExists[recordHash], "Record does not exist");
        require(
            medicalRecords[recordHash].doctor == msg.sender,
            "Only the creating doctor can update this record"
        );
        require(userRegistry.isUserActive(msg.sender), "Doctor is not active");
        _;
    }

    // ============ الدوال المساعدة ============

    function _hasAccess(
        address doctor,
        address patient
    ) internal view returns (bool) {
        return
            accessPermissions[patient][doctor] ||
            userRegistry.userRoles(doctor) ==
            DataTypes.UserRole.HOSPITAL_ADMIN ||
            _isSuperAdmin(doctor);
    }

    function _isSuperAdmin(address user) internal view returns (bool) {
        return userRegistry.userRoles(user) == DataTypes.UserRole.SUPER_ADMIN;
    }
}
