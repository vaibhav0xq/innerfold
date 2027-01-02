// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Innerfold} from "../src/Innerfold.sol";
import {EncryptedInput} from "@fhevm/forge/LibEncryptedInput.sol";
import {TypedValue} from "@fhevm/forge/TypedValue.sol";
import {Kit} from "./Kit.sol";

/// Daily limit and recovery: what an attacker with the real PIN, the wallet or both can take.
contract LimitTest is Kit {
    uint64 constant NEVER = type(uint64).max;
    uint32 constant NEW = 271828;

    function _limited() internal {
        _fund();
        // Setting up the decoy counts as spent, so start on a new day.
        vm.warp(block.timestamp + 1 days);
        _limit(me, REAL, 500 * USD);
    }

    function _send(uint32 pin, uint64 amount) internal returns (Seen memory) {
        return _pay(me, pin, _crowd(), [uint64(0), amount, 0, 0]);
    }

    function _takeOut(uint32 pin, uint64 amount) internal returns (Seen memory s) {
        TypedValue[] memory v = new TypedValue[](2);
        v[0] = tvUint32(pin);
        v[1] = tvUint64(amount);
        EncryptedInput memory e = encryptValues(v, address(n), me.addr);
        bytes32[3] memory note;
        vm.prank(me.addr);
        n.takeOut(e.externalEuint32At(0), e.externalEuint64At(1), e._ip, makeAddr("thief"), eye.addr, note);
        s = _read(me.addr);
    }

    function test_a_new_account_has_no_limit() public {
        _fund();
        Seen memory s = _open(me, REAL);
        assertEq(s.limit, NEVER);
        assertEq(s.limitAt, NEVER);
        assertEq(_send(REAL, 40_000 * USD).money, 9_952 * USD);
    }

    function test_a_limit_can_be_set_at_signup() public {
        Account memory ann = makeAccount("ann");
        _join(ann, [uint32(1), 2, 3], [0, 0], address(0), 500 * USD);
        assertEq(_open(ann, 1).limit, 500 * USD);
    }

    function test_the_real_pin_takes_only_the_daily_limit() public {
        _limited();
        assertEq(_send(REAL, 501 * USD).money, 49_952 * USD, "too much at once");
        assertEq(_send(REAL, 300 * USD).money, 49_652 * USD);
        assertEq(_send(REAL, 201 * USD).money, 49_652 * USD, "too much in total");
        Seen memory s = _takeOut(REAL, 200 * USD);
        assertEq(s.money, 49_452 * USD, "withdrawals use the same limit");
        assertEq(s.spent, 500 * USD);
        assertEq(_takeOut(REAL, 1).money, 49_452 * USD);
        vm.warp(block.timestamp + 1 days);
        assertEq(_send(REAL, 500 * USD).money, 48_952 * USD, "a new day");
    }

    function test_the_decoy_is_no_way_around_the_limit() public {
        _limited();
        assertEq(_arrange(me, REAL, 1, 0, 40_000 * USD, 0).fake, 48 * USD, "refused");
        Seen memory s = _arrange(me, REAL, 1, 0, 148 * USD, 0);
        assertEq(s.fake, 148 * USD);
        assertEq(s.spent, 100 * USD, "counts as spent");
        s = _arrange(me, REAL, 1, 0, 8 * USD, 0);
        assertEq(s.fake, 8 * USD, "back to the real box is free");
        assertEq(s.spent, 100 * USD, "but does not refill the limit");
        assertEq(_send(REAL, 401 * USD).money, s.money);
    }

    function test_a_higher_limit_takes_three_days() public {
        _limited();
        Seen memory s = _limit(me, REAL, NEVER);
        assertEq(s.limit, 500 * USD);
        assertEq(s.nextLimit, NEVER);
        assertEq(s.limitAt, block.timestamp + 3 days);
        vm.warp(block.timestamp + 3 days - 1);
        assertEq(_send(REAL, 501 * USD).money, 49_952 * USD);
        vm.warp(block.timestamp + 1);
        s = _send(REAL, 40_000 * USD);
        assertEq(s.money, 9_952 * USD);
        assertEq(s.limitAt, NEVER, "nothing waits any more");
    }

    function test_a_lower_limit_applies_at_once_and_cancels() public {
        _limited();
        _limit(me, REAL, NEVER);
        Seen memory s = _limit(me, REAL, 500 * USD);
        assertEq(s.limitAt, NEVER, "the same limit cancels");
        _limit(me, REAL, NEVER);
        s = _limit(me, REAL, 100 * USD);
        assertEq(s.limit, 100 * USD);
        vm.warp(block.timestamp + 30 days);
        assertEq(_open(me, REAL).limit, 100 * USD);
        assertEq(_limit(me, REAL, 0).limit, 0);
        assertEq(_send(REAL, 1).money, 49_952 * USD, "zero freezes everything");
    }

    function test_asking_twice_starts_the_wait_again() public {
        _limited();
        _limit(me, REAL, 900 * USD);
        vm.warp(block.timestamp + 2 days);
        assertEq(_limit(me, REAL, 1_000 * USD).limitAt, block.timestamp + 3 days);
        vm.warp(block.timestamp + 2 days);
        assertEq(_open(me, REAL).limit, 500 * USD);
    }

    function test_fake_and_wrong_pins_neither_see_nor_change_the_limit() public {
        _limited();
        Seen memory s = _limit(me, FAKE, 0);
        assertEq(s.limit, 0);
        assertEq(s.spent, 0);
        assertEq(s.limitAt, 0);
        _limit(me, WRONG, 0);
        vm.warp(block.timestamp + 2 days);
        assertEq(_open(me, REAL).limit, 500 * USD);
    }

    function test_the_decoy_spends_without_limit() public {
        _limited();
        _limit(me, REAL, 10 * USD);
        assertEq(_send(FAKE, 48 * USD).money, 0);
        vm.warp(block.timestamp + 1 days);
        assertEq(_open(me, REAL).spent, 0, "and does not use the limit of the real box");
    }

    function test_changing_the_limit_looks_like_any_change() public {
        _limited();
        uint256 snap = vm.snapshotState();
        Seen memory a = _limit(me, REAL, NEVER);
        vm.revertToState(snap);
        Seen memory b = _limit(me, REAL, 1);
        vm.revertToState(snap);
        Seen memory c = _arrange(me, FAKE, 0, 333333, KEEP, 0);
        assertEq(a.gas, b.gas);
        assertEq(b.gas, c.gas);
        assertEq(a.logs, b.logs);
        assertEq(b.logs, c.logs);
    }

    function test_a_visit_over_the_limit_looks_the_same() public {
        _limited();
        uint256 snap = vm.snapshotState();
        Seen memory a = _send(REAL, 501 * USD);
        vm.revertToState(snap);
        Seen memory b = _send(REAL, 499 * USD);
        vm.revertToState(snap);
        Seen memory c = _send(FAKE, 1 * USD);
        assertEq(a.gas, b.gas);
        assertEq(b.gas, c.gas);
        assertEq(a.logs, c.logs);
    }

    // Recovery

    function test_a_forgotten_pin_can_be_replaced() public {
        _fund();
        _recover(me, NEW);
        vm.warp(block.timestamp + 7 days - 1);
        assertEq(_open(me, NEW).money, 0, "not yet");
        vm.warp(block.timestamp + 1);
        assertEq(_open(me, NEW).money, 49_952 * USD);
        assertEq(_open(me, REAL).money, 0, "the old PIN is gone");
        assertEq(n.pinRequestOf(me.addr), 0);
    }

    function test_the_real_pin_stops_a_request() public {
        _fund();
        _recover(me, NEW);
        vm.warp(block.timestamp + 3 days);
        assertEq(_open(me, REAL).money, 49_952 * USD);
        vm.warp(block.timestamp + 7 days);
        assertEq(_open(me, NEW).money, 0);
        assertEq(_open(me, REAL).money, 49_952 * USD);
    }

    function test_the_real_pin_stops_it_even_while_the_alarm_hides_the_box() public {
        _fund();
        _recover(me, NEW);
        _open(me, FAKE);
        assertEq(_open(me, REAL).money, 0, "hidden");
        vm.warp(block.timestamp + 8 days);
        assertEq(_open(me, NEW).money, 0);
    }

    function test_fake_and_wrong_pins_do_not_stop_it() public {
        _fund();
        _recover(me, NEW);
        vm.warp(block.timestamp + 1 days);
        _open(me, SECOND);
        _open(me, WRONG);
        vm.warp(block.timestamp + 7 days);
        assertEq(_open(me, NEW).money, 49_952 * USD);
    }

    function test_during_a_request_every_pin_looks_the_same() public {
        _limited();
        _recover(me, NEW);
        uint256 snap = vm.snapshotState();
        Seen memory a = _open(me, REAL);
        vm.revertToState(snap);
        Seen memory b = _open(me, FAKE);
        vm.revertToState(snap);
        Seen memory c = _open(me, WRONG);
        assertEq(a.gas, b.gas);
        assertEq(b.gas, c.gas);
        assertEq(a.logs, c.logs);
    }

    /// The thief knows the real PIN, changes it and asks for a higher limit. The owner still has the wallet.
    function test_the_owner_keeps_stopping_a_thief_who_changed_the_pin() public {
        _limited();
        _arrange(me, REAL, 0, WRONG, KEEP, 0);
        _limit(me, WRONG, NEVER);
        vm.warp(block.timestamp + 2 days);
        _recover(me, NEW);
        vm.warp(block.timestamp + 2 days);
        assertEq(_send(WRONG, 501 * USD).money, 49_952 * USD, "the increase was cancelled");
    }

    function test_recovery_keeps_the_limit() public {
        _limited();
        _recover(me, NEW);
        vm.warp(block.timestamp + 7 days);
        assertEq(_open(me, NEW).limit, 500 * USD);
    }

    function test_strangers_cannot_ask() public {
        Account memory nobody = makeAccount("nobody");
        TypedValue[] memory v = new TypedValue[](1);
        v[0] = tvUint32(NEW);
        EncryptedInput memory e = encryptValues(v, address(n), nobody.addr);
        vm.prank(nobody.addr);
        vm.expectRevert(Innerfold.NoAccount.selector);
        n.recover(e.externalEuint32At(0), e._ip);
    }
}
