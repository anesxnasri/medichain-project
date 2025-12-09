// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "./AccessControl.sol";
import "../utils/DataTypes.sol";

contract UserRegistry is AccessControl {
    mapping(address => DataTypes.User) public users;
    mapping(address => DataTypes.Hospital) public hospitals;
    mapping(address => address[]) public hospitalUsers;
    mapping(address => address) public userHospital; // user => hospital admin

    // Array to track all registered user addresses for enumeration
    address[] private allUsers;
    mapping(address => uint256) private userIndex; // user => index in allUsers array

    address public superAdmin;
    uint256 public totalUsers;
    uint256 public totalHospitals;

    // الأحداث المحسنة
    event UserRegistered(
        address indexed user,
        DataTypes.UserRole role,
        address indexed hospitalAdmin,
        string profileIpfsHash,
        uint256 timestamp
    );

    event HospitalRegistered(
        address indexed hospital,
        address indexed admin,
        string name,
        string location,
        uint256 timestamp
    );

    event UserRoleUpdated(
        address indexed user,
        DataTypes.UserRole oldRole,
        DataTypes.UserRole newRole,
        address indexed updatedBy,
        uint256 timestamp
    );

    event UserStatusChanged(
        address indexed user,
        bool oldStatus,
        bool newStatus,
        address indexed changedBy,
        uint256 timestamp
    );

    event HospitalStatusChanged(
        address indexed hospital,
        bool oldStatus,
        bool newStatus,
        address indexed changedBy,
        uint256 timestamp
    );

    event UserInfoUpdated(
        address indexed user,
        string oldInfoHash,
        string newInfoHash,
        address indexed updatedBy,
        uint256 timestamp
    );

    constructor() {
        superAdmin = msg.sender;
        _setRole(msg.sender, DataTypes.UserRole.SUPER_ADMIN);

        // تهيئة المستخدم الأساسي
        users[msg.sender] = DataTypes.User({
            wallet: msg.sender,
            role: DataTypes.UserRole.SUPER_ADMIN,
            profileIpfsHash: "",
            registeredAt: block.timestamp,
            isActive: true
        });

        totalUsers = 1;
    }

    function registerHospital(
        address adminWallet,
        string memory name,
        string memory location
    ) external onlyRole(DataTypes.UserRole.SUPER_ADMIN) {
        require(users[adminWallet].wallet == address(0), "User already exists");
        require(bytes(name).length > 0, "Hospital name required");
        require(bytes(location).length > 0, "Hospital location required");

        users[adminWallet] = DataTypes.User({
            wallet: adminWallet,
            role: DataTypes.UserRole.HOSPITAL_ADMIN,
            profileIpfsHash: "",
            registeredAt: block.timestamp,
            isActive: true
        });

        hospitals[adminWallet] = DataTypes.Hospital({
            adminWallet: adminWallet,
            name: name,
            location: location,
            createdAt: block.timestamp,
            isActive: true
        });

        _setRole(adminWallet, DataTypes.UserRole.HOSPITAL_ADMIN);
        totalUsers++;
        totalHospitals++;

        emit HospitalRegistered(
            adminWallet,
            adminWallet,
            name,
            location,
            block.timestamp
        );
    }

    function registerUser(
        address userWallet,
        DataTypes.UserRole role,
        string memory profileIpfsHash
    ) external onlyAdmin {
        require(users[userWallet].wallet == address(0), "User already exists");
        require(
            role != DataTypes.UserRole.SUPER_ADMIN,
            "Cannot register super admin"
        );
        require(userWallet != address(0), "Invalid user address");

        // التحقق من أن المستشفى نشط
        if (userRoles[msg.sender] == DataTypes.UserRole.HOSPITAL_ADMIN) {
            require(hospitals[msg.sender].isActive, "Hospital is not active");
            require(
                role == DataTypes.UserRole.DOCTOR ||
                    role == DataTypes.UserRole.PATIENT ||
                    role == DataTypes.UserRole.ASSISTANT ||
                    role == DataTypes.UserRole.IOT_DEVICE,
                "Hospital admin can only register doctors, patients, assistants, or IoT devices"
            );
        }

        users[userWallet] = DataTypes.User({
            wallet: userWallet,
            role: role,
            profileIpfsHash: profileIpfsHash,
            registeredAt: block.timestamp,
            isActive: true
        });

        _setRole(userWallet, role);
        _setHospitalAdmin(userWallet, msg.sender);
        userHospital[userWallet] = msg.sender;

        if (userRoles[msg.sender] == DataTypes.UserRole.HOSPITAL_ADMIN) {
            hospitalUsers[msg.sender].push(userWallet);
        }

        // Add to global users array for enumeration
        userIndex[userWallet] = allUsers.length;
        allUsers.push(userWallet);

        totalUsers++;

        emit UserRegistered(
            userWallet,
            role,
            msg.sender,
            profileIpfsHash,
            block.timestamp
        );
    }

    function updateUserRole(
        address userWallet,
        DataTypes.UserRole newRole
    ) external onlyAdmin {
        require(users[userWallet].wallet != address(0), "User not found");
        require(
            newRole != DataTypes.UserRole.SUPER_ADMIN,
            "Cannot set super admin role"
        );
        require(users[userWallet].isActive, "User is not active");

        DataTypes.UserRole oldRole = users[userWallet].role;
        users[userWallet].role = newRole;
        _setRole(userWallet, newRole);

        emit UserRoleUpdated(
            userWallet,
            oldRole,
            newRole,
            msg.sender,
            block.timestamp
        );
    }

    function updateUserStatus(
        address userWallet,
        bool isActive
    ) external onlyAdmin {
        require(users[userWallet].wallet != address(0), "User not found");
        bool oldStatus = users[userWallet].isActive;
        users[userWallet].isActive = isActive;

        emit UserStatusChanged(
            userWallet,
            oldStatus,
            isActive,
            msg.sender,
            block.timestamp
        );
    }

    function updateHospitalStatus(
        address hospitalAdmin,
        bool isActive
    ) external onlyRole(DataTypes.UserRole.SUPER_ADMIN) {
        require(
            hospitals[hospitalAdmin].adminWallet != address(0),
            "Hospital not found"
        );
        bool oldStatus = hospitals[hospitalAdmin].isActive;
        hospitals[hospitalAdmin].isActive = isActive;
        users[hospitalAdmin].isActive = isActive;

        emit HospitalStatusChanged(
            hospitalAdmin,
            oldStatus,
            isActive,
            msg.sender,
            block.timestamp
        );
    }

    function updateUserInfo(
        address userWallet,
        string memory profileIpfsHash
    ) external {
        require(users[userWallet].wallet != address(0), "User not found");
        require(
            msg.sender == userWallet ||
                userRoles[msg.sender] == DataTypes.UserRole.HOSPITAL_ADMIN ||
                userRoles[msg.sender] == DataTypes.UserRole.SUPER_ADMIN,
            "Not authorized to update user info"
        );

        string memory oldInfoHash = users[userWallet].profileIpfsHash;
        users[userWallet].profileIpfsHash = profileIpfsHash;

        emit UserInfoUpdated(
            userWallet,
            oldInfoHash,
            profileIpfsHash,
            msg.sender,
            block.timestamp
        );
    }

    function getUser(
        address userWallet
    ) external view returns (DataTypes.User memory) {
        return users[userWallet];
    }

    function getHospital(
        address hospitalAdmin
    ) external view returns (DataTypes.Hospital memory) {
        return hospitals[hospitalAdmin];
    }

    function getHospitalUsers(
        address hospitalAdmin
    ) external view returns (address[] memory) {
        require(
            userRoles[hospitalAdmin] == DataTypes.UserRole.HOSPITAL_ADMIN,
            "Not a hospital admin"
        );
        return hospitalUsers[hospitalAdmin];
    }

    function getUserHospital(
        address userWallet
    ) external view returns (address) {
        return userHospital[userWallet];
    }

    function isUserRegistered(address userWallet) external view returns (bool) {
        return users[userWallet].wallet != address(0);
    }

    function isUserActive(address userWallet) external view returns (bool) {
        return
            users[userWallet].wallet != address(0) &&
            users[userWallet].isActive;
    }

    function getUsersByRole(
        DataTypes.UserRole role
    ) external view returns (address[] memory) {
        // Count users with the specified role first
        uint256 count = 0;
        for (uint256 i = 0; i < allUsers.length; i++) {
            if (users[allUsers[i]].role == role) {
                count++;
            }
        }

        // Create array with exact size needed
        address[] memory result = new address[](count);
        uint256 index = 0;

        // Fill the array
        for (uint256 i = 0; i < allUsers.length; i++) {
            if (users[allUsers[i]].role == role) {
                result[index] = allUsers[i];
                index++;
            }
        }

        return result;
    }

    // دالة مساعدة للتحقق من صلاحية المستشفى لإدارة مستخدم
    function canManageUser(
        address manager,
        address user
    ) external view returns (bool) {
        if (userRoles[manager] == DataTypes.UserRole.SUPER_ADMIN) {
            return true;
        }

        if (userRoles[manager] == DataTypes.UserRole.HOSPITAL_ADMIN) {
            return userHospital[user] == manager;
        }

        return false;
    }

    // دوال إضافية للإحصائيات والتقارير
    function getAllUsers() external view returns (address[] memory) {
        return allUsers;
    }

    function getActiveHospitals() external view returns (address[] memory) {
        uint256 count = 0;
        address[] memory tempHospitals = new address[](totalHospitals);

        // Count active hospitals
        for (uint256 i = 0; i < allUsers.length; i++) {
            address user = allUsers[i];
            if (
                users[user].role == DataTypes.UserRole.HOSPITAL_ADMIN &&
                hospitals[user].isActive
            ) {
                tempHospitals[count] = user;
                count++;
            }
        }

        // Create result array with exact size
        address[] memory result = new address[](count);
        for (uint256 i = 0; i < count; i++) {
            result[i] = tempHospitals[i];
        }

        return result;
    }

    function getHospitalStats(
        address hospitalAdmin
    )
        external
        view
        returns (
            uint256 doctorCount,
            uint256 patientCount,
            uint256 assistantCount,
            uint256 iotDeviceCount
        )
    {
        require(
            userRoles[hospitalAdmin] == DataTypes.UserRole.HOSPITAL_ADMIN,
            "Not a hospital admin"
        );

        address[] memory hospitalUsersList = hospitalUsers[hospitalAdmin];

        for (uint256 i = 0; i < hospitalUsersList.length; i++) {
            DataTypes.UserRole role = users[hospitalUsersList[i]].role;

            if (role == DataTypes.UserRole.DOCTOR) doctorCount++;
            else if (role == DataTypes.UserRole.PATIENT) patientCount++;
            else if (role == DataTypes.UserRole.ASSISTANT) assistantCount++;
            else if (role == DataTypes.UserRole.IOT_DEVICE) iotDeviceCount++;
        }
    }

    // Override _getSuperAdmin from AccessControl
    function _getSuperAdmin() internal view override returns (address) {
        return superAdmin;
    }
}
