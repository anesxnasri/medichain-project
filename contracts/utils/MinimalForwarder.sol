// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/metatx/ERC2771Forwarder.sol";

// This is a wrapper to ensure Hardhat compiles the ERC2771Forwarder
contract MediChainForwarder is ERC2771Forwarder {
    constructor() ERC2771Forwarder("MediChainForwarder") {}
}

