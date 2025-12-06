const hre = require("hardhat");

async function main() {
    const targetAddress = "0xe6747b4a26f600739a65a5c3d848c5c79c974b3b";
    console.log(`🚀 Registering user: ${targetAddress}`);

    // Get deployer (Super Admin)
    const [deployer] = await ethers.getSigners();
    console.log("Using deployer account:", deployer.address);

    // Get UserRegistry contract
    const userRegistryAddress = process.env.VITE_USER_REGISTRY_ADDRESS || require("../deployed-addresses.json").userRegistry;
    const UserRegistry = await ethers.getContractFactory("UserRegistry");
    const userRegistry = UserRegistry.attach(userRegistryAddress);

    // 1. Send ETH to the user (so they can transact)
    console.log("\n💸 Sending 1 ETH to target address...");
    const tx = await deployer.sendTransaction({
        to: targetAddress,
        value: ethers.parseEther("1.0")
    });
    await tx.wait();
    console.log("✅ ETH sent");

    // 2. Register as Hospital Admin (Role 2)
    // We use registerHospital because it sets the role to HOSPITAL_ADMIN (2)
    console.log("\n🏥 Registering as Hospital Admin...");
    try {
        const tx2 = await userRegistry.registerHospital(
            targetAddress,
            "Test Hospital",
            "Localhost"
        );
        await tx2.wait();
        console.log("✅ User registered as Hospital Admin");
    } catch (error) {
        if (error.message.includes("User already exists")) {
            console.log("⚠️ User already registered");
        } else {
            throw error;
        }
    }

    console.log("\n✨ Setup complete! You can now connect with this address.");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
