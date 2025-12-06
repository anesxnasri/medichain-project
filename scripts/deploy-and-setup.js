const { ethers, network } = require("hardhat");

async function main() {
    console.log("🚀 Starting deployment and initial setup...\n");

    const [deployer] = await ethers.getSigners();
    console.log(`📝 Deployer: ${deployer.address}`);
    console.log(`💰 Balance: ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} ETH\n`);

    try {
        // 1. Deploy UserRegistry
        console.log("📋 Deploying UserRegistry...");
        const UserRegistry = await ethers.getContractFactory("UserRegistry");
        const userRegistry = await UserRegistry.deploy();
        const userRegistryReceipt = await userRegistry.deploymentTransaction().wait();
        console.log(`✅ UserRegistry deployed to: ${userRegistry.target}`);
        console.log(`📦 Gas used: ${userRegistryReceipt.gasUsed.toString()}\n`);

        // 2. Deploy MedicalRecords
        console.log("🏥 Deploying MedicalRecords...");
        const MedicalRecords = await ethers.getContractFactory("MedicalRecords");
        const medicalRecords = await MedicalRecords.deploy(userRegistry.target);
        const medicalRecordsReceipt = await medicalRecords.deploymentTransaction().wait();
        console.log(`✅ MedicalRecords deployed to: ${medicalRecords.target}`);
        console.log(`📦 Gas used: ${medicalRecordsReceipt.gasUsed.toString()}\n`);

        // 3. Save addresses
        const fs = require("fs");
        const addresses = {
            userRegistry: userRegistry.target,
            medicalRecords: medicalRecords.target,
            deployer: deployer.address,
            network: network.name
        };
        fs.writeFileSync("deployed-addresses.json", JSON.stringify(addresses, null, 2));
        console.log("📄 Addresses saved to deployed-addresses.json\n");

        // 4. Register your personal wallet as Hospital Admin
        console.log("👤 Registering personal wallet as Hospital Admin...");
        const myWallet = "0xe6747b4a26f600739a65a5c3d848c5c79c974b3b";

        const registerTx = await userRegistry.registerHospital(
            myWallet,
            "Main Hospital",
            "City Center"
        );
        await registerTx.wait();
        console.log(`✅ Wallet ${myWallet} registered as HOSPITAL_ADMIN\n`);

        // 5. Verify
        console.log("🧪 Running verifications...");
        const superAdmin = await userRegistry.superAdmin();
        const deployerRole = await userRegistry.userRoles(deployer.address);
        const myRole = await userRegistry.userRoles(myWallet);

        console.log(`👑 Super Admin: ${superAdmin}`);
        console.log(`🔐 Deployer Role: ${deployerRole} (SUPER_ADMIN)`);
        console.log(`🏥 Your Wallet Role: ${myRole} (HOSPITAL_ADMIN)`);

        console.log("\n🎉 Deployment and setup completed successfully!");
        console.log("\n📝 Next steps:");
        console.log("   1. Update frontend/.env with new contract addresses");
        console.log("   2. Copy ABIs: npm run copy-abis");
        console.log("   3. Connect your wallet (0xe6747b4a26f600739a65a5c3d848c5c79c974b3b) to test!");

    } catch (error) {
        console.error("❌ Deployment failed:", error);
        process.exit(1);
    }
}

main();
