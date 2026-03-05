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
        string ipfsHash; // IPFS hash for detailed notes and appointment data
        uint256 createdAt;
        address hospitalAdmin; // Track which hospital this appointment belongs to
    }

    uint256 public appointmentCounter;
    mapping(uint256 => Appointment) public appointments;
    mapping(address => uint256[]) public doctorAppointments;
    mapping(address => uint256[]) public patientAppointments;
    mapping(bytes32 => uint256[]) public idAppointments; // patientIdHash => appointmentIds

    // doctor => dayOfWeek => DoctorSchedule
    mapping(address => mapping(uint8 => DataTypes.DoctorSchedule))
        public doctorSchedules;

    // Appointment scheduling tracking
    // doctor => dateTime => appointmentId (0 if no appointment)
    mapping(address => mapping(uint256 => uint256)) public doctorSchedule;

    event AppointmentCreated(
        uint256 indexed id,
        address indexed patient,
        bytes32 indexed patientIdHash,
        address doctor,
        uint256 dateTime,
        address createdBy
    );

    event DoctorScheduleUpdated(
        address indexed doctor,
        uint8 dayOfWeek,
        uint16 startMinute,
        uint16 endMinute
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
        string memory ipfsHash
    ) external {
        require(dateTime > block.timestamp, "Invalid date time");
        require(bytes(ipfsHash).length > 0, "IPFS hash cannot be empty");

        // Verify roles
        DataTypes.User memory patientUser = userRegistry.getUser(patient);
        DataTypes.User memory doctorUser = userRegistry.getUser(doctor);

        require(
            patientUser.role == DataTypes.UserRole.PATIENT,
            "Invalid patient"
        );
        require(doctorUser.role == DataTypes.UserRole.DOCTOR, "Invalid doctor");

        // Verify both are active
        require(userRegistry.isUserActive(patient), "Patient is not active");
        require(userRegistry.isUserActive(doctor), "Doctor is not active");

        // Verify they are from the same hospital
        address patientHospital = userRegistry.userHospital(patient);
        address doctorHospital = userRegistry.userHospital(doctor);
        require(
            patientHospital == doctorHospital,
            "Patient and doctor must be from the same hospital"
        );
        require(patientHospital != address(0), "Invalid hospital");

        // Authorization check
        // 1. Patient can book for themselves
        // 2. Assistant can book for patients in their hospital
        // 3. Hospital Admin can book for their hospital's patients
        bool isPatientBooking = msg.sender == patient;
        bool canManagePatient = userRegistry.canManageUser(msg.sender, patient);

        require(
            isPatientBooking || canManagePatient,
            "Not authorized to book for this patient"
        );

        // Check for scheduling conflicts
        require(
            checkDoctorAvailability(doctor, dateTime),
            "Doctor already has an appointment at this time"
        );

        appointmentCounter++;

        appointments[appointmentCounter] = Appointment({
            id: appointmentCounter,
            patient: patient,
            doctor: doctor,
            dateTime: dateTime,
            status: AppointmentStatus.PENDING,
            ipfsHash: ipfsHash,
            createdAt: block.timestamp,
            hospitalAdmin: patientHospital
        });

        doctorAppointments[doctor].push(appointmentCounter);
        patientAppointments[patient].push(appointmentCounter);

        // Mark doctor as busy at this time
        doctorSchedule[doctor][dateTime] = appointmentCounter;

        emit AppointmentCreated(
            appointmentCounter,
            patient,
            bytes32(0),
            doctor,
            dateTime,
            msg.sender
        );
    }

    function bookAppointmentByID(
        bytes32 patientIdHash,
        address doctor,
        uint256 dateTime,
        string memory ipfsHash
    ) external {
        require(dateTime > block.timestamp, "Invalid date time");
        require(patientIdHash != bytes32(0), "Invalid ID hash");

        address patient = userRegistry.idToWallet(patientIdHash);
        address doctorHospital = userRegistry.userHospital(doctor);
        require(doctorHospital != address(0), "Invalid doctor hospital");

        // Authorization
        bool canManage = userRegistry.canManageUser(msg.sender, doctor);
        require(
            canManage || (patient != address(0) && msg.sender == patient),
            "Not authorized"
        );

        // Check availability
        require(checkDoctorAvailability(doctor, dateTime), "Doctor busy");

        appointmentCounter++;
        appointments[appointmentCounter] = Appointment({
            id: appointmentCounter,
            patient: patient,
            doctor: doctor,
            dateTime: dateTime,
            status: AppointmentStatus.PENDING,
            ipfsHash: ipfsHash,
            createdAt: block.timestamp,
            hospitalAdmin: doctorHospital
        });

        doctorAppointments[doctor].push(appointmentCounter);
        idAppointments[patientIdHash].push(appointmentCounter);
        if (patient != address(0)) {
            patientAppointments[patient].push(appointmentCounter);
        }

        doctorSchedule[doctor][dateTime] = appointmentCounter;

        emit AppointmentCreated(
            appointmentCounter,
            patient,
            patientIdHash,
            doctor,
            dateTime,
            msg.sender
        );
    }

    function setDoctorSchedule(
        uint8 dayOfWeek,
        uint16 startMinute,
        uint16 endMinute,
        uint16 slotDuration
    ) external {
        require(dayOfWeek <= 6, "Invalid day");
        require(startMinute < endMinute, "Invalid time range");
        require(slotDuration > 0, "Invalid duration");
        require(
            userRegistry.userRoles(msg.sender) == DataTypes.UserRole.DOCTOR,
            "Only doctors"
        );

        doctorSchedules[msg.sender][dayOfWeek] = DataTypes.DoctorSchedule({
            doctor: msg.sender,
            dayOfWeek: dayOfWeek,
            startMinute: startMinute,
            endMinute: endMinute,
            slotDuration: slotDuration
        });

        emit DoctorScheduleUpdated(
            msg.sender,
            dayOfWeek,
            startMinute,
            endMinute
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

        // If cancelled or completed, free up the doctor's schedule
        if (
            newStatus == AppointmentStatus.CANCELLED ||
            newStatus == AppointmentStatus.COMPLETED
        ) {
            doctorSchedule[apt.doctor][apt.dateTime] = 0;
        }
    }

    // Separate cancel function for clarity
    function cancelAppointment(uint256 appointmentId) external {
        Appointment storage apt = appointments[appointmentId];
        require(apt.id != 0, "Appointment not found");
        require(
            apt.status != AppointmentStatus.CANCELLED,
            "Appointment already cancelled"
        );
        require(
            apt.status != AppointmentStatus.COMPLETED,
            "Cannot cancel completed appointment"
        );

        // Only patient or hospital admin can cancel
        bool isPatient = msg.sender == apt.patient;
        bool canManage = userRegistry.canManageUser(msg.sender, apt.patient);

        require(isPatient || canManage, "Not authorized to cancel");

        AppointmentStatus oldStatus = apt.status;
        apt.status = AppointmentStatus.CANCELLED;

        // Free up the doctor's schedule
        doctorSchedule[apt.doctor][apt.dateTime] = 0;

        emit AppointmentStatusUpdated(
            appointmentId,
            oldStatus,
            AppointmentStatus.CANCELLED,
            msg.sender
        );
    }

    // Check if doctor is available at specific time
    function checkDoctorAvailability(
        address doctor,
        uint256 dateTime
    ) public view returns (bool) {
        uint256 appointmentId = doctorSchedule[doctor][dateTime];

        if (appointmentId == 0) {
            return true; // No appointment, doctor is available
        }

        Appointment memory apt = appointments[appointmentId];

        // Doctor is available if the appointment was cancelled or completed
        return
            apt.status == AppointmentStatus.CANCELLED ||
            apt.status == AppointmentStatus.COMPLETED;
    }

    function getIdAppointments(
        bytes32 patientIdHash
    ) external view returns (uint256[] memory) {
        return idAppointments[patientIdHash];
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

    // Get hospital statistics
    function getHospitalAppointmentCount(
        address hospitalAdmin
    ) external view returns (uint256) {
        require(
            userRegistry.userRoles(hospitalAdmin) ==
                DataTypes.UserRole.HOSPITAL_ADMIN,
            "Not a hospital admin"
        );

        uint256 count = 0;

        for (uint256 i = 1; i <= appointmentCounter; i++) {
            if (appointments[i].hospitalAdmin == hospitalAdmin) {
                count++;
            }
        }

        return count;
    }
}
