import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture, time, mine } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import { DSRPTToken, DSRPTGovernor, DSRPTTimelock } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

describe("DSRPT DAO", function () {
  // Deployment parameters
  const INITIAL_SUPPLY = ethers.parseEther("100000000"); // 100M
  const TIMELOCK_DELAY = 86400; // 24 hours
  const VOTING_DELAY = 1; // 1 block for testing
  const VOTING_PERIOD = 50; // 50 blocks for testing
  const PROPOSAL_THRESHOLD = ethers.parseEther("1000000"); // 1M tokens

  async function deployDAOFixture() {
    const [deployer, user1, user2, user3] = await ethers.getSigners();

    // Deploy Token
    const DSRPTToken = await ethers.getContractFactory("DSRPTToken");
    const token = await DSRPTToken.deploy(INITIAL_SUPPLY);

    // Deploy Timelock
    const DSRPTTimelock = await ethers.getContractFactory("DSRPTTimelock");
    const timelock = await DSRPTTimelock.deploy(
      TIMELOCK_DELAY,
      [],
      [ethers.ZeroAddress],
      deployer.address
    );

    // Deploy Governor
    const DSRPTGovernor = await ethers.getContractFactory("DSRPTGovernor");
    const governor = await DSRPTGovernor.deploy(
      await token.getAddress(),
      await timelock.getAddress(),
      VOTING_DELAY,
      VOTING_PERIOD,
      PROPOSAL_THRESHOLD
    );

    // Setup roles
    const PROPOSER_ROLE = await timelock.PROPOSER_ROLE();
    const CANCELLER_ROLE = await timelock.CANCELLER_ROLE();
    await timelock.grantRole(PROPOSER_ROLE, await governor.getAddress());
    await timelock.grantRole(CANCELLER_ROLE, await governor.getAddress());

    return { token, timelock, governor, deployer, user1, user2, user3 };
  }

  describe("Token", function () {
    it("Should have correct name and symbol", async function () {
      const { token } = await loadFixture(deployDAOFixture);
      expect(await token.name()).to.equal("DSRPT");
      expect(await token.symbol()).to.equal("DSRPT");
    });

    it("Should mint initial supply to deployer", async function () {
      const { token, deployer } = await loadFixture(deployDAOFixture);
      expect(await token.balanceOf(deployer.address)).to.equal(INITIAL_SUPPLY);
    });

    it("Should allow owner to mint up to max supply", async function () {
      const { token, user1 } = await loadFixture(deployDAOFixture);
      const mintAmount = ethers.parseEther("1000");
      await token.mint(user1.address, mintAmount);
      expect(await token.balanceOf(user1.address)).to.equal(mintAmount);
    });

    it("Should not allow minting beyond max supply", async function () {
      const { token, user1 } = await loadFixture(deployDAOFixture);
      const maxSupply = await token.MAX_SUPPLY();
      const currentSupply = await token.totalSupply();
      const excessAmount = maxSupply - currentSupply + 1n;
      await expect(token.mint(user1.address, excessAmount)).to.be.revertedWith(
        "DSRPTToken: exceeds max supply"
      );
    });

    it("Should allow delegation of voting power", async function () {
      const { token, deployer, user1 } = await loadFixture(deployDAOFixture);

      // Delegate to self
      await token.delegate(deployer.address);
      expect(await token.getVotes(deployer.address)).to.equal(INITIAL_SUPPLY);

      // Transfer and check delegation is not automatic
      const transferAmount = ethers.parseEther("1000");
      await token.transfer(user1.address, transferAmount);
      expect(await token.getVotes(user1.address)).to.equal(0);

      // User delegates to self
      await token.connect(user1).delegate(user1.address);
      expect(await token.getVotes(user1.address)).to.equal(transferAmount);
    });
  });

  describe("Governor", function () {
    it("Should have correct governance parameters", async function () {
      const { governor } = await loadFixture(deployDAOFixture);
      expect(await governor.name()).to.equal("DSRPT Governor");
      expect(await governor.votingDelay()).to.equal(VOTING_DELAY);
      expect(await governor.votingPeriod()).to.equal(VOTING_PERIOD);
      expect(await governor.proposalThreshold()).to.equal(PROPOSAL_THRESHOLD);
    });

    it("Should allow creating proposals with sufficient tokens", async function () {
      const { token, governor, timelock, deployer } = await loadFixture(deployDAOFixture);

      // Delegate to self to activate voting power
      await token.delegate(deployer.address);

      // Create a simple proposal
      const targets = [await timelock.getAddress()];
      const values = [0];
      const calldatas = [timelock.interface.encodeFunctionData("updateDelay", [172800])]; // 2 days
      const description = "Proposal #1: Increase timelock delay to 2 days";

      await expect(governor.propose(targets, values, calldatas, description))
        .to.emit(governor, "ProposalCreated");
    });

    it("Should not allow proposals without sufficient tokens", async function () {
      const { token, governor, timelock, user1 } = await loadFixture(deployDAOFixture);

      // Transfer less than threshold
      await token.transfer(user1.address, ethers.parseEther("100"));
      await token.connect(user1).delegate(user1.address);

      const targets = [await timelock.getAddress()];
      const values = [0];
      const calldatas = [timelock.interface.encodeFunctionData("updateDelay", [172800])];
      const description = "Should fail";

      await expect(governor.connect(user1).propose(targets, values, calldatas, description))
        .to.be.revertedWithCustomError(governor, "GovernorInsufficientProposerVotes");
    });
  });

  describe("Full Governance Flow", function () {
    it("Should complete full proposal lifecycle", async function () {
      const { token, governor, timelock, deployer } = await loadFixture(deployDAOFixture);

      // Setup: Delegate voting power
      await token.delegate(deployer.address);

      // Fund the timelock (treasury)
      await deployer.sendTransaction({
        to: await timelock.getAddress(),
        value: ethers.parseEther("1"),
      });

      // 1. Create proposal to send ETH from treasury
      const recipient = ethers.Wallet.createRandom().address;
      const sendAmount = ethers.parseEther("0.5");
      const targets = [recipient];
      const values = [sendAmount];
      const calldatas = ["0x"];
      const description = "Proposal #1: Send 0.5 ETH to recipient";

      const proposeTx = await governor.propose(targets, values, calldatas, description);
      const proposeReceipt = await proposeTx.wait();

      // Get proposal ID from event
      const proposeEvent = proposeReceipt?.logs.find(
        (log) => governor.interface.parseLog(log as any)?.name === "ProposalCreated"
      );
      const proposalId = governor.interface.parseLog(proposeEvent as any)?.args.proposalId;

      // 2. Wait for voting delay
      await mine(VOTING_DELAY + 1);

      // 3. Vote
      // 0 = Against, 1 = For, 2 = Abstain
      await governor.castVote(proposalId, 1); // Vote For

      // 4. Wait for voting period to end
      await mine(VOTING_PERIOD);

      // 5. Queue the proposal
      const descriptionHash = ethers.keccak256(ethers.toUtf8Bytes(description));
      await governor.queue(targets, values, calldatas, descriptionHash);

      // 6. Wait for timelock delay
      await time.increase(TIMELOCK_DELAY + 1);

      // 7. Execute
      const recipientBalanceBefore = await ethers.provider.getBalance(recipient);
      await governor.execute(targets, values, calldatas, descriptionHash);
      const recipientBalanceAfter = await ethers.provider.getBalance(recipient);

      // Verify the proposal was executed
      expect(recipientBalanceAfter - recipientBalanceBefore).to.equal(sendAmount);
    });
  });

  describe("Timelock", function () {
    it("Should have correct delay", async function () {
      const { timelock } = await loadFixture(deployDAOFixture);
      expect(await timelock.getMinDelay()).to.equal(TIMELOCK_DELAY);
    });

    it("Should receive and hold ETH", async function () {
      const { timelock, deployer } = await loadFixture(deployDAOFixture);

      const sendAmount = ethers.parseEther("10");
      await deployer.sendTransaction({
        to: await timelock.getAddress(),
        value: sendAmount,
      });

      expect(await ethers.provider.getBalance(await timelock.getAddress())).to.equal(sendAmount);
    });
  });
});
