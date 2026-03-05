// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/metatx/ERC2771Context.sol";
import "./UserRegistry.sol";
import "../utils/DataTypes.sol";

/**
 * @title MedicalRecords
 * @dev Manages patient medical records with encryption pointers and access control.
 * Supports Meta-Transactions (EIP-2771) for gasless operations.
 */
contract MedicalRecords is ERC2771Context {
    UserRegistry public userRegistry;

    // Custom Errors for Gas Optimization
    error NotAuthorized();
    error OnlyDoctorAllowed();
    error OnlyPatientAllowed();
    error OnlyHospitalAdminAllowed();
    error OnlyCreatingDoctorAllowed();
    error UserNotActive();
    error RecordAlreadyExists();
    error RecordDoesNotExist();
    error InvalidPatientIdHash();
    error EmptyIPFSCID();
    error EncryptionHashRequired();
    error DoctorNotLinkedToHospital();
    error InvalidUserRegistryAddress();
    error ArrayLengthMismatch();
    error AccessAlreadyGranted();
    error AccessNotGranted();
    error UnauthorizedManagement();
    error InvalidDuration();
    error NoEmergencyAccessGranted();
    error InvalidPatientAddress();
    error EmergencyReasonRequired();
    error ReasonTooLong();
    error TargetMustBePatient();
    error DifferentHospitalAccessDenied();
    error NotAHospitalAdmin();

    mapping(bytes32 => DataTypes.MedicalRecord) public medicalRecords;
    mapping(address => bytes32[]) public patientRecords;
    mapping(bytes32 => bytes32[]) public idRecords; // patientIdHash => recordHashes
    mapping(address => mapping(address => bool)) public accessPermissions;
    mapping(bytes32 => bool) public recordExists;

    // Hospital tracking for records
    mapping(bytes32 => address) public recordHospital; // recordHash => hospital admin
    mapping(address => uint256) public hospitalTotalRecords; // hospital admin => count

    // Emergency access system
    struct EmergencyAccess {
        bool granted;
        uint256 expiryTime;
        address grantedBy;
    }
    mapping(address => mapping(address => EmergencyAccess))
        public emergencyAccess; // patient => doctor => EmergencyAccess

    // Break Glass - Emergency access without prior permission
    struct BreakGlassAccess {
        bool used;
        uint256 timestamp;
        string reason;
    }
    mapping(address => mapping(address => BreakGlassAccess[]))
        public breakGlassHistory; // patient => doctor => BreakGlassAccess[]
    mapping(address => mapping(address => bool)) public hasActiveBreakGlass; // patient => doctor => bool
    uint256 public constant BREAK_GLASS_DURATION = 4 hours;

    uint256 public totalRecords;
    uint256 public totalAccessGrants;

    // Public Key Anchoring
    mapping(address => string) public userPublicKeys;

    // Events
    event RecordCreated(
        bytes32 indexed recordId,
        bytes32 indexed patientIdHash,
        address indexed patientWallet,
        address addedBy,
        string ipfsCid,
        bytes32 encryptionHash,
        uint256 timestamp
    );

    event PublicKeyRegistered(address indexed user, string publicKey);

    event RecordAccessed(
        bytes32 indexed recordId,
        address indexed viewer,
        string reason,
        uint256 timestamp
    );

    event RecordUpdated(
        bytes32 indexed recordId,
        address indexed updatedBy,
        string oldIpfsCid,
        string newIpfsCid,
        bytes32 newEncryptionHash,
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

    event BreakGlassActivated(
        address indexed doctor,
        address indexed patient,
        uint256 timestamp,
        string reason
    );

    event RecordAccessed(
        bytes32 indexed recordHash,
        address indexed accessedBy,
        address indexed patient,
        uint256 timestamp
    );

    constructor(
        address _userRegistry,
        address trustedForwarder
    ) ERC2771Context(trustedForwarder) {
        if (_userRegistry == address(0)) revert InvalidUserRegistryAddress();
        userRegistry = UserRegistry(_userRegistry);
    }

    function createMedicalRecord(
        bytes32 recordId,
        bytes32 patientIdHash,
        string calldata ipfsCid,
        bytes32 encryptionHash
    ) external onlyDoctor {
        _createRecord(recordId, patientIdHash, ipfsCid, encryptionHash);
    }

    /**
     * @dev Create record by patient ID hash (for patients without wallets yet)
     * @notice DEPRECATED - Use createMedicalRecord instead
     */
    function createRecordByID(
        bytes32 recordId,
        bytes32 patientIdHash,
        string calldata ipfsCid,
        bytes32 encryptionHash
    ) external onlyDoctor {
        _createRecord(recordId, patientIdHash, ipfsCid, encryptionHash);
    }

    function createBatchRecords(
        bytes32[] calldata recordIds,
        bytes32[] calldata patientIdHashes,
        string[] calldata ipfsCids,
        bytes32[] calldata encryptionHashes
    ) external onlyDoctor {
        if (
            recordIds.length != patientIdHashes.length ||
            patientIdHashes.length != ipfsCids.length ||
            ipfsCids.length != encryptionHashes.length
        ) revert ArrayLengthMismatch();

        for (uint i = 0; i < recordIds.length; i++) {
            _createRecord(
                recordIds[i],
                patientIdHashes[i],
                ipfsCids[i],
                encryptionHashes[i]
            );
        }
    }

    /**
     * @dev Internal helper to avoid gas-heavy external calls in batch processing
     */
    function _createRecord(
        bytes32 recordId,
        bytes32 patientIdHash,
        string calldata ipfsCid,
        bytes32 encryptionHash
    ) internal {
        if (recordExists[recordId]) revert RecordAlreadyExists();
        if (patientIdHash == bytes32(0)) revert InvalidPatientIdHash();
        if (bytes(ipfsCid).length == 0) revert EmptyIPFSCID();
        if (encryptionHash == bytes32(0)) revert EncryptionHashRequired();

        address sender = _msgSender();
        address doctorHospital = userRegistry.userHospital(sender);
        if (doctorHospital == address(0)) revert DoctorNotLinkedToHospital();

        DataTypes.MedicalRecord memory newRecord = DataTypes.MedicalRecord({
            ipfsCid: ipfsCid,
            encryptionHash: encryptionHash,
            timestamp: block.timestamp,
            addedBy: sender,
            patientIdHash: patientIdHash
        });

        medicalRecords[recordId] = newRecord;
        idRecords[patientIdHash].push(recordId);

        address patient = userRegistry.idToWallet(patientIdHash);
        if (patient != address(0)) {
            patientRecords[patient].push(recordId);
        }

        recordExists[recordId] = true;
        recordHospital[recordId] = doctorHospital;
        hospitalTotalRecords[doctorHospital]++; // Increment hospital-specific counter
        totalRecords++;

        emit RecordCreated(
            recordId,
            patientIdHash,
            patient, // Pass patient wallet address
            sender,
            ipfsCid,
            encryptionHash,
            block.timestamp
        );
    }

    function updateMedicalRecord(
        bytes32 recordId,
        string calldata newIpfsCid,
        bytes32 newEncryptionHash
    ) external onlyRecordDoctor(recordId) {
        if (!recordExists[recordId]) revert RecordDoesNotExist();
        if (bytes(newIpfsCid).length == 0) revert EmptyIPFSCID();
        if (newEncryptionHash == bytes32(0)) revert EncryptionHashRequired();

        DataTypes.MedicalRecord storage record = medicalRecords[recordId];
        string memory oldIpfsCid = record.ipfsCid;

        record.ipfsCid = newIpfsCid;
        record.encryptionHash = newEncryptionHash;

        emit RecordUpdated(
            recordId,
            _msgSender(),
            oldIpfsCid,
            newIpfsCid,
            newEncryptionHash,
            block.timestamp
        );
    }

    function getRecord(
        bytes32 recordId,
        string calldata reason
    ) external view returns (string memory ipfsCid, bytes32 encryptionHash) {
        if (!recordExists[recordId]) revert RecordDoesNotExist();
        DataTypes.MedicalRecord storage record = medicalRecords[recordId];
        address patient = userRegistry.idToWallet(record.patientIdHash);
        _verifyAccess(patient, record.addedBy);
        // Event not possible in view, so we emit it in a dedicated log function called by backend
        return (record.ipfsCid, record.encryptionHash);
    }

    function logAccess(bytes32 recordId, string calldata reason) external {
        if (!recordExists[recordId]) revert RecordDoesNotExist();
        DataTypes.MedicalRecord storage record = medicalRecords[recordId];
        address patient = userRegistry.idToWallet(record.patientIdHash);
        _verifyAccess(patient, record.addedBy);

        emit RecordAccessed(recordId, _msgSender(), reason, block.timestamp);
    }

    function grantAccess(
        address doctor
    ) external onlyPatient onlyActiveUser(doctor) {
        if (userRegistry.userRoles(doctor) != DataTypes.UserRole.DOCTOR)
            revert NotAuthorized();
        address sender = _msgSender();
        if (accessPermissions[sender][doctor]) revert AccessAlreadyGranted();

        accessPermissions[sender][doctor] = true;
        totalAccessGrants++;

        emit AccessGranted(sender, doctor, sender, block.timestamp);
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
        if (userRegistry.userRoles(doctor) != DataTypes.UserRole.DOCTOR)
            revert NotAuthorized();
        if (userRegistry.userRoles(patient) != DataTypes.UserRole.PATIENT)
            revert NotAuthorized();
        if (accessPermissions[patient][doctor]) revert AccessAlreadyGranted();

        accessPermissions[patient][doctor] = true;
        totalAccessGrants++;

        emit AccessGranted(patient, doctor, _msgSender(), block.timestamp);
    }

    function revokeAccess(address doctor) external onlyPatient {
        address sender = _msgSender();
        if (!accessPermissions[sender][doctor]) revert AccessNotGranted();

        accessPermissions[sender][doctor] = false;

        emit AccessRevoked(sender, doctor, sender, block.timestamp);
    }

    function revokeAccessByAdmin(
        address patient,
        address doctor
    ) external onlyHospitalAdmin {
        if (!accessPermissions[patient][doctor]) revert AccessNotGranted();

        address sender = _msgSender();
        if (!userRegistry.canManageUser(sender, patient))
            revert UnauthorizedManagement();

        accessPermissions[patient][doctor] = false;

        emit AccessRevoked(patient, doctor, sender, block.timestamp);
    }

    function grantEmergencyAccess(
        address doctor,
        uint256 duration
    ) external onlyPatient onlyActiveUser(doctor) {
        if (duration == 0 || duration > 30 days) revert InvalidDuration();
        address sender = _msgSender();
        emergencyAccess[sender][doctor] = EmergencyAccess({
            granted: true,
            expiryTime: block.timestamp + duration,
            grantedBy: sender
        });

        emit EmergencyAccessGranted(
            sender,
            doctor,
            sender,
            block.timestamp + duration,
            block.timestamp
        );
    }

    /**
     * @dev Allows a doctor to access a patient's records in a critical emergency.
     * This action is heavily logged and should only be used when necessary.
     * The doctor must belong to a registered hospital.
     */
    function breakGlass(
        address patient,
        string calldata reason
    ) external onlyDoctor {
        if (bytes(reason).length == 0) revert EmergencyReasonRequired();
        if (bytes(reason).length > 256) revert ReasonTooLong();

        address sender = _msgSender();
        address doctorHospital = userRegistry.userHospital(sender);
        if (doctorHospital == address(0)) revert DoctorNotLinkedToHospital(); // Doctor must be in a hospital

        address patientHospital = userRegistry.userHospital(patient);
        // If patient is linked to a hospital, doctor must be in the same one for break-glass access.
        if (
            patientHospital != address(0) && patientHospital != doctorHospital
        ) {
            revert DifferentHospitalAccessDenied();
        }

        hasActiveBreakGlass[patient][sender] = true;
        breakGlassHistory[patient][sender].push(
            BreakGlassAccess({
                used: true,
                timestamp: block.timestamp,
                reason: reason
            })
        );

        emit BreakGlassActivated(sender, patient, block.timestamp, reason);
    }

    function getMedicalRecord(
        bytes32 recordId
    ) external view returns (DataTypes.MedicalRecord memory) {
        if (!recordExists[recordId]) revert RecordDoesNotExist();
        DataTypes.MedicalRecord storage recordToReturn = medicalRecords[
            recordId
        ];
        address patient = userRegistry.idToWallet(recordToReturn.patientIdHash);
        if (patient == address(0)) revert InvalidPatientAddress();

        _verifyAccess(patient, recordToReturn.addedBy);
        return recordToReturn;
    }

    function getPatientRecords(
        address patient
    ) external view returns (bytes32[] memory) {
        if (_msgSender() != patient) revert NotAuthorized();
        return patientRecords[patient];
    }

    function getRecordsByPatientIdHash(
        bytes32 patientIdHash
    ) external view onlyDoctor returns (bytes32[] memory) {
        address patient = userRegistry.idToWallet(patientIdHash);
        if (patient != address(0)) {
            _verifyAccess(patient, address(0)); // Check general access if wallet is linked
        }
        return idRecords[patientIdHash];
    }

    function getHospitalRecordCount(
        address hospitalAdmin
    ) external view returns (uint256) {
        if (
            userRegistry.userRoles(hospitalAdmin) !=
            DataTypes.UserRole.HOSPITAL_ADMIN
        ) {
            revert NotAHospitalAdmin();
        }
        return hospitalTotalRecords[hospitalAdmin];
    }

    function syncPatientRecords(
        address patient,
        bytes32[] calldata patientIdHashes
    ) external {
        if (patient == address(0)) revert InvalidPatientAddress();
        // Optional: Add an access control modifier if needed (e.g., only patient or system admin)

        for (uint i = 0; i < patientIdHashes.length; i++) {
            bytes32 patientIdHash = patientIdHashes[i];
            bytes32[] storage recordIds = idRecords[patientIdHash];

            for (uint j = 0; j < recordIds.length; j++) {
                bytes32 recordId = recordIds[j];
                bool alreadyLinked = false;
                for (uint k = 0; k < patientRecords[patient].length; k++) {
                    if (patientRecords[patient][k] == recordId) {
                        alreadyLinked = true;
                        break;
                    }
                }
                if (!alreadyLinked) {
                    patientRecords[patient].push(recordId);
                }
            }
        }
    }

    /**
     * @dev Anchors a public key to the blockchain for a user.
     * @param _publicKey The Public Key (or IPFS CID of the key).
     */
    function registerPublicKey(string memory _publicKey) public {
        if (bytes(_publicKey).length == 0) revert EncryptionHashRequired();
        address sender = _msgSender();
        userPublicKeys[sender] = _publicKey;
        emit PublicKeyRegistered(sender, _publicKey);
    }

    function _verifyAccess(
        address patient,
        address creatingDoctor
    ) internal view {
        address sender = _msgSender();
        DataTypes.UserRole senderRole = userRegistry.userRoles(sender);

        if (sender == patient) return;
        if (senderRole == DataTypes.UserRole.SUPER_ADMIN) return;

        if (senderRole == DataTypes.UserRole.DOCTOR) {
            if (accessPermissions[patient][sender]) return;
            if (
                emergencyAccess[patient][sender].granted &&
                emergencyAccess[patient][sender].expiryTime > block.timestamp
            ) return;
            if (hasActiveBreakGlass[patient][sender]) {
                // Check if the break-glass period is still active
                BreakGlassAccess[] storage history = breakGlassHistory[patient][
                    sender
                ];
                if (history.length > 0) {
                    if (
                        history[history.length - 1].timestamp +
                            BREAK_GLASS_DURATION >
                        block.timestamp
                    ) {
                        return;
                    }
                }
            }
        }

        if (senderRole == DataTypes.UserRole.HOSPITAL_ADMIN) {
            if (userRegistry.canManageUser(sender, patient)) return;
        }

        revert NotAuthorized();
    }

    modifier onlyDoctor() {
        if (userRegistry.userRoles(_msgSender()) != DataTypes.UserRole.DOCTOR)
            revert OnlyDoctorAllowed();
        _;
    }

    modifier onlyPatient() {
        if (userRegistry.userRoles(_msgSender()) != DataTypes.UserRole.PATIENT)
            revert OnlyPatientAllowed();
        _;
    }

    modifier onlyHospitalAdmin() {
        if (
            userRegistry.userRoles(_msgSender()) !=
            DataTypes.UserRole.HOSPITAL_ADMIN
        ) revert OnlyHospitalAdminAllowed();
        _;
    }

    modifier onlyRecordDoctor(bytes32 recordId) {
        if (medicalRecords[recordId].addedBy != _msgSender())
            revert OnlyCreatingDoctorAllowed();
        _;
    }

    modifier onlyActiveUser(address user) {
        if (!userRegistry.isUserActive(user)) revert UserNotActive();
        _;
    }
}
