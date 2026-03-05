// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/metatx/ERC2771Context.sol";
import "@openzeppelin/contracts/utils/Context.sol";
import "./AccessControl.sol";
import "../utils/DataTypes.sol";

/**
 * @title UserRegistry
 * @dev Manages user registration, hospitals, and role assignments using OpenZeppelin AccessControl.
 * Supports Meta-Transactions (EIP-2771) for gasless operations.
 */
contract UserRegistry is MediChainAccessControl, ERC2771Context {
    // --- State Variables ---
    mapping(address => DataTypes.User) public users;
    mapping(address => DataTypes.Hospital) public hospitals;
    mapping(address => address[]) public hospitalUsers;
    mapping(address => address) public userHospital; // user => hospital admin
    mapping(bytes32 => address) public idToWallet; // patientIdHash => wallet
    mapping(bytes32 => bytes32) private activationCodeHashes; // patientIdHash => hashedCode

    // Array to track all registered user addresses for enumeration
    address[] private allUsers;
    mapping(address => uint256) private userIndex; // user => index in allUsers array

    address public superAdmin;
    uint256 public totalUsers;
    uint256 public totalHospitals;

    // Custom Errors for Gas Optimization
    error UserAlreadyExists();
    error UserNotFound();
    error HospitalAlreadyExists();
    error HospitalNotFound();
    error InvalidHospitalName();
    error InvalidHospitalLocation();
    error UnauthorizedAdminAccess();
    error InvalidUserAddress();
    error HospitalNotActive();
    error UnauthorizedRoleAssignment();
    error InvalidIDHash();
    error IDAlreadyRegistered();
    error CollisionDetected();
    error AccountAlreadyClaimed();
    error WalletAlreadyRegistered();
    error InvalidActivationCode();
    error ArrayLengthMismatch();
    error NotAuthorizedToUpdate();
    error NotAHospitalAdmin();

    // --- Events ---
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

    event PendingUserRegistered(
        bytes32 indexed idHash,
        address indexed hospitalAdmin,
        uint256 timestamp
    );

    event AccountClaimed(
        address indexed wallet,
        bytes32 indexed idHash,
        uint256 timestamp
    );

    // --- Constructor ---
    constructor(address trustedForwarder) ERC2771Context(trustedForwarder) {
        address sender = _msgSender();
        superAdmin = sender;

        // Grant DEFAULT_ADMIN_ROLE to deployer
        _grantRole(DEFAULT_ADMIN_ROLE, sender);
        _setUserActiveStatus(sender, true);

        // Initialize super admin user
        users[sender] = DataTypes.User({
            wallet: sender,
            role: DataTypes.UserRole.SUPER_ADMIN,
            profileIpfsHash: "",
            registeredAt: block.timestamp,
            isActive: true,
            patientIdHash: bytes32(0),
            isClaimed: true
        });

        totalUsers = 1;
    }

    // --- Hospital Registration (Super Admin Only) ---
    function registerHospital(
        address adminWallet,
        string calldata name,
        string calldata location
    ) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (users[adminWallet].wallet != address(0)) revert UserAlreadyExists();
        if (bytes(name).length == 0) revert InvalidHospitalName();
        if (bytes(location).length == 0) revert InvalidHospitalLocation();

        users[adminWallet] = DataTypes.User({
            wallet: adminWallet,
            role: DataTypes.UserRole.HOSPITAL_ADMIN,
            profileIpfsHash: "",
            registeredAt: block.timestamp,
            isActive: true,
            patientIdHash: bytes32(0),
            isClaimed: true
        });

        hospitals[adminWallet] = DataTypes.Hospital({
            adminWallet: adminWallet,
            name: name,
            location: location,
            createdAt: block.timestamp,
            isActive: true
        });

        _grantRole(HOSPITAL_ADMIN_ROLE, adminWallet);
        _setUserActiveStatus(adminWallet, true);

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

    // --- User Registration (Admin Only) ---
    function registerUser(
        address userWallet,
        DataTypes.UserRole role,
        string calldata profileIpfsHash
    ) external {
        address sender = _msgSender();
        if (
            !(hasRole(DEFAULT_ADMIN_ROLE, sender) ||
                hasRole(HOSPITAL_ADMIN_ROLE, sender))
        ) revert UnauthorizedAdminAccess();
        if (users[userWallet].wallet != address(0)) revert UserAlreadyExists();
        if (role == DataTypes.UserRole.SUPER_ADMIN && sender != superAdmin)
            revert UnauthorizedRoleAssignment();
        if (userWallet == address(0)) revert InvalidUserAddress();

        // Hospital admin validation
        if (hasRole(HOSPITAL_ADMIN_ROLE, sender)) {
            if (!hospitals[sender].isActive) revert HospitalNotActive();
            if (
                !(role == DataTypes.UserRole.DOCTOR ||
                    role == DataTypes.UserRole.PATIENT ||
                    role == DataTypes.UserRole.ASSISTANT ||
                    role == DataTypes.UserRole.IOT_DEVICE)
            ) revert UnauthorizedRoleAssignment();
        }

        users[userWallet] = DataTypes.User({
            wallet: userWallet,
            role: role,
            profileIpfsHash: profileIpfsHash,
            registeredAt: block.timestamp,
            isActive: true,
            patientIdHash: bytes32(0),
            isClaimed: true
        });

        // Grant appropriate role
        bytes32 ozRole = _getRoleFromUserRole(role);
        if (ozRole != bytes32(0)) {
            _grantRole(ozRole, userWallet);
        }
        _setUserActiveStatus(userWallet, true);

        // Link to hospital
        userHospital[userWallet] = sender;

        // Link doctors specifically to hospital for management
        if (role == DataTypes.UserRole.DOCTOR) {
            _linkDoctorToHospital(userWallet, sender);
        }

        if (hasRole(HOSPITAL_ADMIN_ROLE, sender)) {
            hospitalUsers[sender].push(userWallet);
        }

        // Add to global users array for enumeration
        userIndex[userWallet] = allUsers.length;
        allUsers.push(userWallet);

        totalUsers++;

        emit UserRegistered(
            userWallet,
            role,
            sender,
            profileIpfsHash,
            block.timestamp
        );
    }

    // --- Pending Patient Registration (ID-based) ---
    function registerPendingPatient(
        bytes32 idHash,
        bytes32 hashedCode,
        string calldata profileIpfsHash
    ) external {
        address sender = _msgSender();
        if (
            !(hasRole(DEFAULT_ADMIN_ROLE, sender) ||
                hasRole(HOSPITAL_ADMIN_ROLE, sender))
        ) revert UnauthorizedAdminAccess();
        if (idToWallet[idHash] != address(0)) revert IDAlreadyRegistered();

        // Create a unique placeholder address for this ID
        address placeholder = address(uint160(uint256(idHash)));
        if (users[placeholder].wallet != address(0)) revert CollisionDetected();

        users[placeholder] = DataTypes.User({
            wallet: placeholder,
            role: DataTypes.UserRole.PATIENT,
            profileIpfsHash: profileIpfsHash,
            registeredAt: block.timestamp,
            isActive: true,
            patientIdHash: idHash,
            isClaimed: false
        });

        idToWallet[idHash] = placeholder;
        activationCodeHashes[idHash] = hashedCode;
        userHospital[placeholder] = sender;

        if (hasRole(HOSPITAL_ADMIN_ROLE, sender)) {
            hospitalUsers[sender].push(placeholder);
        }

        allUsers.push(placeholder);
        totalUsers++;

        emit PendingUserRegistered(idHash, sender, block.timestamp);
    }

    // --- Account Claiming ---
    function claimAccount(bytes32 idHash, string calldata code) external {
        if (idToWallet[idHash] == address(0)) revert UserNotFound();
        address placeholder = idToWallet[idHash];
        if (users[placeholder].isClaimed) revert AccountAlreadyClaimed();

        address sender = _msgSender();
        if (users[sender].wallet != address(0))
            revert WalletAlreadyRegistered();
        if (keccak256(abi.encodePacked(code)) != activationCodeHashes[idHash])
            revert InvalidActivationCode();

        // Transfer data from placeholder to real wallet
        DataTypes.User storage user = users[placeholder];
        user.wallet = sender;
        user.isClaimed = true;

        users[sender] = users[placeholder];
        delete users[placeholder];

        idToWallet[idHash] = sender;
        _grantRole(PATIENT_ROLE, sender);
        _setUserActiveStatus(sender, true);

        // Update hospital users list if applicable
        address admin = userHospital[sender];
        if (admin != address(0)) {
            address[] storage hUsers = hospitalUsers[admin];
            for (uint i = 0; i < hUsers.length; i++) {
                if (hUsers[i] == placeholder) {
                    hUsers[i] = sender;
                    break;
                }
            }
        }

        // Update allUsers array
        for (uint i = 0; i < allUsers.length; i++) {
            if (allUsers[i] == placeholder) {
                allUsers[i] = sender;
                break;
            }
        }

        emit AccountClaimed(sender, idHash, block.timestamp);
    }

    // --- Batch Registration ---
    function batchRegisterUsers(
        address[] calldata wallets,
        DataTypes.UserRole[] calldata roles,
        string[] calldata ipfsHashes
    ) external {
        address sender = _msgSender();
        if (
            !(hasRole(DEFAULT_ADMIN_ROLE, sender) ||
                hasRole(HOSPITAL_ADMIN_ROLE, sender))
        ) revert UnauthorizedAdminAccess();
        if (wallets.length != roles.length || roles.length != ipfsHashes.length)
            revert ArrayLengthMismatch();

        for (uint i = 0; i < wallets.length; i++) {
            this.registerUser(wallets[i], roles[i], ipfsHashes[i]);
        }
    }

    // --- Role Update ---
    function updateUserRole(
        address userWallet,
        DataTypes.UserRole newRole
    ) external onlyManagingHospitalAdmin(userWallet) {
        if (users[userWallet].wallet == address(0)) revert UserNotFound();
        if (newRole == DataTypes.UserRole.SUPER_ADMIN)
            revert UnauthorizedRoleAssignment();
        if (!users[userWallet].isActive) revert UserNotFound();

        DataTypes.UserRole oldRole = users[userWallet].role;

        // Revoke old role
        bytes32 oldOzRole = _getRoleFromUserRole(oldRole);
        if (oldOzRole != bytes32(0)) {
            _revokeRole(oldOzRole, userWallet);
        }

        // Grant new role
        bytes32 newOzRole = _getRoleFromUserRole(newRole);
        if (newOzRole != bytes32(0)) {
            _grantRole(newOzRole, userWallet);
        }

        users[userWallet].role = newRole;

        emit UserRoleUpdated(
            userWallet,
            oldRole,
            newRole,
            _msgSender(),
            block.timestamp
        );
    }

    // --- Link Existing User to Hospital ---
    function linkUserToHospital(
        address userWallet,
        address hospitalAdmin
    ) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (users[userWallet].wallet == address(0)) revert UserNotFound();
        if (hospitals[hospitalAdmin].adminWallet == address(0))
            revert HospitalNotFound();

        userHospital[userWallet] = hospitalAdmin;

        // Specifically link doctors for management
        if (users[userWallet].role == DataTypes.UserRole.DOCTOR) {
            _linkDoctorToHospital(userWallet, hospitalAdmin);
        }
    }

    // --- User Status Update ---
    function updateUserStatus(
        address userWallet,
        bool active
    ) external onlyManagingHospitalAdmin(userWallet) {
        if (users[userWallet].wallet == address(0)) revert UserNotFound();

        users[userWallet].isActive = active;
        _setUserActiveStatus(userWallet, active);
    }

    // --- Hospital Status Update (Super Admin Only) ---
    function updateHospitalStatus(
        address hospitalAdmin,
        bool active
    ) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (hospitals[hospitalAdmin].adminWallet == address(0))
            revert HospitalNotFound();

        bool oldStatus = hospitals[hospitalAdmin].isActive;
        hospitals[hospitalAdmin].isActive = active;
        users[hospitalAdmin].isActive = active;
        _setUserActiveStatus(hospitalAdmin, active);

        emit HospitalStatusChanged(
            hospitalAdmin,
            oldStatus,
            active,
            _msgSender(),
            block.timestamp
        );
    }

    // --- User Info Update ---
    function updateUserInfo(
        address userWallet,
        string calldata profileIpfsHash
    ) external {
        if (users[userWallet].wallet == address(0)) revert UserNotFound();
        address sender = _msgSender();
        if (
            !(sender == userWallet ||
                hasRole(HOSPITAL_ADMIN_ROLE, sender) ||
                hasRole(DEFAULT_ADMIN_ROLE, sender))
        ) revert NotAuthorizedToUpdate();

        string memory oldInfoHash = users[userWallet].profileIpfsHash;
        users[userWallet].profileIpfsHash = profileIpfsHash;

        emit UserInfoUpdated(
            userWallet,
            oldInfoHash,
            profileIpfsHash,
            sender,
            block.timestamp
        );
    }

    // --- View Functions ---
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
        if (!hasRole(HOSPITAL_ADMIN_ROLE, hospitalAdmin))
            revert NotAHospitalAdmin();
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

    function isDoctorActive(address doctor) external view returns (bool) {
        return hasRole(DOCTOR_ROLE, doctor) && isUserActive[doctor];
    }

    function userRoles(
        address user
    ) external view returns (DataTypes.UserRole) {
        return users[user].role;
    }

    function isUserActiveStatus(address user) external view returns (bool) {
        return users[user].wallet != address(0) && users[user].isActive;
    }

    function isUserActiveView(address user) external view returns (bool) {
        return users[user].wallet != address(0) && users[user].isActive;
    }

    function getUsersByRole(
        DataTypes.UserRole role
    ) external view returns (address[] memory) {
        uint256 count = 0;
        for (uint256 i = 0; i < allUsers.length; i++) {
            if (users[allUsers[i]].role == role) {
                count++;
            }
        }

        address[] memory result = new address[](count);
        uint256 index = 0;
        for (uint256 i = 0; i < allUsers.length; i++) {
            if (users[allUsers[i]].role == role) {
                result[index] = allUsers[i];
                index++;
            }
        }
        return result;
    }

    // --- Helper Functions ---
    function canManageUser(
        address manager,
        address user
    ) external view returns (bool) {
        if (hasRole(DEFAULT_ADMIN_ROLE, manager)) {
            return true;
        }
        if (hasRole(HOSPITAL_ADMIN_ROLE, manager)) {
            return userHospital[user] == manager;
        }
        return false;
    }

    function getAllUsers() external view returns (address[] memory) {
        return allUsers;
    }

    function getActiveHospitals() external view returns (address[] memory) {
        uint256 count = 0;
        address[] memory tempHospitals = new address[](totalHospitals);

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
        if (!hasRole(HOSPITAL_ADMIN_ROLE, hospitalAdmin))
            revert NotAHospitalAdmin();

        address[] memory hospitalUsersList = hospitalUsers[hospitalAdmin];
        for (uint256 i = 0; i < hospitalUsersList.length; i++) {
            DataTypes.UserRole role = users[hospitalUsersList[i]].role;

            if (role == DataTypes.UserRole.DOCTOR) doctorCount++;
            else if (role == DataTypes.UserRole.PATIENT) patientCount++;
            else if (role == DataTypes.UserRole.ASSISTANT) assistantCount++;
            else if (role == DataTypes.UserRole.IOT_DEVICE) iotDeviceCount++;
        }
    }

    // --- Overrides for ERC2771Context and AccessControl ---
    function _msgSender()
        internal
        view
        override(Context, ERC2771Context)
        returns (address)
    {
        return ERC2771Context._msgSender();
    }

    function _msgData()
        internal
        view
        override(Context, ERC2771Context)
        returns (bytes calldata)
    {
        return ERC2771Context._msgData();
    }

    function _contextSuffixLength()
        internal
        view
        override(Context, ERC2771Context)
        returns (uint256)
    {
        return ERC2771Context._contextSuffixLength();
    }
}
