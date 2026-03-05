// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "../utils/DataTypes.sol";

/**
 * @title MediChainAccessControl
 * @dev Role-based access control using OpenZeppelin's AccessControl.
 * Defines roles for the MediChain platform: DEFAULT_ADMIN, HOSPITAL_ADMIN, DOCTOR, PATIENT.
 */
abstract contract MediChainAccessControl is AccessControl {
    // --- Role Definitions ---
    bytes32 public constant HOSPITAL_ADMIN_ROLE =
        keccak256("HOSPITAL_ADMIN_ROLE");
    bytes32 public constant DOCTOR_ROLE = keccak256("DOCTOR_ROLE");
    bytes32 public constant PATIENT_ROLE = keccak256("PATIENT_ROLE");
    bytes32 public constant ASSISTANT_ROLE = keccak256("ASSISTANT_ROLE");
    bytes32 public constant IOT_DEVICE_ROLE = keccak256("IOT_DEVICE_ROLE");

    // --- Doctor-Hospital Linking ---
    // Maps a doctor's address to hospital admin's address (hospital ID)
    mapping(address => address) public doctorToHospital;

    // --- User Status ---
    mapping(address => bool) public isUserActive;

    // Custom Errors
    error NotAuthorized(address account, bytes32 role);
    error DoctorSuspended(address doctor);
    error NotADoctor(address account);

    // --- Events ---
    event DoctorLinkedToHospital(
        address indexed doctor,
        address indexed hospitalAdmin,
        uint256 timestamp
    );
    event UserStatusChanged(
        address indexed user,
        bool isActive,
        address indexed changedBy,
        uint256 timestamp
    );

    // --- Modifiers ---

    /**
     * @dev Modifier to check if a doctor is active and not suspended.
     */
    modifier onlyActiveDoctor(address doctor) {
        if (!hasRole(DOCTOR_ROLE, doctor)) revert NotADoctor(doctor);
        if (!isUserActive[doctor]) revert DoctorSuspended(doctor);
        _;
    }

    /**
     * @dev Modifier to check if caller is a hospital admin and can manage the target user.
     * Hospital admins can only manage users linked to their hospital.
     */
    modifier onlyManagingHospitalAdmin(address targetUser) {
        address sender = _msgSender();
        bool isDefaultAdmin = hasRole(DEFAULT_ADMIN_ROLE, sender);
        bool isHospitalAdmin = hasRole(HOSPITAL_ADMIN_ROLE, sender);
        
        if (!(isDefaultAdmin || (isHospitalAdmin && doctorToHospital[targetUser] == sender))) {
            revert NotAuthorized(sender, isHospitalAdmin ? HOSPITAL_ADMIN_ROLE : DEFAULT_ADMIN_ROLE);
        }
        _;
    }

    // --- Internal Functions ---

    /**
     * @dev Links a doctor to a hospital. Only callable internally.
     */
    function _linkDoctorToHospital(
        address doctor,
        address hospitalAdmin
    ) internal {
        doctorToHospital[doctor] = hospitalAdmin;
        emit DoctorLinkedToHospital(doctor, hospitalAdmin, block.timestamp);
    }

    /**
     * @dev Sets user active status.
     */
    function _setUserActiveStatus(address user, bool active) internal {
        isUserActive[user] = active;
        emit UserStatusChanged(user, active, _msgSender(), block.timestamp);
    }

    /**
     * @dev Converts DataTypes.UserRole to bytes32 role identifier.
     */
    function _getRoleFromUserRole(
        DataTypes.UserRole role
    ) internal pure returns (bytes32) {
        if (role == DataTypes.UserRole.SUPER_ADMIN) return DEFAULT_ADMIN_ROLE;
        if (role == DataTypes.UserRole.HOSPITAL_ADMIN)
            return HOSPITAL_ADMIN_ROLE;
        if (role == DataTypes.UserRole.DOCTOR) return DOCTOR_ROLE;
        if (role == DataTypes.UserRole.PATIENT) return PATIENT_ROLE;
        if (role == DataTypes.UserRole.ASSISTANT) return ASSISTANT_ROLE;
        if (role == DataTypes.UserRole.IOT_DEVICE) return IOT_DEVICE_ROLE;
        return bytes32(0); // NONE
    }

    /**
     * @dev Required override for AccessControl.
     */
    function supportsInterface(
        bytes4 interfaceId
    ) public view virtual override returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
