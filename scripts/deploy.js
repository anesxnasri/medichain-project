const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
    console.log("🚀 Starting MediChain deployment...\n");

    // Get signers
    const [deployer, hospitalAdmin, doctor, patient] = await ethers.getSigners();

    console.log("Deploying contracts with account:", deployer.address);
    console.log("Account balance:", (await ethers.provider.getBalance(deployer.address)).toString());
    console.log("");

    // Deploy UserRegistry
    console.log("📝 Deploying UserRegistry...");
    const UserRegistry = await ethers.getContractFactory("UserRegistry");
    const userRegistry = await UserRegistry.deploy();
    await userRegistry.waitForDeployment();
    const userRegistryAddress = await userRegistry.getAddress();
    console.log("✅ UserRegistry deployed to:", userRegistryAddress);

    // Deploy MedicalRecords
    console.log("\n📝 Deploying MedicalRecords...");
    const MedicalRecords = await ethers.getContractFactory("MedicalRecords");
    const medicalRecords = await MedicalRecords.deploy(userRegistryAddress);
    await medicalRecords.waitForDeployment();
    const medicalRecordsAddress = await medicalRecords.getAddress();
    console.log("✅ MedicalRecords deployed to:", medicalRecordsAddress);

    // Deploy AppointmentSystem
    console.log("\n📝 Deploying AppointmentSystem...");
    const AppointmentSystem = await ethers.getContractFactory("AppointmentSystem");
    const appointmentSystem = await AppointmentSystem.deploy(userRegistryAddress);
    await appointmentSystem.waitForDeployment();
    const appointmentSystemAddress = await appointmentSystem.getAddress();
    console.log("✅ AppointmentSystem deployed to:", appointmentSystemAddress);

    // Save deployment addresses
    const deploymentData = {
        userRegistry: userRegistryAddress,
        medicalRecords: medicalRecordsAddress,
        appointmentSystem: appointmentSystemAddress,
        deployer: deployer.address,
        network: hre.network.name,
        timestamp: new Date().toISOString()
    };

    const deploymentPath = path.join(__dirname, "..", "deployed-addresses.json");
    fs.writeFileSync(
        deploymentPath,
        JSON.stringify(deploymentData, null, 2)
    );
    console.log("\n💾 Deployment addresses saved to:", deploymentPath);

    // Update frontend .env file
    const frontendEnvPath = path.join(__dirname, "..", "frontend", ".env");
    const envContent = `VITE_USER_REGISTRY_ADDRESS=${userRegistryAddress}\nVITE_MEDICAL_RECORDS_ADDRESS=${medicalRecordsAddress}\nVITE_APPOINTMENT_SYSTEM_ADDRESS=${appointmentSystemAddress}\n`;
    fs.writeFileSync(frontendEnvPath, envContent);
    console.log("💾 Frontend .env file updated");

    // Setup demo data (optional)
    if (hre.network.name === "localhost" || hre.network.name === "hardhat") {
        console.log("\n🎭 Setting up demo data...");

        // Register a hospital
        const tx1 = await userRegistry.registerHospital(
            hospitalAdmin.address,
            "City General Hospital",
            "123 Main Street, City"
        );
        await tx1.wait();
        console.log("✅ Hospital registered");

        // Register a doctor
        const tx2 = await userRegistry.connect(hospitalAdmin).registerUser(
            doctor.address,
            3, // DOCTOR role
            "QmDoctorProfileHash123" // Dummy IPFS hash
        );
        await tx2.wait();
        console.log("✅ Doctor registered");

        // Register a patient
        const tx3 = await userRegistry.connect(hospitalAdmin).registerUser(
            patient.address,
            4, // PATIENT role
            "QmPatientProfileHash456" // Dummy IPFS hash
        );
        await tx3.wait();
        console.log("✅ Patient registered");

        console.log("\n👥 Demo accounts:");
        console.log("- Super Admin:", deployer.address);
        console.log("- Hospital Admin:", hospitalAdmin.address);
        console.log("- Doctor:", doctor.address);
        console.log("- Patient:", patient.address);
    }

    console.log("\n✨ Deployment completed successfully!");
    console.log("\n📋 Summary:");
    console.log("UserRegistry:", userRegistryAddress);
    console.log("MedicalRecords:", medicalRecordsAddress);
    console.log("\n🌐 Start the frontend with: cd frontend && npm run dev");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
