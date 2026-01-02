// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/governance/TimelockController.sol";

/**
 * @title DSRPTTimelock
 * @dev Timelock controller for DSRPT DAO.
 *
 * The timelock serves as:
 * 1. The DAO treasury - holds all DAO funds
 * 2. Execution delay mechanism - proposals wait before execution
 * 3. Security layer - gives time to react to malicious proposals
 *
 * Roles:
 * - Proposer: The Governor contract (only entity that can queue proposals)
 * - Executor: Anyone can execute (after timelock delay)
 * - Admin: Initially deployer, should be renounced after setup
 *
 * Default delay: 24 hours (86400 seconds)
 */
contract DSRPTTimelock is TimelockController {
    /**
     * @dev Constructor
     * @param minDelay Minimum delay before execution (in seconds)
     * @param proposers Addresses that can propose (should be Governor)
     * @param executors Addresses that can execute (use address(0) for anyone)
     * @param admin Admin address (can change roles, should renounce later)
     */
    constructor(
        uint256 minDelay,
        address[] memory proposers,
        address[] memory executors,
        address admin
    ) TimelockController(minDelay, proposers, executors, admin) {}
}
