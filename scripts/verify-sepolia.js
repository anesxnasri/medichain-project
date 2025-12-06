const { ethers } = require("hardhat");

async function main() {
    console.log("🔌 Connecting to Sepolia network...");

    try {
        const [deployer] = await ethers.getSigners();
        console.log(`✅ Connected!`);
        console.log(`👤 Account: ${deployer.address}`);

        const balance = await ethers.provider.getBalance(deployer.address);
        console.log(`💰 Balance: ${ethers.formatEther(balance)} ETH`);

        if (balance === 0n) {
            console.log("\n⚠️  WARNING: Your balance is 0 ETH!");
            console.log("   You need Sepolia ETH to deploy contracts.");
            console.log("   Please get some from a faucet:");
            console.log("   - https://sepoliafaucet.com");
            console.log("   - https://cloud.google.com/application/web3/faucet/ethereum/sepolia");
        } else {
            console.log("\n✅ You have funds! Ready to deploy.");
        }

    } catch (error) {
        console.error("\n❌ Connection Failed!");
        console.error("Error details:", error.message);
        console.error("\nPlease check your .env file:");
        console.error("1. Is SEPOLIA_RPC_URL correct?");
        console.error("2. Is PRIVATE_KEY correct?");
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
