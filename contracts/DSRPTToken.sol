// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Votes.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title DSRPTToken
 * @dev DSRPT Governance Token with voting capabilities for DAO governance.
 *
 * Features:
 * - ERC20Votes: Enables on-chain voting and delegation
 * - ERC20Permit: Gasless approvals via signatures
 * - ERC20Burnable: Token holders can burn their tokens
 * - Ownable: Initial minting controlled by owner, can be renounced
 */
contract DSRPTToken is ERC20, ERC20Burnable, ERC20Permit, ERC20Votes, Ownable {

    /// @notice Maximum total supply: 1 billion tokens
    uint256 public constant MAX_SUPPLY = 1_000_000_000 * 10**18;

    /**
     * @dev Constructor that mints initial supply to the deployer
     * @param initialSupply The initial amount of tokens to mint (in wei)
     */
    constructor(uint256 initialSupply)
        ERC20("DSRPT", "DSRPT")
        ERC20Permit("DSRPT")
        Ownable(msg.sender)
    {
        require(initialSupply <= MAX_SUPPLY, "DSRPTToken: exceeds max supply");
        _mint(msg.sender, initialSupply);
    }

    /**
     * @dev Allows owner to mint additional tokens up to MAX_SUPPLY
     * @param to The address to mint tokens to
     * @param amount The amount of tokens to mint
     */
    function mint(address to, uint256 amount) external onlyOwner {
        require(totalSupply() + amount <= MAX_SUPPLY, "DSRPTToken: exceeds max supply");
        _mint(to, amount);
    }

    // Required overrides for ERC20Votes

    function _update(address from, address to, uint256 amount)
        internal
        override(ERC20, ERC20Votes)
    {
        super._update(from, to, amount);
    }

    function nonces(address owner)
        public
        view
        override(ERC20Permit, Nonces)
        returns (uint256)
    {
        return super.nonces(owner);
    }
}
