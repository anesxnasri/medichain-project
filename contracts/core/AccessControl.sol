// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "../utils/DataTypes.sol";

contract AccessControl {
    mapping(address => DataTypes.UserRole) public userRoles;
    mapping(address => address) public hospitalAdmins;

    // Super Admin transfer mechanism
    address public pendingSuperAdmin;
    uint256 public superAdminTransferInitiated;

    // Role change history
    struct RoleChange {
        DataTypes.UserRole previousRole;
        DataTypes.UserRole newRole;
        uint256 timestamp;
        address changedBy;
    }
    mapping(address => RoleChange[]) public roleHistory;

    // Events
    event RoleChanged(
        address indexed user,
        DataTypes.UserRole indexed previousRole,
        DataTypes.UserRole indexed newRole,
        address changedBy,
        uint256 timestamp
    );

    event HospitalAdminAssigned(
        address indexed user,
        address indexed hospitalAdmin,
        uint256 timestamp
    );

    event SuperAdminTransferInitiated(
        address indexed currentAdmin,
        address indexed pendingAdmin,
        uint256 timestamp
    );

    event SuperAdminTransferCompleted(
        address indexed previousAdmin,
        address indexed newAdmin,
        uint256 timestamp
    );

    event SuperAdminTransferCancelled(
        address indexed currentAdmin,
        address indexed cancelledPendingAdmin,
        uint256 timestamp
    );

    modifier onlyRole(DataTypes.UserRole role) {
        require(userRoles[msg.sender] == role, "Unauthorized: Invalid role");
        _;
    }

    modifier onlyAdmin() {
        require(
            userRoles[msg.sender] == DataTypes.UserRole.SUPER_ADMIN ||
                userRoles[msg.sender] == DataTypes.UserRole.HOSPITAL_ADMIN,
            "Unauthorized: Admin access required"
        );
        _;
    }

    modifier onlySuperAdmin() {
        require(
            userRoles[msg.sender] == DataTypes.UserRole.SUPER_ADMIN,
            "Unauthorized: Super Admin access required"
        );
        _;
    }

    function _setRole(address user, DataTypes.UserRole role) internal {
        DataTypes.UserRole previousRole = userRoles[user];
        userRoles[user] = role;

        // Record role change in history
        roleHistory[user].push(
            RoleChange({
                previousRole: previousRole,
                newRole: role,
                timestamp: block.timestamp,
                changedBy: msg.sender
            })
        );

        emit RoleChanged(user, previousRole, role, msg.sender, block.timestamp);
    }

    function _setHospitalAdmin(address user, address hospitalAdmin) internal {
        hospitalAdmins[user] = hospitalAdmin;
        emit HospitalAdminAssigned(user, hospitalAdmin, block.timestamp);
    }

    // Super Admin transfer functions
    function initiateSuperAdminTransfer(
        address newSuperAdmin
    ) external onlySuperAdmin {
        require(newSuperAdmin != address(0), "Invalid address");
        require(newSuperAdmin != msg.sender, "Cannot transfer to self");

        pendingSuperAdmin = newSuperAdmin;
        superAdminTransferInitiated = block.timestamp;

        emit SuperAdminTransferInitiated(
            msg.sender,
            newSuperAdmin,
            block.timestamp
        );
    }

    function acceptSuperAdminTransfer() external {
        require(msg.sender == pendingSuperAdmin, "Not the pending super admin");
        require(pendingSuperAdmin != address(0), "No pending transfer");

        address previousAdmin = _getSuperAdmin();

        // Transfer role
        userRoles[msg.sender] = DataTypes.UserRole.SUPER_ADMIN;
        userRoles[previousAdmin] = DataTypes.UserRole.NONE;

        emit SuperAdminTransferCompleted(
            previousAdmin,
            msg.sender,
            block.timestamp
        );

        // Clear pending transfer
        pendingSuperAdmin = address(0);
        superAdminTransferInitiated = 0;
    }

    function cancelSuperAdminTransfer() external onlySuperAdmin {
        require(pendingSuperAdmin != address(0), "No pending transfer");

        address cancelled = pendingSuperAdmin;
        pendingSuperAdmin = address(0);
        superAdminTransferInitiated = 0;

        emit SuperAdminTransferCancelled(
            msg.sender,
            cancelled,
            block.timestamp
        );
    }

    // View functions
    function getRoleHistory(
        address user
    ) external view returns (RoleChange[] memory) {
        return roleHistory[user];
    }

    function _getSuperAdmin() internal view virtual returns (address) {
        // This will be overridden in UserRegistry
        return address(0);
    }
}
