// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {euint64} from "@fhevm/solidity/lib/FHE.sol";
import {EncryptedInput} from "@fhevm/forge/LibEncryptedInput.sol";
import {TypedValue} from "@fhevm/forge/TypedValue.sol";
import {Innerfold, ICash} from "../src/Innerfold.sol";
import {Kit} from "./Kit.sol";

/// Exposes balances for invariant checks.
contract Glass is Innerfold {
    constructor(ICash cash_) Innerfold(cash_) {}

    function boxOf(address who, uint256 i) external view returns (euint64) {
        return _accounts[who].money[i];
    }

    function waitingOf(address who) external view returns (euint64[] memory out, euint64 spill) {
        uint256 from = _accounts[who].swept;
        out = new euint64[](_arrivals[who].length - from);
        for (uint256 i; i < out.length; ++i) {
            out[i] = _arrivals[who][from + i].amount;
        }
        spill = _accounts[who].spilled ? _accounts[who].spill : euint64.wrap(0);
    }
}

/// Fuzzes random actions and checks that the total supply is conserved.
contract MoneyTest is Kit {
    Account bob;
    address[] people;
    uint256 dice;

    function setUp() public override {
        super.setUp();
        n = new Glass(ICash(address(cash)));
        bob = makeAccount("bob");
        _join(me, [REAL, FAKE, SECOND], [2, 1], guard.addr);
        _join(bob, [REAL, FAKE, SECOND], [1, 2], address(0));
        people = [me.addr, bob.addr, others[0], others[1], others[2], address(0xBEEF)];
    }

    function _roll(uint256 sides) internal returns (uint256) {
        dice = uint256(keccak256(abi.encode(dice)));
        return dice % sides;
    }

    function _total() internal returns (uint256 sum) {
        for (uint256 p; p < people.length; ++p) {
            for (uint256 i; i < 3; ++i) {
                euint64 box = Glass(address(n)).boxOf(people[p], i);
                if (euint64.unwrap(box) != 0) sum += plaintextOf(box);
            }
            (euint64[] memory waiting, euint64 spill) = Glass(address(n)).waitingOf(people[p]);
            for (uint256 i; i < waiting.length; ++i) {
                sum += plaintextOf(waiting[i]);
            }
            if (euint64.unwrap(spill) != 0) sum += plaintextOf(spill);
        }
    }

    function _seats() internal returns (address[4] memory s) {
        for (uint256 i; i < 4; ++i) {
            s[i] = people[_roll(people.length)];
        }
    }

    /// forge-config: default.fuzz.runs = 40
    function testFuzz_money_is_never_made_or_lost(uint256 seed) public {
        dice = seed;
        uint32[5] memory pins = [REAL, FAKE, SECOND, WRONG, REAL];
        for (uint256 step; step < 14; ++step) {
            Account memory who = _roll(2) == 0 ? me : bob;
            uint32 pin = pins[_roll(5)];
            uint256 what = _roll(7);
            if (what < 2) {
                _add(who.addr, uint56(_roll(3) == 0 ? _roll(30 * USD) : _roll(90_000 * USD)), _seats(), uint8(_roll(6)));
            } else if (what < 5) {
                uint64[4] memory pay;
                for (uint256 i; i < 4; ++i) {
                    uint256 k = _roll(4);
                    pay[i] = k == 0
                        ? 0
                        : k == 1
                            ? uint64(_roll(25 * USD))
                            : k == 2 ? uint64(_roll(60_000 * USD)) : uint64(_roll(type(uint64).max));
                }
                _pay(who, pin, _seats(), pay);
            } else if (what == 5) {
                _arrange(
                    who, pin, uint8(_roll(4)), 0, _roll(3) == 0 ? KEEP : uint64(_roll(20_000 * USD)), uint8(_roll(3))
                );
            } else {
                _takeOutAs(who, pin, uint64(_roll(5_000 * USD)));
            }
            if (_roll(4) == 0) vm.warp(block.timestamp + _roll(30 hours));
            euint64 held = cash.confidentialBalanceOf(address(n));
            assertEq(_total(), euint64.unwrap(held) == 0 ? 0 : plaintextOf(held), "every dollar is somewhere");
        }
    }

    function _takeOutAs(Account memory who, uint32 pin, uint64 amount) internal {
        TypedValue[] memory v = new TypedValue[](2);
        v[0] = tvUint32(pin);
        v[1] = tvUint64(amount);
        EncryptedInput memory e = encryptValues(v, address(n), who.addr);
        bytes32[3] memory note;
        vm.prank(who.addr);
        n.takeOut(e.externalEuint32At(0), e.externalEuint64At(1), e._ip, others[0], eye.addr, note);
    }
}
