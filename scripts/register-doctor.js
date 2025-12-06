const { ethers } = require("hardhat");

async function main() {
    console.log("👨‍⚕️ Registering Doctor...\n");

    // Doctor wallet address
    const doctorAddress = "0x82faD853Efce33B06f65749dBD39E9E8ad020048";

    // Doctor information (hash of personal info)
    const doctorInfo = {
        name: "Dr. Ahmed Hassan",
        age: 35,
        specialty: "General Medicine",
        licenseNumber: "DOC-2024-12345"
    };

    // Create hash of doctor info
    const personalInfoHash = ethers.keccak256(
        ethers.toUtf8Bytes(JSON.stringify(doctorInfo))
    );

    console.log("📋 Doctor Details:");
    console.log(`   - Name: ${doctorInfo.name}`);
    console.log(`   - Age: ${doctorInfo.age}`);
    console.log(`   - Specialty: ${doctorInfo.specialty}`);
    console.log(`   - License: ${doctorInfo.licenseNumber}`);
    console.log(`   - Wallet: ${doctorAddress}`);
    console.log(`   - Info Hash: ${personalInfoHash}\n`);

    // Get deployed contract addresses
    const fs = require("fs");
    const addresses = JSON.parse(fs.readFileSync("deployed-addresses.json", "utf8"));

    // Get signer - using Account #1 which we'll import as Hospital Admin
    // For this to work, you need to use your Hospital Admin wallet
    const [deployer] = await ethers.getSigners();

    // Since you're the Hospital Admin (0xe6747b4a26f600739a65a5c3d848c5c79c974b3b),
    // we'll use the deployer to act as super admin and grant permission
    console.log(`🔐 Registering as: ${deployer.address}\n`);

    // Get contract
    const UserRegistry = await ethers.getContractFactory("UserRegistry");
    const userRegistry = UserRegistry.attach(addresses.userRegistry);

    // Check if already registered
    const isRegistered = await userRegistry.isUserRegistered(doctorAddress);

    if (isRegistered) {
        console.log(`⚠️  Doctor wallet is already registered!`);

        const user = await userRegistry.users(doctorAddress);
        const role = await userRegistry.userRoles(doctorAddress);

        console.log(`\n📊 Current Details:`);
        console.log(`   - Role: ${getRoleName(Number(role))}`);
        console.log(`   - Is Active: ${user.isActive}`);
        return;
    }

    // Register as Doctor (Role = 3)
    console.log(`📝 Registering doctor on blockchain...`);

    const tx = await userRegistry.registerUser(
        doctorAddress,
        3, // DOCTOR role
        personalInfoHash
    );

    console.log(`⏳ Transaction submitted: ${tx.hash}`);
    console.log(`⏳ Waiting for confirmation...`);

    const receipt = await tx.wait();

    console.log(`✅ Transaction confirmed!`);
    console.log(`📦 Gas used: ${receipt.gasUsed.toString()}\n`);

    // Verify registration
    const user = await userRegistry.users(doctorAddress);
    const role = await userRegistry.userRoles(doctorAddress);

    console.log(`🎉 Doctor Registration Successful!\n`);
    console.log(`📊 Blockchain Details:`);
    console.log(`   - Wallet: ${user.wallet}`);
    console.log(`   - Role: ${getRoleName(Number(role))}`);
    console.log(`   - Is Active: ${user.isActive}`);
    console.log(`   - Personal Info Hash: ${user.personalInfoHash}`);
    console.log(`   - Registered At: ${new Date(Number(user.registeredAt) * 1000).toLocaleString()}`);

    console.log(`\n✅ Doctor can now login and create medical records!`);
}

function getRoleName(roleId) {
    const roles = {
        0: "NONE",
        1: "SUPER_ADMIN",
        2: "HOSPITAL_ADMIN",
        3: "DOCTOR",
        4: "PATIENT",
        5: "IOT_DEVICE"
    };
    return roles[roleId] || "UNKNOWN";
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("❌ Error:", error);
        process.exit(1);
    });
