const hre = require("hardhat");

async function main() {
    const userRegistryAddress = "0xdC767B619F0b066Bf0F9740efE59fDf2325Ce30d";
    const hospitalAdminAddress = "0xe6747b4a26f600739a65a5c3d848c5c79c974b3b";
    const hospitalName = "Sepolia General Hospital";
    const hospitalLocation = "Sepolia Testnet";

    console.log(`Registering Hospital Admin: ${hospitalAdminAddress} on UserRegistry: ${userRegistryAddress}`);

    const UserRegistry = await ethers.getContractFactory("UserRegistry");
    const userRegistry = UserRegistry.attach(userRegistryAddress);

    const [deployer] = await ethers.getSigners();
    console.log("Using deployer account:", deployer.address);

    const tx = await userRegistry.connect(deployer).registerHospital(
        hospitalAdminAddress,
        hospitalName,
        hospitalLocation
    );

    console.log("Transaction sent:", tx.hash);
    await tx.wait();
    console.log("✅ Hospital Admin registered successfully!");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
