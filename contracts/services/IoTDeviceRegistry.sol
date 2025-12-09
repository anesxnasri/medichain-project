// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "../core/UserRegistry.sol";
import "../utils/DataTypes.sol";

contract IoTDeviceRegistry {
    UserRegistry public userRegistry;

    struct DeviceReading {
        bytes32 readingHash;
        string ipfsHash; // IPFS hash containing the actual reading data
        uint256 timestamp;
        address device;
    }

    mapping(address => DataTypes.IoTDevice) public devices;
    mapping(address => address) public devicePatient; // device => patient
    mapping(address => address[]) public patientDevices; // patient => devices[]
    mapping(address => DeviceReading[]) public deviceReadings;
    mapping(address => uint256) public deviceReadingCount;

    uint256 public totalDevices;

    event DeviceRegistered(
        address indexed device,
        address indexed patient,
        address indexed hospitalAdmin,
        string deviceType,
        string deviceName,
        uint256 timestamp
    );

    event DeviceStatusUpdated(
        address indexed device,
        bool oldStatus,
        bool newStatus,
        address indexed updatedBy,
        uint256 timestamp
    );

    event DevicePatientAssigned(
        address indexed device,
        address indexed patient,
        address indexed assignedBy,
        uint256 timestamp
    );

    event ReadingRecorded(
        address indexed device,
        address indexed patient,
        bytes32 indexed readingHash,
        string ipfsHash,
        uint256 timestamp
    );

    constructor(address _userRegistry) {
        require(_userRegistry != address(0), "Invalid user registry address");
        userRegistry = UserRegistry(_userRegistry);
    }

    function registerDevice(
        address deviceWallet,
        string memory deviceType,
        string memory deviceName
    ) external onlyHospitalAdmin {
        require(deviceWallet != address(0), "Invalid device address");
        require(
            devices[deviceWallet].deviceWallet == address(0),
            "Device already registered"
        );
        require(bytes(deviceType).length > 0, "Device type required");
        require(bytes(deviceName).length > 0, "Device name required");

        devices[deviceWallet] = DataTypes.IoTDevice({
            deviceWallet: deviceWallet,
            deviceType: deviceType,
            deviceName: deviceName,
            lastUpdate: block.timestamp,
            isActive: true
        });

        totalDevices++;

        emit DeviceRegistered(
            deviceWallet,
            address(0),
            msg.sender,
            deviceType,
            deviceName,
            block.timestamp
        );
    }

    function assignDeviceToPatient(
        address deviceWallet,
        address patient
    ) external onlyHospitalAdmin {
        require(
            devices[deviceWallet].deviceWallet != address(0),
            "Device not registered"
        );
        require(userRegistry.isUserActive(patient), "Patient not active");
        require(
            userRegistry.userRoles(patient) == DataTypes.UserRole.PATIENT,
            "Address is not a patient"
        );

        // Verify patient belongs to this hospital
        require(
            userRegistry.userHospital(patient) == msg.sender,
            "Patient not in your hospital"
        );

        // If device was assigned to another patient, remove it from that patient's list
        address currentPatient = devicePatient[deviceWallet];
        if (currentPatient != address(0) && currentPatient != patient) {
            _removeDeviceFromPatient(deviceWallet, currentPatient);
        }

        devicePatient[deviceWallet] = patient;
        patientDevices[patient].push(deviceWallet);

        emit DevicePatientAssigned(
            deviceWallet,
            patient,
            msg.sender,
            block.timestamp
        );
    }

    function recordReading(
        bytes32 readingHash,
        string memory ipfsHash
    ) external onlyDevice {
        require(bytes(ipfsHash).length > 0, "IPFS hash required");
        require(devices[msg.sender].isActive, "Device not active");

        address patient = devicePatient[msg.sender];
        require(patient != address(0), "Device not assigned to patient");

        DeviceReading memory reading = DeviceReading({
            readingHash: readingHash,
            ipfsHash: ipfsHash,
            timestamp: block.timestamp,
            device: msg.sender
        });

        deviceReadings[msg.sender].push(reading);
        deviceReadingCount[msg.sender]++;

        // Update device last update time
        devices[msg.sender].lastUpdate = block.timestamp;

        emit ReadingRecorded(
            msg.sender,
            patient,
            readingHash,
            ipfsHash,
            block.timestamp
        );
    }

    function updateDeviceStatus(
        address deviceWallet,
        bool isActive
    ) external onlyHospitalAdmin {
        require(
            devices[deviceWallet].deviceWallet != address(0),
            "Device not registered"
        );

        bool oldStatus = devices[deviceWallet].isActive;
        devices[deviceWallet].isActive = isActive;

        emit DeviceStatusUpdated(
            deviceWallet,
            oldStatus,
            isActive,
            msg.sender,
            block.timestamp
        );
    }

    // View functions
    function getDevice(
        address deviceWallet
    ) external view returns (DataTypes.IoTDevice memory) {
        return devices[deviceWallet];
    }

    function getPatientDevices(
        address patient
    ) external view returns (address[] memory) {
        return patientDevices[patient];
    }

    function getDeviceReadings(
        address deviceWallet
    )
        external
        view
        onlyWithDeviceAccess(deviceWallet)
        returns (DeviceReading[] memory)
    {
        return deviceReadings[deviceWallet];
    }

    function getLatestReading(
        address deviceWallet
    )
        external
        view
        onlyWithDeviceAccess(deviceWallet)
        returns (DeviceReading memory)
    {
        require(deviceReadingCount[deviceWallet] > 0, "No readings available");
        return
            deviceReadings[deviceWallet][deviceReadingCount[deviceWallet] - 1];
    }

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

    // Internal helper functions
    function _removeDeviceFromPatient(
        address deviceWallet,
        address patient
    ) internal {
        address[] storage patientDeviceList = patientDevices[patient];
        for (uint256 i = 0; i < patientDeviceList.length; i++) {
            if (patientDeviceList[i] == deviceWallet) {
                patientDeviceList[i] = patientDeviceList[
                    patientDeviceList.length - 1
                ];
                patientDeviceList.pop();
                break;
            }
        }
    }

    // Modifiers
    modifier onlyHospitalAdmin() {
        require(
            userRegistry.userRoles(msg.sender) ==
                DataTypes.UserRole.HOSPITAL_ADMIN,
            "Only hospital admins can call this"
        );
        require(
            userRegistry.isUserActive(msg.sender),
            "Hospital admin not active"
        );
        _;
    }

    modifier onlyDevice() {
        require(
            devices[msg.sender].deviceWallet != address(0),
            "Only registered devices can call this"
        );
        _;
    }

    modifier onlyWithDeviceAccess(address deviceWallet) {
        address patient = devicePatient[deviceWallet];
        require(patient != address(0), "Device not assigned");

        bool isPatient = msg.sender == patient;
        bool isDoctor = userRegistry.userRoles(msg.sender) ==
            DataTypes.UserRole.DOCTOR;
        bool isHospitalAdmin = userRegistry.userRoles(msg.sender) ==
            DataTypes.UserRole.HOSPITAL_ADMIN;
        bool isSuperAdmin = userRegistry.userRoles(msg.sender) ==
            DataTypes.UserRole.SUPER_ADMIN;

        require(
            isPatient || isDoctor || isHospitalAdmin || isSuperAdmin,
            "No access to device readings"
        );

        // If doctor, verify they have access to the patient
        if (isDoctor) {
            // This would ideally check MedicalRecords access permissions
            // For now, we require same hospital
            require(
                userRegistry.userHospital(msg.sender) ==
                    userRegistry.userHospital(patient),
                "Doctor must be from same hospital"
            );
        }

        _;
    }
}
