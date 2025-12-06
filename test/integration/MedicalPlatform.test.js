const { expect } = require("chai");
const { ethers } = require("hardhat");

const ROLES = {
    NONE: 0,
    SUPER_ADMIN: 1,
    HOSPITAL_ADMIN: 2,
    DOCTOR: 3,
    PATIENT: 4,
    IOT_DEVICE: 5
};

describe("Medical Platform Integration", function () {
    let userRegistry, medicalRecords;
    let owner, hospitalAdmin, doctor, patient;

    beforeEach(async function () {
        [owner, hospitalAdmin, doctor, patient] = await ethers.getSigners();

        const UserRegistry = await ethers.getContractFactory("UserRegistry");
        userRegistry = await UserRegistry.deploy();

        const MedicalRecords = await ethers.getContractFactory("MedicalRecords");
        medicalRecords = await MedicalRecords.deploy(userRegistry.target);

        // Complete setup
        await userRegistry.registerHospital(
            hospitalAdmin.address,
            "Integration Hospital",
            "Integration Location"
        );

        await userRegistry.connect(hospitalAdmin).registerUser(
            doctor.address,
            ROLES.DOCTOR,
            ethers.encodeBytes32String("integration-doctor")
        );

        await userRegistry.connect(hospitalAdmin).registerUser(
            patient.address,
            ROLES.PATIENT,
            ethers.encodeBytes32String("integration-patient")
        );
    });

    it("Should complete full medical workflow", async function () {
        // 1. Create medical record
        const recordHash = ethers.encodeBytes32String("integration-record");
        await medicalRecords.connect(doctor).createMedicalRecord(
            recordHash,
            patient.address,
            "Integration test diagnosis",
            "Integration test medications"
        );

        // 2. Grant access
        await medicalRecords.connect(patient).grantAccess(doctor.address);

        // 3. Verify access and retrieval
        const records = await medicalRecords.connect(doctor).getPatientRecords(patient.address);
        expect(records).to.have.lengthOf(1);

        const record = await medicalRecords.connect(doctor).getMedicalRecord(recordHash);
        expect(record.diagnosis).to.equal("Integration test diagnosis");

        // 4. Update record
        await medicalRecords.connect(doctor).updateMedicalRecord(
            recordHash,
            "Updated diagnosis",
            "Updated medications"
        );

        const updatedRecord = await medicalRecords.medicalRecords(recordHash);
        expect(updatedRecord.diagnosis).to.equal("Updated diagnosis");

        // 5. Verify statistics
        expect(await medicalRecords.totalRecords()).to.equal(1);
        expect(await medicalRecords.totalAccessGrants()).to.equal(1);
    });

    it("Should handle user deactivation correctly", async function () {
        // Create record first
        const recordHash = ethers.encodeBytes32String("deactivation-record");
        await medicalRecords.connect(doctor).createMedicalRecord(
            recordHash,
            patient.address,
            "Test diagnosis",
            "Test medications"
        );

        // Deactivate doctor
        await userRegistry.connect(hospitalAdmin).updateUserStatus(doctor.address, false);

        // Try to create another record (should fail)
        await expect(
            medicalRecords.connect(doctor).createMedicalRecord(
                ethers.encodeBytes32String("new-record"),
                patient.address,
                "New diagnosis",
                "New medications"
            )
        ).to.be.revertedWith("Doctor is not active");
    });
});