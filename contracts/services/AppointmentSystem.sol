// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "../core/AccessControl.sol";
import "../utils/DataTypes.sol";
import "../core/UserRegistry.sol";

contract AppointmentSystem is AccessControl {
    UserRegistry public userRegistry;

    enum AppointmentStatus {
        PENDING,
        CONFIRMED,
        COMPLETED,
        CANCELLED
    }

    struct Appointment {
        uint256 id;
        address patient;
        address doctor;
        uint256 dateTime;
        AppointmentStatus status;
        string notes; // IPFS hash for detailed notes
        uint256 createdAt;
    }

    uint256 public appointmentCounter;
    mapping(uint256 => Appointment) public appointments;
    mapping(address => uint256[]) public doctorAppointments;
    mapping(address => uint256[]) public patientAppointments;

    event AppointmentCreated(
        uint256 indexed id,
        address indexed patient,
        address indexed doctor,
        uint256 dateTime,
        address createdBy
    );

    event AppointmentStatusUpdated(
        uint256 indexed id,
        AppointmentStatus oldStatus,
        AppointmentStatus newStatus,
        address updatedBy
    );

    constructor(address _userRegistry) {
        userRegistry = UserRegistry(_userRegistry);
    }

    function bookAppointment(
        address patient,
        address doctor,
        uint256 dateTime,
        string memory notes
    ) external {
        require(dateTime > block.timestamp, "Invalid date time");

        // Verify roles
        DataTypes.User memory patientUser = userRegistry.getUser(patient);
        DataTypes.User memory doctorUser = userRegistry.getUser(doctor);

        require(
            patientUser.role == DataTypes.UserRole.PATIENT,
            "Invalid patient"
        );
        require(doctorUser.role == DataTypes.UserRole.DOCTOR, "Invalid doctor");

        // Authorization check
        // 1. Patient can book for themselves
        // 2. Assistant can book for patients in their hospital
        // 3. Hospital Admin can book
        if (msg.sender != patient) {
            require(
                userRegistry.canManageUser(msg.sender, doctor),
                "Not authorized to book for this doctor"
            );
        }

        appointmentCounter++;

        appointments[appointmentCounter] = Appointment({
            id: appointmentCounter,
            patient: patient,
            doctor: doctor,
            dateTime: dateTime,
            status: AppointmentStatus.PENDING,
            notes: notes,
            createdAt: block.timestamp
        });

        doctorAppointments[doctor].push(appointmentCounter);
        patientAppointments[patient].push(appointmentCounter);

        emit AppointmentCreated(
            appointmentCounter,
            patient,
            doctor,
            dateTime,
            msg.sender
        );
    }

    function updateAppointmentStatus(
        uint256 appointmentId,
        AppointmentStatus newStatus
    ) external {
        Appointment storage apt = appointments[appointmentId];
        require(apt.id != 0, "Appointment not found");

        // Authorization
        // Doctor, Assistant, or Hospital Admin can update
        bool isDoctor = msg.sender == apt.doctor;
        bool isPatient = msg.sender == apt.patient;
        bool canManage = userRegistry.canManageUser(msg.sender, apt.doctor);

        require(isDoctor || isPatient || canManage, "Not authorized");

        // Specific logic
        if (isPatient) {
            require(
                newStatus == AppointmentStatus.CANCELLED,
                "Patient can only cancel"
            );
        }

        AppointmentStatus oldStatus = apt.status;
        apt.status = newStatus;

        emit AppointmentStatusUpdated(
            appointmentId,
            oldStatus,
            newStatus,
            msg.sender
        );
    }

    function getDoctorAppointments(
        address doctor
    ) external view returns (uint256[] memory) {
        return doctorAppointments[doctor];
    }

    function getPatientAppointments(
        address patient
    ) external view returns (uint256[] memory) {
        return patientAppointments[patient];
    }
}
