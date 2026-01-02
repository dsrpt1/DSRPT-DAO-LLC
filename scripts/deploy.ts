import { ethers } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying contracts with account:", deployer.address);
  console.log("Account balance:", (await ethers.provider.getBalance(deployer.address)).toString());

  // ============================================
  // CONFIGURATION - Adjust these values as needed
  // ============================================

  // Token configuration
  const INITIAL_SUPPLY = ethers.parseEther("100000000"); // 100M tokens (10% of max)

  // Timelock configuration
  const TIMELOCK_DELAY = 24 * 60 * 60; // 24 hours in seconds

  // Governor configuration (Base uses ~2 second blocks)
  const VOTING_DELAY = 43200;  // ~1 day (43200 blocks * 2s = 86400s)
  const VOTING_PERIOD = 216000; // ~5 days (216000 blocks * 2s = 432000s)
  const PROPOSAL_THRESHOLD = ethers.parseEther("1000000"); // 1M tokens (1% of initial)

  // ============================================
  // DEPLOYMENT
  // ============================================

  console.log("\n1. Deploying DSRPT Token...");
  const DSRPTToken = await ethers.getContractFactory("DSRPTToken");
  const token = await DSRPTToken.deploy(INITIAL_SUPPLY);
  await token.waitForDeployment();
  const tokenAddress = await token.getAddress();
  console.log("   DSRPT Token deployed to:", tokenAddress);

  console.log("\n2. Deploying Timelock Controller...");
  // Initially, deployer is admin. Governor will be added as proposer after deployment.
  // address(0) as executor means anyone can execute after timelock
  const DSRPTTimelock = await ethers.getContractFactory("DSRPTTimelock");
  const timelock = await DSRPTTimelock.deploy(
    TIMELOCK_DELAY,
    [], // proposers - will add governor after
    [ethers.ZeroAddress], // executors - anyone can execute
    deployer.address // admin - will renounce after setup
  );
  await timelock.waitForDeployment();
  const timelockAddress = await timelock.getAddress();
  console.log("   Timelock deployed to:", timelockAddress);

  console.log("\n3. Deploying Governor...");
  const DSRPTGovernor = await ethers.getContractFactory("DSRPTGovernor");
  const governor = await DSRPTGovernor.deploy(
    tokenAddress,
    timelockAddress,
    VOTING_DELAY,
    VOTING_PERIOD,
    PROPOSAL_THRESHOLD
  );
  await governor.waitForDeployment();
  const governorAddress = await governor.getAddress();
  console.log("   Governor deployed to:", governorAddress);

  // ============================================
  // POST-DEPLOYMENT SETUP
  // ============================================

  console.log("\n4. Setting up roles...");

  // Grant proposer role to governor
  const PROPOSER_ROLE = await timelock.PROPOSER_ROLE();
  const CANCELLER_ROLE = await timelock.CANCELLER_ROLE();
  const ADMIN_ROLE = await timelock.DEFAULT_ADMIN_ROLE();

  console.log("   Granting PROPOSER_ROLE to Governor...");
  await timelock.grantRole(PROPOSER_ROLE, governorAddress);

  console.log("   Granting CANCELLER_ROLE to Governor...");
  await timelock.grantRole(CANCELLER_ROLE, governorAddress);

  // ============================================
  // OPTIONAL: Renounce admin role (uncomment when ready)
  // WARNING: This is irreversible!
  // ============================================
  // console.log("   Renouncing ADMIN_ROLE...");
  // await timelock.renounceRole(ADMIN_ROLE, deployer.address);

  // ============================================
  // SUMMARY
  // ============================================

  console.log("\n========================================");
  console.log("DEPLOYMENT COMPLETE");
  console.log("========================================");
  console.log("\nContract Addresses:");
  console.log("  DSRPT Token:    ", tokenAddress);
  console.log("  Timelock:       ", timelockAddress);
  console.log("  Governor:       ", governorAddress);
  console.log("\nGovernance Parameters:");
  console.log("  Voting Delay:   ", VOTING_DELAY, "blocks (~1 day)");
  console.log("  Voting Period:  ", VOTING_PERIOD, "blocks (~5 days)");
  console.log("  Proposal Threshold:", ethers.formatEther(PROPOSAL_THRESHOLD), "DSRPT");
  console.log("  Quorum:          4% of total supply");
  console.log("  Timelock Delay: ", TIMELOCK_DELAY / 3600, "hours");
  console.log("\nNext Steps:");
  console.log("  1. Verify contracts on Basescan");
  console.log("  2. Distribute tokens to DAO members");
  console.log("  3. Members should delegate voting power (to self or others)");
  console.log("  4. Transfer treasury funds to Timelock address");
  console.log("  5. Renounce admin role on Timelock (when ready)");
  console.log("  6. Renounce owner role on Token (optional, prevents new minting)");
  console.log("========================================\n");

  // Return addresses for verification script
  return {
    token: tokenAddress,
    timelock: timelockAddress,
    governor: governorAddress,
  };
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
