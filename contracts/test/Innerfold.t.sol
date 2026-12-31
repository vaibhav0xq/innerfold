// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {EncryptedInput} from "@fhevm/forge/LibEncryptedInput.sol";
import {TypedValue} from "@fhevm/forge/TypedValue.sol";
import {euint64, ebool} from "@fhevm/solidity/lib/FHE.sol";
import {console} from "forge-std/console.sol";
import {Innerfold} from "../src/Innerfold.sol";
import {Kit} from "./Kit.sol";

contract InnerfoldTest is Kit {
    // What it shows

    function test_each_pin_opens_its_own_box() public {
        _fund();
        assertEq(_open(me, REAL).money, 49_952 * USD, "real PIN");
        assertEq(_open(me, FAKE).money, 48 * USD, "fake PIN");
        assertEq(_open(me, SECOND).money, 0, "second fake PIN");
        assertEq(_open(me, WRONG).money, 0, "wrong PIN");
        assertEq(_open(me, WRONG).key, 0, "wrong PIN gets no key");
    }

    function test_real_box_sees_the_fake_ones_and_not_the_other_way_round() public {
        _fund();
        Seen memory real = _open(me, REAL);
        assertEq(real.fake, 48 * USD);
        assertEq(real.fakeMode, 2, "and knows the alarm is on");
        assertEq(real.secondMode, 1);
        vm.warp(block.timestamp + 2 days);
        Seen memory fake = _open(me, FAKE);
        assertEq(fake.fake, 0);
        assertEq(fake.second, 0);
        assertEq(fake.fakeMode, 0, "a fake box looks like an account that never set up a fake PIN");
        assertEq(fake.secondMode, 0);
        assertEq(fake.tripped, 0, "a thief must not learn there is an alarm");
        Innerfold.View memory v = n.viewOf(me.addr);
        assertEq(decrypt(v.fakeKey, address(n), eye.key), 0);
        assertTrue(fake.key != 0 && fake.key != real.key);
    }

    // Can a thief tell them apart

    function test_every_visit_looks_the_same() public {
        _fund();
        _open(me, REAL);
        uint64[4] memory none;
        uint64[4] memory some = [uint64(0), 0, 1_200 * USD, 0];
        uint64[4] memory tooMuch = [uint64(0), 900_000 * USD, 0, 0];

        uint256 snap = vm.snapshotState();
        string[7] memory names =
            ["real PIN", "fake PIN", "second fake", "wrong PIN", "paying", "paying too much", "letter"];
        uint256[7] memory gasUsed;
        uint256[7] memory logs;
        for (uint256 i; i < 7; ++i) {
            vm.revertToState(snap);
            uint32 pin = i == 1 ? FAKE : i == 2 ? SECOND : i == 3 ? WRONG : REAL;
            uint64[4] memory pay = i == 4 ? some : i == 5 ? tooMuch : none;
            (gasUsed[i], logs[i]) =
                _call(me, _visitData(me, pin, _crowd(), pay, i == 6 ? 40_000 * USD : 0, address(0xFEED)));
            console.log("%s: gas %s, events %s", names[i], gasUsed[i], logs[i]);
        }
        for (uint256 i = 1; i < 7; ++i) {
            assertEq(gasUsed[i], gasUsed[0], names[i]);
            assertEq(logs[i], logs[0], names[i]);
        }
    }

    function test_every_change_looks_the_same() public {
        _fund();
        uint256 snap = vm.snapshotState();
        Seen memory a = _arrange(me, REAL, 1, 0, 60 * USD, 0);
        vm.revertToState(snap);
        Seen memory b = _arrange(me, FAKE, 0, 333333, KEEP, 0);
        vm.revertToState(snap);
        Seen memory c = _arrange(me, WRONG, 2, 444444, 10 * USD, 2);
        assertEq(a.gas, b.gas);
        assertEq(b.gas, c.gas);
        assertEq(a.logs, b.logs);
        assertEq(b.logs, c.logs);
    }

    // Who may read what

    function test_my_own_wallet_cannot_read_my_balance() public {
        _fund();
        _open(me, REAL);
        Innerfold.View memory v = n.viewOf(me.addr);
        vm.expectRevert();
        this.tryRead(v.money, me.key);
        vm.expectRevert();
        this.tryRead(v.money, guard.key);
    }

    function test_an_old_screen_key_sees_nothing_new() public {
        _fund();
        _open(me, REAL);
        Account memory old = eye;
        eye = makeAccount("next screen");
        _open(me, REAL);
        euint64 now_ = n.viewOf(me.addr).money;
        vm.expectRevert();
        this.tryRead(now_, old.key);
    }

    function tryRead(euint64 h, uint256 key) external returns (uint64) {
        return decrypt(h, address(n), key);
    }

    // Paying

    function test_one_of_four_gets_paid() public {
        _fund();
        Account memory shop = makeAccount("shop");
        _join(shop, [uint32(1), 2, 3], [0, 0], address(0));
        Seen memory s = _pay(me, REAL, [others[0], shop.addr, others[1], others[2]], [uint64(0), 1_200 * USD, 0, 0]);
        assertEq(s.money, 48_752 * USD);
        Seen memory got = _open(shop, 1);
        assertEq(got.money, 1_200 * USD);
        assertEq(got.shown[0], 1_200 * USD, "shows who paid and how much");
        for (uint256 i; i < 3; ++i) {
            assertEq(plaintextOf(n.arrivalsOf(others[i], 0, 5)[n.arrivalsOf(others[i], 0, 5).length - 1].amount), 0);
        }
    }

    function test_cannot_pay_more_than_the_box_holds() public {
        _fund();
        assertEq(_pay(me, FAKE, _crowd(), [uint64(5_000 * USD), 0, 0, 0]).money, 48 * USD, "nothing left the box");
        assertEq(_open(me, REAL).money, 0, "and the alarm went off");
        vm.warp(block.timestamp + 1 days);
        assertEq(_open(me, REAL).money, 49_952 * USD);
    }

    function test_huge_amounts_cannot_wrap_around() public {
        _fund();
        uint64 half = type(uint64).max / 2 + 1;
        Seen memory s = _pay(me, REAL, _crowd(), [half, half, KEEP, KEEP]);
        assertEq(s.money, 49_952 * USD);
        for (uint256 i; i < 4; ++i) {
            Innerfold.Arrival[] memory a = n.arrivalsOf(_crowd()[i], 0, 10);
            assertEq(plaintextOf(a[a.length - 1].amount), 0);
        }
    }

    function test_a_wrong_pin_pays_nobody() public {
        _fund();
        _pay(me, WRONG, _crowd(), [uint64(10 * USD), 10 * USD, 10 * USD, 10 * USD]);
        Innerfold.Arrival[] memory a = n.arrivalsOf(address(0xBEEF), 0, 10);
        assertEq(plaintextOf(a[a.length - 1].amount), 0);
        assertEq(_open(me, REAL).money, 49_952 * USD);
    }

    // Money coming in

    function test_public_money_reaches_one_hidden_seat() public {
        Account memory bob = makeAccount("bob");
        _join(bob, [uint32(7), 8, 9], [0, 0], address(0));
        _add(others[0], uint56(900 * USD), [me.addr, others[1], bob.addr, others[2]], 2);
        assertEq(_open(me, REAL).money, 0);
        assertEq(_open(bob, 7).money, 900 * USD);
        Innerfold.Arrival[] memory a = n.arrivalsOf(me.addr, 0, 5);
        assertEq(a[0].open, 900 * USD, "the chain shows the same amount for all four");
    }

    function test_a_strange_seat_number_still_pays_the_first() public {
        _add(me.addr, uint56(100 * USD), [me.addr, others[0], others[1], others[2]], 77);
        assertEq(_open(me, REAL).money, 100 * USD);
    }

    /// Small payments must not reveal which slot is open.
    function test_a_test_payment_does_not_give_the_fake_box_away() public {
        _fund();
        _add(others[0], uint56(5 * USD), [me.addr, others[1], others[2], address(0xBEEF)], 0);
        Seen memory s = _open(me, FAKE);
        assertEq(s.money, 53 * USD, "it shows up behind the fake PIN too");
        assertEq(s.shown[1], 5 * USD);
    }

    function test_a_big_payment_never_shows_behind_a_fake_pin() public {
        _fund();
        _add(others[0], uint56(9_000 * USD), [me.addr, others[1], others[2], address(0xBEEF)], 0);
        Seen memory s = _open(me, FAKE);
        assertEq(s.money, 48 * USD);
        assertEq(s.shown[1], 0);
        vm.warp(block.timestamp + 1 days);
        s = _open(me, REAL);
        assertEq(s.money, 58_952 * USD, "and is still there for the real one");
        assertEq(s.shown[1], 9_000 * USD);
    }

    function test_a_flood_of_payments_cannot_block_or_hide_anything() public {
        for (uint256 i; i < 30; ++i) {
            _add(others[0], uint56(30 * USD), [me.addr, others[1], others[2], address(0xBEEF)], 0);
        }
        (,,, uint256 arrivals, uint256 waiting,) = n.accountOf(me.addr);
        assertEq(arrivals, 5);
        assertEq(waiting, 5);
        assertEq(_open(me, REAL).money, 900 * USD);
        assertEq(_open(me, REAL).money, 900 * USD, "counted once");
    }

    function test_flood_opened_with_a_fake_pin_first() public {
        for (uint256 i; i < 9; ++i) {
            _add(others[0], uint56(30 * USD), [me.addr, others[1], others[2], address(0xBEEF)], 0);
        }
        assertEq(_open(me, FAKE).money, 0);
        vm.warp(block.timestamp + 1 days);
        assertEq(_open(me, REAL).money, 270 * USD);
    }

    function test_money_waits_for_someone_without_an_account() public {
        _fund();
        Account memory late = makeAccount("late");
        _pay(me, REAL, [late.addr, others[0], others[1], others[2]], [uint64(700 * USD), 0, 0, 0]);
        _join(late, [uint32(5), 6, 7], [0, 0], address(0));
        assertEq(_open(late, 5).money, 700 * USD);
    }

    function test_confidential_dollars_can_come_in_directly() public {
        usd.mint(me.addr, 80 * USD);
        vm.startPrank(me.addr);
        usd.approve(address(cash), 80 * USD);
        cash.wrap(me.addr, 80 * USD);
        TypedValue[] memory v = new TypedValue[](1);
        v[0] = tvUint64(uint64(80 * USD));
        EncryptedInput memory e = encryptValues(v, address(cash), me.addr);
        cash.confidentialTransferAndCall(address(n), e.externalEuint64At(0), e._ip, "");
        vm.stopPrank();
        assertEq(_open(me, REAL).money, 80 * USD);
        vm.expectRevert(Innerfold.OnlyCash.selector);
        n.onConfidentialTransferReceived(me.addr, me.addr, euint64.wrap(0), "");
    }

    // Silent alarm

    function test_the_alarm_hides_the_real_box_for_a_day_and_tells_the_guard() public {
        _fund();
        assertEq(decrypt(n.alarmOf(me.addr), address(n), guard.key), 0, "all quiet");
        uint64 at = uint64(block.timestamp);
        _open(me, FAKE);
        assertEq(decrypt(n.alarmOf(me.addr), address(n), guard.key), at, "the guard knows when");
        Seen memory s = _open(me, REAL);
        assertEq(s.money, 0, "even the real PIN shows an empty box");
        assertEq(s.key, 0);
        assertEq(s.tripped, 0);
        _pay(me, REAL, _crowd(), [uint64(100 * USD), 0, 0, 0]);
        vm.warp(at + 1 days - 1);
        assertEq(_open(me, REAL).money, 0);
        vm.warp(at + 1 days);
        s = _open(me, REAL);
        assertEq(s.money, 49_952 * USD, "all of it is back");
        assertEq(s.tripped, at, "and the owner sees that it happened");
    }

    function test_no_alarm_when_it_is_off() public {
        _fund();
        _open(me, SECOND);
        assertEq(_open(me, REAL).money, 49_952 * USD);
        assertEq(decrypt(n.alarmOf(me.addr), address(n), guard.key), 0);
    }

    function test_the_guard_can_be_changed() public {
        Account memory next = makeAccount("next guard");
        vm.prank(me.addr);
        n.setGuard(next.addr);
        _open(me, FAKE);
        euint64 h = n.alarmOf(me.addr);
        assertEq(decrypt(h, address(n), next.key), block.timestamp);
        vm.expectRevert();
        this.tryRead(h, guard.key);
    }

    // Changing

    function test_change_my_pin() public {
        _fund();
        _arrange(me, REAL, 0, 314159, KEEP, 0);
        assertEq(_open(me, REAL).money, 0, "the old PIN opens nothing");
        assertEq(_open(me, 314159).money, 49_952 * USD);
    }

    function test_set_up_the_second_fake_box() public {
        _fund();
        Seen memory s = _arrange(me, REAL, 2, 777777, 2_000 * USD, 2);
        assertEq(s.money, 47_952 * USD);
        assertEq(s.second, 2_000 * USD);
        assertEq(s.secondMode, 2);
        assertEq(_open(me, 777777).money, 2_000 * USD);
        assertEq(_open(me, REAL).money, 0, "its alarm works too");
    }

    function test_take_money_back_from_the_fake_box() public {
        _fund();
        Seen memory s = _arrange(me, REAL, 1, 0, 0, 0);
        assertEq(s.money, 50_000 * USD);
        assertEq(s.fake, 0);
        s = _arrange(me, REAL, 1, 0, 60_000 * USD, 0);
        assertEq(s.money, 50_000 * USD, "cannot put in more than there is");
    }

    function test_a_fake_pin_cannot_touch_the_other_boxes() public {
        _fund();
        _arrange(me, REAL, 2, 0, 2_000 * USD, 0);
        _arrange(me, FAKE, 1, 666666, 0, 1);
        _arrange(me, FAKE, 2, 666666, 0, 1);
        assertEq(_open(me, 666666).money, 0);
        assertEq(_open(me, SECOND).money, 2_000 * USD);
        vm.warp(block.timestamp + 1 days);
        assertEq(_open(me, REAL).money, 47_952 * USD);
        _open(me, FAKE);
        assertEq(_open(me, REAL).money, 0, "the alarm is still on");
    }

    function test_two_boxes_with_one_pin_never_pay_twice() public {
        _fund();
        _arrange(me, REAL, 1, REAL, KEEP, 0);
        assertEq(_open(me, REAL).money, 49_952 * USD, "only the real box opens");
    }

    // Letters

    function test_a_letter_says_yes_or_no_and_only_to_its_reader() public {
        _fund();
        Account memory bank = makeAccount("bank");
        uint64[4] memory none;
        _call(me, _visitData(me, REAL, _crowd(), none, 40_000 * USD, bank.addr));
        _call(me, _visitData(me, REAL, _crowd(), none, 60_000 * USD, bank.addr));
        Innerfold.Visit[] memory v = n.visitsOf(me.addr, 1, 2);
        assertEq(decrypt(v[0].ask, address(n), bank.key), 40_000 * USD);
        assertTrue(decrypt(v[0].enough, address(n), bank.key));
        assertFalse(decrypt(v[1].enough, address(n), bank.key));
        vm.expectRevert();
        this.tryReadBool(v[0].enough, me.key);
    }

    function tryReadBool(ebool h, uint256 key) external returns (bool) {
        return decrypt(h, address(n), key);
    }

    // Taking out

    function _takeOut(uint32 pin, uint64 amount, address to) internal returns (bytes32 request) {
        TypedValue[] memory v = new TypedValue[](2);
        v[0] = tvUint32(pin);
        v[1] = tvUint64(amount);
        EncryptedInput memory e = encryptValues(v, address(n), me.addr);
        bytes32[3] memory note;
        vm.recordLogs();
        vm.prank(me.addr);
        n.takeOut(e.externalEuint32At(0), e.externalEuint64At(1), e._ip, to, eye.addr, note);
        Vm_Log[] memory logs = _logs();
        for (uint256 i; i < logs.length; ++i) {
            if (logs[i].topics[0] == Innerfold.TakenOut.selector) request = abi.decode(logs[i].data, (bytes32));
        }
    }

    struct Vm_Log {
        bytes32[] topics;
        bytes data;
    }

    function _logs() internal returns (Vm_Log[] memory out) {
        VmLog[] memory l = _recorded();
        out = new Vm_Log[](l.length);
        for (uint256 i; i < l.length; ++i) {
            out[i] = Vm_Log(l[i].topics, l[i].data);
        }
    }

    struct VmLog {
        bytes32[] topics;
        bytes data;
        address emitter;
    }

    function _recorded() internal returns (VmLog[] memory out) {
        bytes memory raw = abi.encode(vm.getRecordedLogs());
        out = abi.decode(raw, (VmLog[]));
    }

    function test_take_money_out_to_a_normal_wallet() public {
        _fund();
        address wallet = makeAddr("normal wallet");
        bytes32 request = _takeOut(REAL, 1_500 * USD, wallet);
        assertEq(_read(me.addr).money, 48_452 * USD);
        assertEq(usd.balanceOf(wallet), 0, "not before the amount is public");
        (uint64 amount, bytes memory proof) = _publicAmount(request);
        assertEq(amount, 1_500 * USD);
        cash.finalizeUnwrap(request, amount, proof);
        assertEq(usd.balanceOf(wallet), 1_500 * USD);
    }

    function _publicAmount(bytes32 request) internal returns (uint64 amount, bytes memory proof) {
        (amount, proof) = decryptPublicWithSignatures(euint64.wrap(request));
    }

    function test_a_thief_takes_out_only_the_fake_money() public {
        _fund();
        bytes32 request = _takeOut(FAKE, 40_000 * USD, others[0]);
        (uint64 amount,) = _publicAmount(request);
        assertEq(amount, 0);
        request = _takeOut(FAKE, 48 * USD, others[0]);
        (amount,) = _publicAmount(request);
        assertEq(amount, 48 * USD);
    }

    // Limits

    function test_fifty_tries_a_day() public {
        for (uint256 i; i < 50; ++i) {
            _open(me, WRONG);
        }
        (,,,,, uint256 left) = n.accountOf(me.addr);
        assertEq(left, 0);
        bytes memory data = _visitData(me, REAL, _crowd(), [uint64(0), 0, 0, 0], 0, address(0xFEED));
        vm.prank(me.addr);
        vm.expectRevert(Innerfold.TooManyTries.selector);
        (bool ok,) = address(n).call(data);
        ok;
        vm.warp(block.timestamp + 1 days);
        _open(me, REAL);
    }

    function test_only_members_can_visit_and_only_once_can_you_join() public {
        Account memory ghost = makeAccount("ghost");
        bytes memory data = _visitData(ghost, 1, _crowd(), [uint64(0), 0, 0, 0], 0, address(0xFEED));
        vm.prank(ghost.addr);
        vm.expectRevert(Innerfold.NoAccount.selector);
        (bool ok,) = address(n).call(data);
        ok;
        vm.expectRevert(Innerfold.AlreadyJoined.selector);
        this.joinAgain();
    }

    function joinAgain() external {
        _join(me, [uint32(1), 2, 3], [0, 0], address(0));
    }

    function test_cost() public {
        _fund();
        for (uint256 i; i < 5; ++i) {
            _add(others[0], uint56(30 * USD), [me.addr, others[1], others[2], address(0xBEEF)], 0);
        }
        resetHCU();
        Seen memory s = _open(me, REAL);
        console.log(
            "busiest visit (5 new payments): gas %s, compute %s of 20000000, longest chain %s of 5000000",
            s.gas,
            lastHCU().transaction,
            lastHCU().maxHandle
        );
        assertLt(lastHCU().transaction, 20_000_000);
        assertLt(lastHCU().maxHandle, 5_000_000);
        resetHCU();
        s = _open(me, REAL);
        console.log(
            "normal visit: gas %s, compute %s, longest chain %s", s.gas, lastHCU().transaction, lastHCU().maxHandle
        );
        resetHCU();
        s = _arrange(me, REAL, 1, 0, 50 * USD, 0);
        console.log("change: gas %s, compute %s, longest chain %s", s.gas, lastHCU().transaction, lastHCU().maxHandle);
        assertLt(lastHCU().maxHandle, 5_000_000);
    }
}
