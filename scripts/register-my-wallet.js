const { ethers } = require("hardhat");

async function main() {
    console.log("🏥 Registering wallet as Hospital Admin...\n");

    // Your wallet address to register
    const walletToRegister = "0xe6747b4a26f600739a65a5c3d848c5c79c974b3b";
    const hospitalName = "Main Hospital";
    const hospitalLocation = "City Center";

    // Get deployed contract addresses
    const fs = require("fs");
    const addresses = JSON.parse(fs.readFileSync("deployed-addresses.json", "utf8"));

    // Get signer (deployer = super admin)
    const [superAdmin] = await ethers.getSigners();
    console.log(`👑 Super Admin: ${superAdmin.address}`);
    console.log(`💰 Balance: ${ethers.formatEther(await ethers.provider.getBalance(superAdmin.address))} ETH\n`);

    // Get contract
    const UserRegistry = await ethers.getContractFactory("UserRegistry");
    const userRegistry = UserRegistry.attach(addresses.userRegistry);

    // Check if already registered
    const isRegistered = await userRegistry.isUserRegistered(walletToRegister);

    if (isRegistered) {
        console.log(`⚠️  Wallet is already registered!`);

        const user = await userRegistry.users(walletToRegister);
        const role = await userRegistry.userRoles(walletToRegister);

        console.log(`\n📊 Current Details:`);
        console.log(`   - Role: ${getRoleName(Number(role))}`);
        console.log(`   - Is Active: ${user.isActive}`);
        return;
    }

    // Register as Hospital Admin
    console.log(`📝 Registering wallet: ${walletToRegister}`);
    console.log(`🏥 Hospital: ${hospitalName}`);
    console.log(`📍 Location: ${hospitalLocation}\n`);

    const tx = await userRegistry.registerHospital(
        walletToRegister,
        hospitalName,
        hospitalLocation
    );

    console.log(`⏳ Transaction submitted: ${tx.hash}`);
    console.log(`⏳ Waiting for confirmation...`);

    const receipt = await tx.wait();

    console.log(`✅ Transaction confirmed!`);
    console.log(`📦 Gas used: ${receipt.gasUsed.toString()}\n`);

    // Verify registration
    const user = await userRegistry.users(walletToRegister);
    const role = await userRegistry.userRoles(walletToRegister);
    const hospital = await userRegistry.hospitals(walletToRegister);

    console.log(`🎉 Registration Successful!\n`);
    console.log(`📊 User Details:`);
    console.log(`   - Wallet: ${user.wallet}`);
    console.log(`   - Role: ${getRoleName(Number(role))}`);
    console.log(`   - Is Active: ${user.isActive}`);
    console.log(`   - Registered At: ${new Date(Number(user.registeredAt) * 1000).toLocaleString()}\n`);

    console.log(`🏥 Hospital Details:`);
    console.log(`   - Name: ${hospital.name}`);
    console.log(`   - Location: ${hospital.location}`);
    console.log(`   - Admin Wallet: ${hospital.adminWallet}`);
    console.log(`   - Is Active: ${hospital.isActive}`);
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
