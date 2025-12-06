const { expect } = require("chai");
const { ethers } = require("hardhat");
const { anyValue } = require("@nomicfoundation/hardhat-chai-matchers/withArgs");

const ROLES = {
    NONE: 0,
    SUPER_ADMIN: 1,
    HOSPITAL_ADMIN: 2,
    DOCTOR: 3,
    PATIENT: 4,
    IOT_DEVICE: 5
};

describe("UserRegistry Contract", function () {
    let userRegistry;
    let owner, hospitalAdmin, doctor, patient, iotDevice;

    beforeEach(async function () {
        [owner, hospitalAdmin, doctor, patient, iotDevice] = await ethers.getSigners();

        const UserRegistry = await ethers.getContractFactory("UserRegistry");
        userRegistry = await UserRegistry.deploy();
        // تم إزالة .deployed() - لم تعد ضرورية
    });

    describe("Deployment", function () {
        it("Should set the correct super admin", async function () {
            expect(await userRegistry.superAdmin()).to.equal(owner.address);
        });

        it("Should initialize super admin role correctly", async function () {
            const role = await userRegistry.userRoles(owner.address);
            expect(role).to.equal(ROLES.SUPER_ADMIN);
        });

        it("Should initialize with correct user counts", async function () {
            expect(await userRegistry.totalUsers()).to.equal(1);
            expect(await userRegistry.totalHospitals()).to.equal(0);
        });
    });

    describe("Hospital Registration", function () {
        it("Should register a hospital by super admin", async function () {
            await expect(
                userRegistry.registerHospital(
                    hospitalAdmin.address,
                    "City Hospital",
                    "123 Main St"
                )
            )
                .to.emit(userRegistry, "HospitalRegistered")
                .withArgs(
                    hospitalAdmin.address,
                    hospitalAdmin.address,
                    "City Hospital",
                    "123 Main St",
                    anyValue
                );

            // Verify hospital data
            const hospital = await userRegistry.hospitals(hospitalAdmin.address);
            expect(hospital.name).to.equal("City Hospital");
            expect(hospital.location).to.equal("123 Main St");
            expect(hospital.isActive).to.equal(true);

            // Verify user role
            const role = await userRegistry.userRoles(hospitalAdmin.address);
            expect(role).to.equal(ROLES.HOSPITAL_ADMIN);

            // Verify counts
            expect(await userRegistry.totalUsers()).to.equal(2);
            expect(await userRegistry.totalHospitals()).to.equal(1);
        });

        it("Should not allow non-super admin to register hospitals", async function () {
            await expect(
                userRegistry.connect(hospitalAdmin).registerHospital(
                    hospitalAdmin.address,
                    "City Hospital",
                    "123 Main St"
                )
            ).to.be.revertedWith("Unauthorized: Invalid role");
        });

        it("Should not register hospital with empty name", async function () {
            await expect(
                userRegistry.registerHospital(
                    hospitalAdmin.address,
                    "",
                    "123 Main St"
                )
            ).to.be.revertedWith("Hospital name required");
        });

        it("Should not register duplicate hospital admin", async function () {
            await userRegistry.registerHospital(
                hospitalAdmin.address,
                "City Hospital",
                "123 Main St"
            );

            await expect(
                userRegistry.registerHospital(
                    hospitalAdmin.address,
                    "Another Hospital",
                    "456 Other St"
                )
            ).to.be.revertedWith("User already exists");
        });
    });

    describe("User Registration", function () {
        beforeEach(async function () {
            // Register a hospital first
            await userRegistry.registerHospital(
                hospitalAdmin.address,
                "City Hospital",
                "123 Main St"
            );
        });

        it("Should register a doctor by hospital admin", async function () {
            const personalInfoHash = ethers.encodeBytes32String("doctor-info");

            await expect(
                userRegistry.connect(hospitalAdmin).registerUser(
                    doctor.address,
                    ROLES.DOCTOR,
                    personalInfoHash
                )
            )
                .to.emit(userRegistry, "UserRegistered")
                .withArgs(
                    doctor.address,
                    ROLES.DOCTOR,
                    hospitalAdmin.address,
                    personalInfoHash,
                    anyValue
                );

            const user = await userRegistry.users(doctor.address);
            expect(user.role).to.equal(ROLES.DOCTOR);
            expect(user.personalInfoHash).to.equal(personalInfoHash);
            expect(user.isActive).to.equal(true);

            expect(await userRegistry.totalUsers()).to.equal(3);
        });

        it("Should register a patient by hospital admin", async function () {
            const personalInfoHash = ethers.encodeBytes32String("patient-info");

            await userRegistry.connect(hospitalAdmin).registerUser(
                patient.address,
                ROLES.PATIENT,
                personalInfoHash
            );

            const user = await userRegistry.users(patient.address);
            expect(user.role).to.equal(ROLES.PATIENT);
            expect(user.isActive).to.equal(true);
        });

        it("Should not register user with super admin role", async function () {
            await expect(
                userRegistry.connect(hospitalAdmin).registerUser(
                    patient.address,
                    ROLES.SUPER_ADMIN,
                    ethers.encodeBytes32String("info")
                )
            ).to.be.revertedWith("Cannot register super admin");
        });

        it("Should not register user with invalid address", async function () {
            await expect(
                userRegistry.connect(hospitalAdmin).registerUser(
                    ethers.ZeroAddress,
                    ROLES.DOCTOR,
                    ethers.encodeBytes32String("info")
                )
            ).to.be.revertedWith("Invalid user address");
        });

        it("Should get hospital users correctly", async function () {
            // Register multiple users
            await userRegistry.connect(hospitalAdmin).registerUser(
                doctor.address,
                ROLES.DOCTOR,
                ethers.encodeBytes32String("doctor-info")
            );

            await userRegistry.connect(hospitalAdmin).registerUser(
                patient.address,
                ROLES.PATIENT,
                ethers.encodeBytes32String("patient-info")
            );

            const hospitalUsers = await userRegistry.getHospitalUsers(hospitalAdmin.address);
            expect(hospitalUsers).to.have.lengthOf(2);
            expect(hospitalUsers).to.include(doctor.address);
            expect(hospitalUsers).to.include(patient.address);
        });
    });

    describe("User Management", function () {
        beforeEach(async function () {
            await userRegistry.registerHospital(
                hospitalAdmin.address,
                "City Hospital",
                "123 Main St"
            );

            await userRegistry.connect(hospitalAdmin).registerUser(
                doctor.address,
                ROLES.DOCTOR,
                ethers.encodeBytes32String("doctor-info")
            );
        });

        it("Should update user role by admin", async function () {
            await expect(
                userRegistry.connect(hospitalAdmin).updateUserRole(doctor.address, ROLES.PATIENT)
            )
                .to.emit(userRegistry, "UserRoleUpdated")
                .withArgs(
                    doctor.address,
                    ROLES.DOCTOR,
                    ROLES.PATIENT,
                    hospitalAdmin.address,
                    anyValue
                );

            const user = await userRegistry.users(doctor.address);
            expect(user.role).to.equal(ROLES.PATIENT);
        });

        it("Should update user status by admin", async function () {
            await expect(
                userRegistry.connect(hospitalAdmin).updateUserStatus(doctor.address, false)
            )
                .to.emit(userRegistry, "UserStatusChanged")
                .withArgs(
                    doctor.address,
                    true,
                    false,
                    hospitalAdmin.address,
                    anyValue
                );

            const user = await userRegistry.users(doctor.address);
            expect(user.isActive).to.equal(false);
        });

        it("Should update user info", async function () {
            const newInfoHash = ethers.encodeBytes32String("updated-info");

            await expect(
                userRegistry.connect(doctor).updateUserInfo(doctor.address, newInfoHash)
            )
                .to.emit(userRegistry, "UserInfoUpdated")
                .withArgs(
                    doctor.address,
                    ethers.encodeBytes32String("doctor-info"),
                    newInfoHash,
                    doctor.address,
                    anyValue
                );

            const user = await userRegistry.users(doctor.address);
            expect(user.personalInfoHash).to.equal(newInfoHash);
        });

        it("Should check user registration correctly", async function () {
            expect(await userRegistry.isUserRegistered(doctor.address)).to.equal(true);
            expect(await userRegistry.isUserRegistered(ethers.ZeroAddress)).to.equal(false);
        });

        it("Should check user activity correctly", async function () {
            expect(await userRegistry.isUserActive(doctor.address)).to.equal(true);

            await userRegistry.connect(hospitalAdmin).updateUserStatus(doctor.address, false);
            expect(await userRegistry.isUserActive(doctor.address)).to.equal(false);
        });
    });
});