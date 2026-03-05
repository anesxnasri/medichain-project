// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/**
 * @title AnomalyLogger
 * @dev Records health anomalies detected by IoT devices for immutable logging.
 */
contract AnomalyLogger {
    struct AnomalyEvent {
        uint256 id;
        address deviceAddress;
        address patientAddress;
        string anomalyType;
        string severity;
        uint256 timestamp;
        bytes32 dataHash;
    }

    uint256 private _anomalyCounter;
    mapping(uint256 => AnomalyEvent) public anomalies;
    mapping(address => uint256[]) public patientAnomalies;

    event AnomalyDetected(
        uint256 indexed id,
        address indexed patient,
        string anomalyType,
        uint256 timestamp
    );

    /**
     * @notice Logs a new anomaly detected by an IoT device
     * @param deviceAddress Address of the device that detected the anomaly
     * @param patientAddress Address of the patient the anomaly belongs to
     * @param anomalyType Type of anomaly (e.g., "high_heart_rate")
     * @param severity Severity level (e.g., "critical")
     */
    function logAnomaly(
        address deviceAddress,
        address patientAddress,
        string calldata anomalyType,
        string calldata severity
    ) external returns (uint256) {
        _anomalyCounter++;
        uint256 newId = _anomalyCounter;

        anomalies[newId] = AnomalyEvent({
            id: newId,
            deviceAddress: deviceAddress,
            patientAddress: patientAddress,
            anomalyType: anomalyType,
            severity: severity,
            timestamp: block.timestamp,
            dataHash: bytes32(0) // Placeholder for future IPFS hash
        });

        patientAnomalies[patientAddress].push(newId);

        emit AnomalyDetected(newId, patientAddress, anomalyType, block.timestamp);

        return newId;
    }

    /**
     * @notice Retrieves details of a specific anomaly
     * @param id The ID of the anomaly to retrieve
     */
    function getAnomaly(uint256 id) external view returns (AnomalyEvent memory) {
        require(id > 0 && id <= _anomalyCounter, "Invalid anomaly ID");
        return anomalies[id];
    }

    /**
     * @notice Retrieves all anomaly IDs associated with a patient
     * @param patient The address of the patient
     */
    function getPatientAnomalies(address patient) external view returns (uint256[] memory) {
        return patientAnomalies[patient];
    }
}
