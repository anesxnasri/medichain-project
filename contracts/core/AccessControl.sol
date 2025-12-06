// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "../utils/DataTypes.sol";

contract AccessControl {
    mapping(address => DataTypes.UserRole) public userRoles;
    mapping(address => address) public hospitalAdmins;
    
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

    function _setRole(address user, DataTypes.UserRole role) internal {
        userRoles[user] = role;
    }

    function _setHospitalAdmin(address user, address hospitalAdmin) internal {
        hospitalAdmins[user] = hospitalAdmin;
    }
}