const { ethers } = require("hardhat");

async function main() {
  console.log("🚀 Starting deployment...");

  const [deployer] = await ethers.getSigners();
  console.log(`📝 Deployer: ${deployer.address}`);
  console.log(`💰 Balance: ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} ETH`);

  try {
    // 1. نشر UserRegistry
    console.log("📋 Deploying UserRegistry...");
    const UserRegistry = await ethers.getContractFactory("UserRegistry");
    const userRegistry = await UserRegistry.deploy();

    // انتظار النشر
    const userRegistryReceipt = await userRegistry.deploymentTransaction().wait();
    console.log(`✅ UserRegistry deployed to: ${userRegistry.target}`);
    console.log(`📦 Gas used: ${userRegistryReceipt.gasUsed.toString()}`);

    // 2. نشر MedicalRecords
    console.log("🏥 Deploying MedicalRecords...");
    const MedicalRecords = await ethers.getContractFactory("MedicalRecords");
    const medicalRecords = await MedicalRecords.deploy(userRegistry.target);

    // انتظار النشر
    const medicalRecordsReceipt = await medicalRecords.deploymentTransaction().wait();
    console.log(`✅ MedicalRecords deployed to: ${medicalRecords.target}`);
    console.log(`📦 Gas used: ${medicalRecordsReceipt.gasUsed.toString()}`);

    // اختبارات سريعة
    console.log("🧪 Running quick tests...");

    // اختبار Super Admin
    const superAdmin = await userRegistry.superAdmin();
    console.log(`👑 Super Admin: ${superAdmin}`);

    // اختبار Role
    const deployerRole = await userRegistry.userRoles(deployer.address);
    console.log(`🔐 Deployer Role: ${deployerRole}`);

    // حفظ العناوين
    const fs = require("fs");
    const addresses = {
      userRegistry: userRegistry.target,
      medicalRecords: medicalRecords.target,
      deployer: deployer.address,
      network: "localhost"
    };

    fs.writeFileSync("deployed-addresses.json", JSON.stringify(addresses, null, 2));
    console.log("📄 Addresses saved to deployed-addresses.json");

    console.log("🎉 Deployment completed successfully!");

  } catch (error) {
    console.error("❌ Deployment failed:", error);
    process.exit(1);
  }
}

main();