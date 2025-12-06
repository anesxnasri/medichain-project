const hre = require("hardhat");

async function main() {
    const accounts = await hre.ethers.getSigners();

    console.log("Available Accounts on Localhost:");
    for (const account of accounts) {
        const balance = await hre.ethers.provider.getBalance(account.address);
        console.log(`Address: ${account.address}`);
        console.log(`Balance: ${hre.ethers.formatEther(balance)} ETH`);
        console.log("---");
    }
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
