// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";
import {EncryptedInput} from "@fhevm/forge/LibEncryptedInput.sol";
import {TypedValue} from "@fhevm/forge/TypedValue.sol";
import {euint64} from "@fhevm/solidity/lib/FHE.sol";
import {Innerfold, ICash} from "../src/Innerfold.sol";
import {Cash, Dollars} from "./mocks/Cash.sol";

/// Shared setup and helpers.
abstract contract Kit is TestFhevm {
    Innerfold n;
    Dollars usd;
    Cash cash;
    Account me;
    Account eye;
    Account guard;
    address[3] others;

    uint32 constant REAL = 258013;
    uint32 constant FAKE = 111111;
    uint32 constant SECOND = 222222;
    uint32 constant WRONG = 904417;
    uint64 constant KEEP = type(uint64).max;
    uint64 constant USD = 1e6;

    struct Seen {
        uint64 money;
        uint64 fake;
        uint64 second;
        uint64 tripped;
        uint8 fakeMode;
        uint8 secondMode;
        uint128 key;
        uint64 limit;
        uint64 spent;
        uint64 nextLimit;
        uint64 limitAt;
        uint64[5] shown;
        uint256 gas;
        uint256 logs;
    }

    function setUp() public virtual override {
        super.setUp();
        vm.warp(1_798_000_000);
        usd = new Dollars();
        cash = new Cash(usd);
        n = new Innerfold(ICash(address(cash)));
        me = makeAccount("me");
        eye = makeAccount("eye");
        guard = makeAccount("guard");
        others = [makeAddr("ana"), makeAddr("ben"), makeAddr("cy")];
        _join(me, [REAL, FAKE, SECOND], [2, 1], guard.addr);
    }

    // Helpers

    function _join(Account memory who, uint32[3] memory pins, uint8[2] memory modes, address watch) internal {
        _join(who, pins, modes, watch, type(uint64).max);
    }

    function _join(Account memory who, uint32[3] memory pins, uint8[2] memory modes, address watch, uint64 limit)
        internal
    {
        TypedValue[] memory v = new TypedValue[](6);
        for (uint256 i; i < 3; ++i) {
            v[i] = tvUint32(pins[i]);
        }
        v[3] = tvUint8(modes[0]);
        v[4] = tvUint8(modes[1]);
        v[5] = tvUint64(limit);
        EncryptedInput memory e = encryptValues(v, address(n), who.addr);
        vm.prank(who.addr);
        n.create(
            [e.externalEuint32At(0), e.externalEuint32At(1), e.externalEuint32At(2)],
            [e.externalEuint8At(3), e.externalEuint8At(4)],
            e.externalEuint64At(5),
            e._ip,
            watch
        );
    }

    function _call(Account memory who, bytes memory data) internal returns (uint256 used, uint256 logs) {
        /* Calldata costs 4 gas per zero byte and 16 per other byte. Normalize for comparison. */
        uint256 zeros;
        for (uint256 k; k < data.length; ++k) {
            if (data[k] == 0) ++zeros;
        }
        vm.recordLogs();
        vm.prank(who.addr);
        uint256 before = gasleft();
        (bool ok, bytes memory why) = address(n).call(data);
        used = before - gasleft() + 12 * zeros;
        if (!ok) {
            assembly { revert(add(why, 32), mload(why)) }
        }
        logs = vm.getRecordedLogs().length;
    }

    function _read(address who) internal returns (Seen memory s) {
        Innerfold.View memory v = n.viewOf(who);
        s.money = decrypt(v.money, address(n), eye.key);
        s.key = decrypt(v.key, address(n), eye.key);
        s.fake = decrypt(v.fake, address(n), eye.key);
        s.second = decrypt(v.second, address(n), eye.key);
        s.tripped = decrypt(v.tripped, address(n), eye.key);
        s.limit = decrypt(v.limit, address(n), eye.key);
        s.spent = decrypt(v.spent, address(n), eye.key);
        s.nextLimit = decrypt(v.nextLimit, address(n), eye.key);
        s.limitAt = decrypt(v.limitAt, address(n), eye.key);
        s.fakeMode = decrypt(v.fakeMode, address(n), eye.key);
        s.secondMode = decrypt(v.secondMode, address(n), eye.key);
        for (uint256 i; i < 5; ++i) {
            if (euint64.unwrap(v.shown[i]) != 0) s.shown[i] = decrypt(v.shown[i], address(n), eye.key);
        }
    }

    function _visitData(
        Account memory who,
        uint32 pin,
        address[4] memory to,
        uint64[4] memory pay,
        uint64 ask,
        address reader
    ) internal returns (bytes memory) {
        uint8 seat;
        for (uint8 i; i < 4; ++i) {
            if (pay[i] != 0) seat = i;
        }
        TypedValue[] memory v = new TypedValue[](4);
        v[0] = tvUint32(pin);
        v[1] = tvUint8(seat);
        v[2] = tvUint64(pay[seat]);
        v[3] = tvUint64(ask);
        EncryptedInput memory e = encryptValues(v, address(n), who.addr);
        bytes32[3] memory note = [keccak256("a"), keccak256("b"), keccak256("c")];
        return abi.encodeCall(
            n.visit,
            (
                to,
                e.externalEuint32At(0),
                e.externalEuint8At(1),
                e.externalEuint64At(2),
                e.externalEuint64At(3),
                e._ip,
                eye.addr,
                reader,
                note
            )
        );
    }

    function _crowd() internal view returns (address[4] memory) {
        return [others[0], others[1], others[2], address(0xBEEF)];
    }

    function _open(Account memory who, uint32 pin) internal returns (Seen memory s) {
        uint64[4] memory none;
        return _pay(who, pin, _crowd(), none);
    }

    function _pay(Account memory who, uint32 pin, address[4] memory to, uint64[4] memory pay)
        internal
        returns (Seen memory s)
    {
        (uint256 g, uint256 l) = _call(who, _visitData(who, pin, to, pay, 0, address(0xFEED)));
        s = _read(who.addr);
        s.gas = g;
        s.logs = l;
    }

    function _add(address from, uint56 amount, address[4] memory to, uint8 seat) internal {
        usd.mint(from, amount);
        EncryptedInput memory e = encryptUint8Input(seat, from);
        vm.startPrank(from);
        usd.approve(address(n), amount);
        n.add(amount, to, e.externalEuint8At(0), e._ip);
        vm.stopPrank();
    }

    function encryptUint8Input(uint8 value, address from) internal returns (EncryptedInput memory) {
        TypedValue[] memory v = new TypedValue[](1);
        v[0] = tvUint8(value);
        return encryptValues(v, address(n), from);
    }

    function _arrange(Account memory who, uint32 pin, uint8 step, uint32 newPin, uint64 amount, uint8 alarm)
        internal
        returns (Seen memory s)
    {
        return _arrange(who, pin, step, newPin, amount, alarm, type(uint64).max - 1);
    }

    function _limit(Account memory who, uint32 pin, uint64 limit) internal returns (Seen memory) {
        return _arrange(who, pin, 0, 0, KEEP, 0, limit);
    }

    function _recover(Account memory who, uint32 pin) internal {
        TypedValue[] memory v = new TypedValue[](1);
        v[0] = tvUint32(pin);
        EncryptedInput memory e = encryptValues(v, address(n), who.addr);
        vm.prank(who.addr);
        n.recover(e.externalEuint32At(0), e._ip);
    }

    function _arrange(
        Account memory who,
        uint32 pin,
        uint8 step,
        uint32 newPin,
        uint64 amount,
        uint8 alarm,
        uint64 limit
    ) internal returns (Seen memory s) {
        TypedValue[] memory v = new TypedValue[](6);
        v[0] = tvUint32(pin);
        v[1] = tvUint8(step);
        v[2] = tvUint32(newPin);
        v[3] = tvUint64(amount);
        v[4] = tvUint8(alarm);
        v[5] = tvUint64(limit);
        EncryptedInput memory e = encryptValues(v, address(n), who.addr);
        bytes32[3] memory note;
        (uint256 g, uint256 l) = _call(
            who,
            abi.encodeCall(
                n.arrange,
                (
                    e.externalEuint32At(0),
                    e.externalEuint8At(1),
                    e.externalEuint32At(2),
                    [e.externalEuint64At(3), e.externalEuint64At(5)],
                    e.externalEuint8At(4),
                    e._ip,
                    eye.addr,
                    note
                )
            )
        );
        s = _read(who.addr);
        s.gas = g;
        s.logs = l;
    }

    /// Deposits 50,000 and moves 48 to the decoy.
    function _fund() internal {
        _add(me.addr, uint56(50_000 * USD), [me.addr, others[0], others[1], others[2]], 0);
        _arrange(me, REAL, 1, 0, 48 * USD, 0);
    }
}
