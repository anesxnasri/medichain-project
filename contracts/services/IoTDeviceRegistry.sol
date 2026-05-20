// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "../core/UserRegistry.sol";
import "../utils/DataTypes.sol";

/**
 * @title IoTDeviceRegistry
 * @notice Manages IoT device registration, room binding, and patient admission sessions.
 * @dev Restructured to bind devices to rooms permanently and patients to rooms via sessions.
 */
contract IoTDeviceRegistry {
    UserRegistry public userRegistry;

    /**
     * @dev Anchors a single off-chain reading to a session.
     */
    struct DeviceReading {
        bytes32 sessionId;
        bytes32 readingHash; // keccak256 of the telemetry JSON
        string ipfsHash; // IPFS CID of the encrypted payload
        uint256 timestamp;
        address device;
    }

    /**
     * @dev On-chain anomaly record linked to a session.
     */
    struct AnomalyRecord {
        uint256 id;
        bytes32 sessionId;
        address deviceAddress;
        string anomalyType;
        string severity; // "warning", "critical", "code"
        uint256 timestamp;
        string ipfsHash; // Reference to full data on IPFS
        address loggedBy;
    }

    /**
     * @dev Alert acknowledgment and escalation tracking.
     */
    struct AnomalyAcknowledgment {
        uint256 sentAt;
        uint256 acknowledgedAt;
        address acknowledgedBy; // Physician wallet
        bool isEscalated;
        uint256 escalatedAt;
    }

    mapping(address => DataTypes.IoTDevice) public devices;
    mapping(string => address[]) public roomDevices; // roomId => device addresses

    // Session Management
    mapping(string => bytes32) public roomActiveSession; // roomId => active sessionId
    mapping(bytes32 => DataTypes.AdmissionSession) public sessions;
    mapping(string => bytes32[]) public roomSessions; // roomId => all historical sessions

    // Data Storage linked to Sessions
    mapping(bytes32 => DeviceReading[]) public sessionReadings;
    mapping(bytes32 => uint256[]) public sessionAnomalies;

    uint256 private _anomalyCounter;
    mapping(uint256 => AnomalyRecord) public anomalies;
    mapping(uint256 => AnomalyAcknowledgment) public anomalyAcks;

    // Access control for off-chain infrastructure
    mapping(address => address) public authorizedLoggers;

    uint256 public totalDevices;

    // Events
    event DeviceRegistered(
        address indexed device,
        string roomId,
        string deviceType
    );
    event SessionOpened(
        bytes32 indexed sessionId,
        string roomId,
        bytes32 patientId
    );
    event SessionClosed(
        bytes32 indexed sessionId,
        string roomId,
        uint256 endTime
    );
    event ReadingRecorded(
        address indexed device,
        bytes32 indexed sessionId,
        bytes32 readingHash
    );
    event AnomalyDetected(
        uint256 indexed id,
        bytes32 indexed sessionId,
        string severity
    );
    event AlertSent(
        uint256 indexed anomalyId,
        bytes32 indexed sessionId,
        uint256 timestamp
    );
    event AlertAcknowledged(
        uint256 indexed anomalyId,
        address indexed physician,
        uint256 timestamp
    );
    event AlertEscalated(uint256 indexed anomalyId, uint256 timestamp);

    constructor(address _userRegistry) {
        require(_userRegistry != address(0), "Invalid user registry address");
        userRegistry = UserRegistry(_userRegistry);
    }

    // ============ Modifiers ============

    modifier onlyAdmin() {
        require(
            userRegistry.userRoles(msg.sender) ==
                DataTypes.UserRole.HOSPITAL_ADMIN ||
                userRegistry.userRoles(msg.sender) ==
                DataTypes.UserRole.SUPER_ADMIN,
            "IoT: caller not admin"
        );
        require(userRegistry.isUserActive(msg.sender), "IoT: admin not active");
        _;
    }

    modifier onlyAuthorizedRelay() {
        require(
            authorizedLoggers[msg.sender] != address(0) ||
                devices[msg.sender].deviceWallet != address(0),
            "IoT: unauthorized relay or device"
        );
        if (devices[msg.sender].deviceWallet != address(0)) {
            require(devices[msg.sender].isActive, "IoT: device inactive");
        }
        _;
    }

    modifier onlyWithSessionAccess(bytes32 sessionId) {
        require(
            sessions[sessionId].isActive || sessions[sessionId].endTime != 0,
            "IoT: invalid session"
        );
        // Simplified access check for this task: Admin, Doctor, or the Relay
        bool isAuthorized = userRegistry.userRoles(msg.sender) ==
            DataTypes.UserRole.HOSPITAL_ADMIN ||
            userRegistry.userRoles(msg.sender) == DataTypes.UserRole.DOCTOR ||
            authorizedLoggers[msg.sender] != address(0);
        require(isAuthorized, "IoT: no session access");
        _;
    }

    // ============ Device Management ============

    /**
     * @notice Registers a device and binds it permanently to a room.
     * @param deviceWallet On-chain identity of the device.
     * @param deviceType Type of sensor.
     * @param deviceName Human-readable name.
     * @param metadataHash Hash of off-chain specs.
     * @param publicKeyHash Hash of the device's public key.
     * @param roomId Target room ID.
     */
    function registerDevice(
        address deviceWallet,
        string calldata deviceType,
        string calldata deviceName,
        bytes32 metadataHash,
        bytes32 publicKeyHash,
        string calldata roomId
    ) external onlyAdmin {
        require(deviceWallet != address(0), "IoT: zero address");
        require(
            devices[deviceWallet].deviceWallet == address(0),
            "IoT: already registered"
        );

        devices[deviceWallet] = DataTypes.IoTDevice({
            deviceWallet: deviceWallet,
            deviceType: deviceType,
            deviceName: deviceName,
            metadataHash: metadataHash,
            publicKeyHash: publicKeyHash,
            roomId: roomId,
            hospitalAdmin: msg.sender,
            registeredAt: block.timestamp,
            lastUpdate: block.timestamp,
            isActive: true
        });

        roomDevices[roomId].push(deviceWallet);
        totalDevices++;

        emit DeviceRegistered(deviceWallet, roomId, deviceType);
    }

    // ============ Session Management ============

    /**
     * @notice Opens a new admission session for a room and patient.
     */
    function openAdmissionSession(
        string calldata roomId,
        bytes32 patientId
    ) external onlyAdmin returns (bytes32) {
        require(
            roomActiveSession[roomId] == bytes32(0),
            "IoT: room has active session"
        );

        bytes32 sessionId = keccak256(
            abi.encodePacked(roomId, patientId, block.timestamp)
        );

        sessions[sessionId] = DataTypes.AdmissionSession({
            sessionId: sessionId,
            roomId: roomId,
            patientId: patientId,
            startTime: block.timestamp,
            endTime: 0,
            isActive: true
        });

        roomActiveSession[roomId] = sessionId;
        roomSessions[roomId].push(sessionId);

        emit SessionOpened(sessionId, roomId, patientId);
        return sessionId;
    }

    /**
     * @notice Closes an active admission session.
     */
    function closeAdmissionSession(string calldata roomId) external onlyAdmin {
        bytes32 sessionId = roomActiveSession[roomId];
        require(sessionId != bytes32(0), "IoT: no active session");

        sessions[sessionId].isActive = false;
        sessions[sessionId].endTime = block.timestamp;
        roomActiveSession[roomId] = bytes32(0);

        emit SessionClosed(sessionId, roomId, block.timestamp);
    }

    /**
     * @notice Returns the active session ID for a room.
     */
    function getActiveSession(
        string calldata roomId
    ) external view returns (bytes32) {
        return roomActiveSession[roomId];
    }

    // ============ Data Recording ============

    /**
     * @notice Anchors a telemetry reading to a session.
     */
    function recordReading(
        bytes32 sessionId,
        bytes32 readingHash,
        string calldata ipfsHash
    ) external onlyAuthorizedRelay {
        require(sessions[sessionId].isActive, "IoT: session not active");

        sessionReadings[sessionId].push(
            DeviceReading({
                sessionId: sessionId,
                readingHash: readingHash,
                ipfsHash: ipfsHash,
                timestamp: block.timestamp,
                device: msg.sender
            })
        );

        if (devices[msg.sender].deviceWallet != address(0)) {
            devices[msg.sender].lastUpdate = block.timestamp;
        }

        emit ReadingRecorded(msg.sender, sessionId, readingHash);
    }

    /**
     * @notice Logs a health anomaly detected by the system.
     */
    function logAnomaly(
        bytes32 sessionId,
        string calldata anomalyType,
        string calldata severity,
        string calldata ipfsHash
    ) external onlyAuthorizedRelay returns (uint256) {
        require(sessions[sessionId].isActive, "IoT: session not active");

        _anomalyCounter++;
        uint256 id = _anomalyCounter;

        anomalies[id] = AnomalyRecord({
            id: id,
            sessionId: sessionId,
            deviceAddress: msg.sender,
            anomalyType: anomalyType,
            severity: severity,
            timestamp: block.timestamp,
            ipfsHash: ipfsHash,
            loggedBy: msg.sender
        });

        sessionAnomalies[sessionId].push(id);

        emit AnomalyDetected(id, sessionId, severity);
        return id;
    }

    // ============ Acknowledgment System ============

    /**
     * @notice Records that an alert was dispatched.
     */
    function logAlertSent(uint256 anomalyId) external onlyAuthorizedRelay {
        require(anomalies[anomalyId].id != 0, "IoT: anomaly not found");
        anomalyAcks[anomalyId].sentAt = block.timestamp;

        emit AlertSent(
            anomalyId,
            anomalies[anomalyId].sessionId,
            block.timestamp
        );
    }

    /**
     * @notice Physician acknowledges the alert.
     */
    function acknowledgeAlert(uint256 anomalyId) external {
        require(anomalies[anomalyId].id != 0, "IoT: anomaly not found");
        require(
            userRegistry.userRoles(msg.sender) == DataTypes.UserRole.DOCTOR,
            "IoT: only doctors can acknowledge"
        );

        anomalyAcks[anomalyId].acknowledgedAt = block.timestamp;
        anomalyAcks[anomalyId].acknowledgedBy = msg.sender;

        emit AlertAcknowledged(anomalyId, msg.sender, block.timestamp);
    }

    /**
     * @notice Logs an escalation if no acknowledgment was received.
     */
    function logEscalation(uint256 anomalyId) external onlyAuthorizedRelay {
        require(anomalies[anomalyId].id != 0, "IoT: anomaly not found");
        require(!anomalyAcks[anomalyId].isEscalated, "IoT: already escalated");

        anomalyAcks[anomalyId].isEscalated = true;
        anomalyAcks[anomalyId].escalatedAt = block.timestamp;

        emit AlertEscalated(anomalyId, block.timestamp);
    }

    // ============ Helpers & Access ============

    function getHospitalDeviceCount(
        address hospitalAdmin
    ) external view returns (uint256) {
        require(
            userRegistry.userRoles(hospitalAdmin) ==
                DataTypes.UserRole.HOSPITAL_ADMIN,
            "Not a hospital admin"
        );

        uint256 count = 0;
        address[] memory hospitalUsers = userRegistry.getHospitalUsers(
            hospitalAdmin
        );

        for (uint256 i = 0; i < hospitalUsers.length; i++) {
            if (
                userRegistry.userRoles(hospitalUsers[i]) ==
                DataTypes.UserRole.IOT_DEVICE
            ) {
                count++;
            }
        }

        return count;
    }

    function authorizeLogger(address logger) external onlyAdmin {
        authorizedLoggers[logger] = msg.sender;
    }

    function deactivateDevice(address deviceWallet) external onlyAdmin {
        devices[deviceWallet].isActive = false;
    }

    function getSessionReadings(
        bytes32 sessionId
    )
        external
        view
        onlyWithSessionAccess(sessionId)
        returns (DeviceReading[] memory)
    {
        return sessionReadings[sessionId];
    }

    function getSessionAnomalies(
        bytes32 sessionId
    )
        external
        view
        onlyWithSessionAccess(sessionId)
        returns (uint256[] memory)
    {
        return sessionAnomalies[sessionId];
    }
}
