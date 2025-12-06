const { ethers } = require("hardhat");

async function main() {
    console.log("🔍 Checking wallet address registration...\n");

    // Your wallet address
    const walletToCheck = "0xe6747b4a26f600739a65a5c3d848c5c79c974b3b";

    // Get deployed contract addresses
    const fs = require("fs");
    const addresses = JSON.parse(fs.readFileSync("deployed-addresses.json", "utf8"));

    // Get contract
    const UserRegistry = await ethers.getContractFactory("UserRegistry");
    const userRegistry = UserRegistry.attach(addresses.userRegistry);

    // Check if registered
    const isRegistered = await userRegistry.isUserRegistered(walletToCheck);

    console.log(`📋 Wallet: ${walletToCheck}`);
    console.log(`📊 Is Registered: ${isRegistered}`);

    if (isRegistered) {
        const user = await userRegistry.users(walletToCheck);
        const role = await userRegistry.userRoles(walletToCheck);

        console.log(`\n✅ User Details:`);
        console.log(`   - Role ID: ${role}`);
        console.log(`   - Role Name: ${getRoleName(Number(role))}`);
        console.log(`   - Is Active: ${user.isActive}`);
        console.log(`   - Registered At: ${new Date(Number(user.registeredAt) * 1000).toLocaleString()}`);
    } else {
        console.log(`\n❌ This wallet is NOT registered in the blockchain.`);
    }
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
        console.error(error);
        process.exit(1);
    });
