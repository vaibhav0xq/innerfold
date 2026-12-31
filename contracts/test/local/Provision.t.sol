// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";

/// Deploys the FHEVM test contracts to a running anvil. Used by scripts/local-chain.mjs.
contract Provision is TestFhevm {
    function setUp() public override {
        super.setUp();
        if (!vm.envOr("LOCAL_CHAIN", false)) return;
        fhevm.createSelectFork(getFhevmChain("anvil"));
    }

    function test_provision() public {
        if (!vm.envOr("LOCAL_CHAIN", false)) vm.skip(true);
        assertEq(block.chainid, 31337);
    }
}
