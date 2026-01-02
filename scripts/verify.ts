import { run } from "hardhat";
import { ethers } from "hardhat";

// Update these addresses after deployment
const DEPLOYED_ADDRESSES = {
  token: "YOUR_TOKEN_ADDRESS",
  timelock: "YOUR_TIMELOCK_ADDRESS",
  governor: "YOUR_GOVERNOR_ADDRESS",
};

// Must match deployment parameters
const INITIAL_SUPPLY = ethers.parseEther("100000000");
const TIMELOCK_DELAY = 24 * 60 * 60;
const VOTING_DELAY = 43200;
const VOTING_PERIOD = 216000;
const PROPOSAL_THRESHOLD = ethers.parseEther("1000000");

async function main() {
  const [deployer] = await ethers.getSigners();

  console.log("Verifying contracts on Basescan...\n");

  // Verify Token
  console.log("1. Verifying DSRPT Token...");
  try {
    await run("verify:verify", {
      address: DEPLOYED_ADDRESSES.token,
      constructorArguments: [INITIAL_SUPPLY],
    });
    console.log("   Token verified!");
  } catch (e: any) {
    console.log("   Error:", e.message);
  }

  // Verify Timelock
  console.log("\n2. Verifying Timelock...");
  try {
    await run("verify:verify", {
      address: DEPLOYED_ADDRESSES.timelock,
      constructorArguments: [
        TIMELOCK_DELAY,
        [],
        [ethers.ZeroAddress],
        deployer.address,
      ],
    });
    console.log("   Timelock verified!");
  } catch (e: any) {
    console.log("   Error:", e.message);
  }

  // Verify Governor
  console.log("\n3. Verifying Governor...");
  try {
    await run("verify:verify", {
      address: DEPLOYED_ADDRESSES.governor,
      constructorArguments: [
        DEPLOYED_ADDRESSES.token,
        DEPLOYED_ADDRESSES.timelock,
        VOTING_DELAY,
        VOTING_PERIOD,
        PROPOSAL_THRESHOLD,
      ],
    });
    console.log("   Governor verified!");
  } catch (e: any) {
    console.log("   Error:", e.message);
  }

  console.log("\nVerification complete!");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
