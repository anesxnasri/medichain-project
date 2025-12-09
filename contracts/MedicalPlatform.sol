// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "./core/UserRegistry.sol";
import "./services/MedicalRecords.sol";
import "./services/AppointmentSystem.sol";
import "./services/IoTDeviceRegistry.sol";
import "./utils/DataTypes.sol";

/**
 * @title MedicalPlatform
 * @notice Main contract that coordinates all platform contracts and provides unified access
 */
contract MedicalPlatform {
    UserRegistry public userRegistry;
    MedicalRecords public medicalRecords;
    AppointmentSystem public appointmentSystem;
    IoTDeviceRegistry public iotDeviceRegistry;

    address public platformOwner;
    bool public isPlatformActive;

    event PlatformDeployed(
        address indexed userRegistry,
        address indexed medicalRecords,
        address indexed appointmentSystem,
        address iotDeviceRegistry,
        uint256 timestamp
    );

    event PlatformStatusChanged(
        bool oldStatus,
        bool newStatus,
        address indexed changedBy,
        uint256 timestamp
    );

    event ContractUpgraded(
        string contractName,
        address oldAddress,
        address newAddress,
        address indexed upgradedBy,
        uint256 timestamp
    );

    constructor() {
        platformOwner = msg.sender;
        isPlatformActive = false;
    }

    /**
     * @notice Initialize the platform with all contract addresses
     * @dev This should be called once after all contracts are deployed
     */
    function initialize(
        address _userRegistry,
        address _medicalRecords,
        address _appointmentSystem,
        address _iotDeviceRegistry
    ) external onlyOwner {
        require(!isPlatformActive, "Platform already initialized");
        require(_userRegistry != address(0), "Invalid UserRegistry address");
        require(
            _medicalRecords != address(0),
            "Invalid MedicalRecords address"
        );
        require(
            _appointmentSystem != address(0),
            "Invalid AppointmentSystem address"
        );
        require(
            _iotDeviceRegistry != address(0),
            "Invalid IoTDeviceRegistry address"
        );

        userRegistry = UserRegistry(_userRegistry);
        medicalRecords = MedicalRecords(_medicalRecords);
        appointmentSystem = AppointmentSystem(_appointmentSystem);
        iotDeviceRegistry = IoTDeviceRegistry(_iotDeviceRegistry);

        isPlatformActive = true;

        emit PlatformDeployed(
            _userRegistry,
            _medicalRecords,
            _appointmentSystem,
            _iotDeviceRegistry,
            block.timestamp
        );
    }

    // ============ Platform Management Functions ============

    function setPlatformStatus(bool status) external onlyOwner {
        bool oldStatus = isPlatformActive;
        isPlatformActive = status;

        emit PlatformStatusChanged(
            oldStatus,
            status,
            msg.sender,
            block.timestamp
        );
    }

    function upgradeUserRegistry(address newAddress) external onlyOwner {
        address oldAddress = address(userRegistry);
        userRegistry = UserRegistry(newAddress);

        emit ContractUpgraded(
            "UserRegistry",
            oldAddress,
            newAddress,
            msg.sender,
            block.timestamp
        );
    }

    function upgradeMedicalRecords(address newAddress) external onlyOwner {
        address oldAddress = address(medicalRecords);
        medicalRecords = MedicalRecords(newAddress);

        emit ContractUpgraded(
            "MedicalRecords",
            oldAddress,
            newAddress,
            msg.sender,
            block.timestamp
        );
    }

    function upgradeAppointmentSystem(address newAddress) external onlyOwner {
        address oldAddress = address(appointmentSystem);
        appointmentSystem = AppointmentSystem(newAddress);

        emit ContractUpgraded(
            "AppointmentSystem",
            oldAddress,
            newAddress,
            msg.sender,
            block.timestamp
        );
    }

    function upgradeIoTDeviceRegistry(address newAddress) external onlyOwner {
        address oldAddress = address(iotDeviceRegistry);
        iotDeviceRegistry = IoTDeviceRegistry(newAddress);

        emit ContractUpgraded(
            "IoTDeviceRegistry",
            oldAddress,
            newAddress,
            msg.sender,
            block.timestamp
        );
    }

    // ============ Platform Statistics and Dashboard ============

    struct PlatformStats {
        uint256 totalUsers;
        uint256 totalHospitals;
        uint256 totalRecords;
        uint256 totalAppointments;
        uint256 totalDevices;
        uint256 totalAccessGrants;
    }

    function getPlatformStats() external view returns (PlatformStats memory) {
        return
            PlatformStats({
                totalUsers: userRegistry.totalUsers(),
                totalHospitals: userRegistry.totalHospitals(),
                totalRecords: medicalRecords.totalRecords(),
                totalAppointments: appointmentSystem.appointmentCounter(),
                totalDevices: iotDeviceRegistry.totalDevices(),
                totalAccessGrants: medicalRecords.totalAccessGrants()
            });
    }

    struct HospitalDashboard {
        uint256 doctorCount;
        uint256 patientCount;
        uint256 assistantCount;
        uint256 iotDeviceCount;
        uint256 recordCount;
        uint256 appointmentCount;
        uint256 deviceCount;
    }

    function getHospitalDashboard(
        address hospitalAdmin
    ) external view returns (HospitalDashboard memory) {
        require(
            userRegistry.userRoles(hospitalAdmin) ==
                DataTypes.UserRole.HOSPITAL_ADMIN,
            "Not a hospital admin"
        );

        (
            uint256 doctorCount,
            uint256 patientCount,
            uint256 assistantCount,
            uint256 iotDeviceCount
        ) = userRegistry.getHospitalStats(hospitalAdmin);

        return
            HospitalDashboard({
                doctorCount: doctorCount,
                patientCount: patientCount,
                assistantCount: assistantCount,
                iotDeviceCount: iotDeviceCount,
                recordCount: medicalRecords.getHospitalRecordCount(
                    hospitalAdmin
                ),
                appointmentCount: appointmentSystem.getHospitalAppointmentCount(
                    hospitalAdmin
                ),
                deviceCount: iotDeviceRegistry.getHospitalDeviceCount(
                    hospitalAdmin
                )
            });
    }

    // ============ Unified Access Functions ============

    /**
     * @notice Get complete user profile with all related data
     */
    function getUserProfile(
        address userWallet
    )
        external
        view
        returns (
            DataTypes.User memory user,
            DataTypes.Hospital memory hospital,
            address hospitalAdmin,
            bool isActive
        )
    {
        user = userRegistry.getUser(userWallet);
        hospitalAdmin = userRegistry.getUserHospital(userWallet);

        if (user.role == DataTypes.UserRole.HOSPITAL_ADMIN) {
            hospital = userRegistry.getHospital(userWallet);
        } else if (hospitalAdmin != address(0)) {
            hospital = userRegistry.getHospital(hospitalAdmin);
        }

        isActive = userRegistry.isUserActive(userWallet);

        return (user, hospital, hospitalAdmin, isActive);
    }

    /**
     * @notice Check if platform and all components are operational
     */
    function healthCheck()
        external
        view
        returns (
            bool platformActive,
            bool userRegistryExists,
            bool medicalRecordsExists,
            bool appointmentSystemExists,
            bool iotDeviceRegistryExists
        )
    {
        return (
            isPlatformActive,
            address(userRegistry) != address(0),
            address(medicalRecords) != address(0),
            address(appointmentSystem) != address(0),
            address(iotDeviceRegistry) != address(0)
        );
    }

    /**
     * @notice Get all contract addresses
     */
    function getContractAddresses()
        external
        view
        returns (
            address userReg,
            address medRec,
            address apptSys,
            address iotReg
        )
    {
        return (
            address(userRegistry),
            address(medicalRecords),
            address(appointmentSystem),
            address(iotDeviceRegistry)
        );
    }

    // ============ Modifiers ============

    modifier onlyOwner() {
        require(msg.sender == platformOwner, "Only platform owner");
        _;
    }

    modifier whenActive() {
        require(isPlatformActive, "Platform is not active");
        _;
    }
}
