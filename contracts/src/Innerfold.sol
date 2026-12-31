// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {
    FHE,
    ebool,
    euint8,
    euint32,
    euint64,
    euint128,
    externalEuint8,
    externalEuint32,
    externalEuint64
} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC20} from "@openzeppelin/contracts/interfaces/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC7984Receiver} from "@openzeppelin/confidential-contracts/interfaces/IERC7984Receiver.sol";

/// Subset of an ERC-7984 token that wraps an ERC-20.
interface ICash {
    function underlying() external view returns (address);
    function rate() external view returns (uint256);
    function wrap(address to, uint256 amount) external returns (euint64);
    function unwrap(address from, address to, euint64 amount) external returns (bytes32);
}

/// @title Innerfold
/// @notice Confidential wallet with a real PIN and up to two fake PINs, built on Zama FHEVM.
/// @dev Every account has three slots: real, decoy and second decoy. Each slot has an encrypted PIN and an encrypted
/// balance. Unused slots hold a random PIN, so accounts with and without a fake PIN are indistinguishable. A PIN is
/// compared under encryption and all three slots are read and written on every call.
///
/// Invariants:
/// 1. No revert, branch, event or loop bound depends on an encrypted value.
/// 2. The account's own address is never allowed to decrypt a balance. ACL permissions are permanent, so results are
///    granted to `eye`, a key generated per session and discarded on lock.
/// 3. Unlocking, paying, creating a letter and entering a wrong PIN share one function: `visit`.
/// 4. Every payment lists four recipients. Which one is credited is encrypted.
///
/// No owner, no admin functions, not upgradeable. Not audited.
contract Innerfold is ZamaBscConfig, IERC7984Receiver {
    using SafeERC20 for IERC20;

    uint256 public constant BOXES = 3;
    uint256 public constant SEATS = 4;
    /// Arrivals returned per visit and the maximum number settled per visit.
    uint256 public constant SHOWN = 5;
    /// PIN attempts per account and day.
    uint256 public constant TRIES = 50;
    /// Duration of the silent alarm.
    uint64 public constant QUIET = 1 days;
    /// Payments up to this amount settle into the slot opened next, so small payments cannot be used to test a PIN.
    uint64 public constant SMALL = 20e6;

    ICash public immutable cash;
    IERC20 public immutable dollars;

    struct Account {
        euint32[BOXES] pin;
        euint64[BOXES] money;
        /// Encrypts the private notes of a slot.
        euint128[BOXES] key;
        /// Decoy state: 0 not set up, 1 active, 2 active with silent alarm.
        euint8[BOXES] mode;
        euint64 quietUntil;
        euint64 tripped;
        /// Sum of arrivals beyond SHOWN. Always credited to the real slot.
        euint64 spill;
        address guard;
        uint40 born;
        uint40 day;
        uint16 tries;
        bool spilled;
        uint32 swept;
    }

    /// Incoming payment. `open` is the public amount of a deposit or 0 for a private payment.
    struct Arrival {
        address from;
        uint40 time;
        uint56 open;
        euint64 amount;
        euint8 box;
    }

    enum Kind {
        Visit,
        Arrange,
        TakeOut
    }

    struct Visit {
        uint40 time;
        Kind kind;
        address[SEATS] to;
        bytes32[3] note;
        euint64 ask;
        ebool enough;
    }

    /// Result of the last visit. Readable only by its `eye`.
    struct View {
        uint40 time;
        uint32 first;
        euint64 money;
        euint128 key;
        /// Decoy balances and note keys. Zero unless the real slot is open.
        euint64 fake;
        euint64 second;
        euint128 fakeKey;
        euint128 secondKey;
        euint8 fakeMode;
        euint8 secondMode;
        euint64 tripped;
        euint64[SHOWN] shown;
    }

    struct Session {
        ebool[BOXES] see;
        ebool any;
        euint8 me;
        euint64 money;
        euint128 key;
        euint64 toReal;
    }

    mapping(address => Account) internal _accounts;
    mapping(address => Arrival[]) internal _arrivals;
    mapping(address => Visit[]) private _visits;
    mapping(address => View) private _views;
    address[] public members;

    event Joined(address indexed who);
    event Visited(address indexed who, uint256 indexed index);
    event Added(address indexed from, uint64 amount);
    event TakenOut(address indexed who, address indexed to, bytes32 request);

    error AlreadyJoined();
    error NoAccount();
    error TooManyTries();
    error OnlyCash();
    error WrongCash();
    error NoReader();

    constructor(ICash cash_) {
        if (cash_.rate() != 1) revert WrongCash();
        cash = cash_;
        dollars = IERC20(cash_.underlying());
        dollars.forceApprove(address(cash_), type(uint256).max);
    }

    // Accounts

    /// @notice Creates an account.
    /// @param pins Encrypted PINs. Pass a random value outside the six-digit range for unused slots.
    /// @param modes Initial state of both decoys, see `Account.mode`.
    /// @param guard Address that may decrypt the time of the last alarm. Zero for none.
    function create(
        externalEuint32[BOXES] calldata pins,
        externalEuint8[2] calldata modes,
        bytes calldata proof,
        address guard
    ) external {
        Account storage a = _accounts[msg.sender];
        if (a.born != 0) revert AlreadyJoined();
        a.born = uint40(block.timestamp);
        a.guard = guard;
        for (uint256 i; i < BOXES; ++i) {
            a.pin[i] = FHE.allowThis(FHE.fromExternal(pins[i], proof));
            a.money[i] = FHE.allowThis(FHE.asEuint64(0));
            a.key[i] = FHE.allowThis(FHE.randEuint128());
        }
        a.mode[1] = FHE.allowThis(FHE.fromExternal(modes[0], proof));
        a.mode[2] = FHE.allowThis(FHE.fromExternal(modes[1], proof));
        a.quietUntil = FHE.allowThis(FHE.asEuint64(0));
        a.tripped = FHE.allowThis(FHE.asEuint64(0));
        if (guard != address(0)) FHE.allow(a.tripped, guard);
        members.push(msg.sender);
        emit Joined(msg.sender);
    }

    function setGuard(address guard) external {
        Account storage a = _accounts[msg.sender];
        if (a.born == 0) revert NoAccount();
        a.guard = guard;
        if (guard != address(0)) FHE.allow(a.tripped, guard);
    }

    // Visits

    /// @notice Unlocks a slot, pays, creates a letter or any combination.
    /// @param to Four recipients. All amounts are encrypted and zero when nothing is paid.
    /// @param ask Minimum balance to prove. Zero when no letter is created.
    /// @param reader Address that may decrypt the result for `ask`.
    /// @param note 96 bytes, either an encrypted note or random data.
    function visit(
        address[SEATS] calldata to,
        externalEuint32 pin,
        externalEuint64[SEATS] calldata amounts,
        externalEuint64 ask,
        bytes calldata proof,
        address eye,
        address reader,
        bytes32[3] calldata note
    ) external {
        if (reader == address(0)) revert NoReader();
        Session memory s = _enter(FHE.fromExternal(pin, proof));
        euint64 zero = FHE.asEuint64(0);

        for (uint256 i; i < SEATS; ++i) {
            euint64 amount = FHE.fromExternal(amounts[i], proof);
            euint64 paid = FHE.select(FHE.le(amount, s.money), amount, zero);
            s.money = FHE.sub(s.money, paid);
            _give(to[i], msg.sender, 0, paid);
        }

        euint64 wanted = FHE.fromExternal(ask, proof);
        ebool enough = FHE.le(wanted, s.money);
        _show(wanted, reader);
        FHE.allow(FHE.allowThis(enough), reader);

        _leave(s, eye);
        _record(Kind.Visit, to, note, wanted, enough);
    }

    /// @notice Updates a slot.
    /// @param step Target relative to the open slot: 0 itself, 1 decoy, 2 second decoy. Decoys can only target themselves.
    /// @param newPin 0 keeps the current PIN.
    /// @param amount Target balance of the decoy. type(uint64).max keeps it.
    /// @param mode New decoy state. 0 keeps it.
    function arrange(
        externalEuint32 pin,
        externalEuint8 step,
        externalEuint32 newPin,
        externalEuint64 amount,
        externalEuint8 mode,
        bytes calldata proof,
        address eye,
        bytes32[3] calldata note
    ) external {
        Session memory s = _enter(FHE.fromExternal(pin, proof));
        Account storage a = _accounts[msg.sender];

        ebool[BOXES] memory target;
        ebool one;
        ebool two;
        {
            euint8 which = FHE.fromExternal(step, proof);
            ebool self = FHE.eq(which, 0);
            one = FHE.and(s.see[0], FHE.eq(which, 1));
            two = FHE.and(s.see[0], FHE.eq(which, 2));
            target[0] = FHE.and(s.see[0], self);
            target[1] = FHE.or(FHE.and(s.see[1], self), one);
            target[2] = FHE.or(FHE.and(s.see[2], self), two);
        }
        {
            euint32 next = FHE.fromExternal(newPin, proof);
            ebool change = FHE.ne(next, 0);
            for (uint256 i; i < BOXES; ++i) {
                a.pin[i] = FHE.allowThis(FHE.select(FHE.and(target[i], change), next, a.pin[i]));
            }
        }
        {
            euint64 want = FHE.fromExternal(amount, proof);
            euint64 there = FHE.select(one, a.money[1], FHE.select(two, a.money[2], FHE.asEuint64(0)));
            euint64 all = FHE.add(s.money, there);
            ebool ok = FHE.and(FHE.le(want, all), FHE.or(one, two));
            s.money = FHE.select(ok, FHE.sub(all, want), s.money);
            a.money[1] = FHE.select(FHE.and(ok, one), want, a.money[1]);
            a.money[2] = FHE.select(FHE.and(ok, two), want, a.money[2]);
        }
        {
            euint8 set = FHE.fromExternal(mode, proof);
            ebool change = FHE.ne(set, 0);
            a.mode[1] = FHE.allowThis(FHE.select(FHE.and(one, change), set, a.mode[1]));
            a.mode[2] = FHE.allowThis(FHE.select(FHE.and(two, change), set, a.mode[2]));
        }

        _leave(s, eye);
        address[SEATS] memory nobody;
        _record(Kind.Arrange, nobody, note, euint64.wrap(0), ebool.wrap(0));
    }

    /// @notice Withdraws to a public address. The amount becomes public when the token pays out.
    /// @dev Anyone can finalize the payout with `finalizeUnwrap` on the token.
    function takeOut(
        externalEuint32 pin,
        externalEuint64 amount,
        bytes calldata proof,
        address to,
        address eye,
        bytes32[3] calldata note
    ) external {
        Session memory s = _enter(FHE.fromExternal(pin, proof));
        euint64 want = FHE.fromExternal(amount, proof);
        euint64 out = FHE.select(FHE.le(want, s.money), want, FHE.asEuint64(0));
        s.money = FHE.sub(s.money, out);
        _leave(s, eye);
        address[SEATS] memory seats;
        seats[0] = to;
        _record(Kind.TakeOut, seats, note, euint64.wrap(0), ebool.wrap(0));

        FHE.allowTransient(out, address(cash));
        emit TakenOut(msg.sender, to, cash.unwrap(address(this), to, out));
    }

    // Deposits

    /// @notice Deposits from a public wallet. The amount is public, the credited recipient is not.
    /// @param seat Encrypted index into `to`. Values above 3 select the first entry.
    function add(uint56 amount, address[SEATS] calldata to, externalEuint8 seat, bytes calldata proof) external {
        dollars.safeTransferFrom(msg.sender, address(this), amount);
        cash.wrap(address(this), amount);

        euint8 which = FHE.fromExternal(seat, proof);
        euint64 whole = FHE.asEuint64(amount);
        euint64 zero = FHE.asEuint64(0);
        ebool other = FHE.asEbool(false);
        for (uint256 i = 1; i < SEATS; ++i) {
            ebool here = FHE.eq(which, uint8(i));
            other = FHE.or(other, here);
            _give(to[i], msg.sender, amount, FHE.select(here, whole, zero));
        }
        _give(to[0], msg.sender, amount, FHE.select(other, zero, whole));
        emit Added(msg.sender, amount);
    }

    /// @notice ERC-7984 receiver hook. `data` may contain the recipient address.
    function onConfidentialTransferReceived(address, address from, euint64 amount, bytes calldata data)
        external
        returns (ebool)
    {
        if (msg.sender != address(cash)) revert OnlyCash();
        _give(data.length == 20 ? address(bytes20(data)) : from, from, 0, amount);
        return FHE.allowTransient(FHE.asEbool(true), msg.sender);
    }

    // Views

    function accountOf(address who)
        external
        view
        returns (uint40 born, address guard, uint256 visits, uint256 arrivals, uint256 waiting, uint256 triesLeft)
    {
        Account storage a = _accounts[who];
        uint256 used = a.day == uint40(block.timestamp / 1 days) ? a.tries : 0;
        return
            (a.born, a.guard, _visits[who].length, _arrivals[who].length, _arrivals[who].length - a.swept, TRIES - used);
    }

    function viewOf(address who) external view returns (View memory) {
        return _views[who];
    }

    /// @notice Encrypted time of the last alarm. Readable by the guard.
    function alarmOf(address who) external view returns (euint64) {
        return _accounts[who].tripped;
    }

    function visitsOf(address who, uint256 from, uint256 count) external view returns (Visit[] memory out) {
        Visit[] storage all = _visits[who];
        uint256 end = from + count > all.length ? all.length : from + count;
        if (from >= end) return out;
        out = new Visit[](end - from);
        for (uint256 i = from; i < end; ++i) {
            out[i - from] = all[i];
        }
    }

    function arrivalsOf(address who, uint256 from, uint256 count) external view returns (Arrival[] memory out) {
        Arrival[] storage all = _arrivals[who];
        uint256 end = from + count > all.length ? all.length : from + count;
        if (from >= end) return out;
        out = new Arrival[](end - from);
        for (uint256 i = from; i < end; ++i) {
            out[i - from] = all[i];
        }
    }

    function membersOf(uint256 from, uint256 count) external view returns (address[] memory out) {
        uint256 end = from + count > members.length ? members.length : from + count;
        if (from >= end) return out;
        out = new address[](end - from);
        for (uint256 i = from; i < end; ++i) {
            out[i - from] = members[i];
        }
    }

    function memberCount() external view returns (uint256) {
        return members.length;
    }

    // Internal

    /// @dev Selects the slot that matches `pin` and settles pending arrivals.
    function _enter(euint32 pin) private returns (Session memory s) {
        Account storage a = _accounts[msg.sender];
        if (a.born == 0) revert NoAccount();
        uint40 today = uint40(block.timestamp / 1 days);
        if (a.day != today) {
            a.day = today;
            a.tries = 0;
        }
        if (++a.tries > TRIES) revert TooManyTries();

        // At most one slot opens, even if two slots share a PIN. The real slot has priority.
        ebool first = FHE.eq(pin, a.pin[0]);
        s.see[1] = FHE.and(FHE.eq(pin, a.pin[1]), FHE.not(first));
        s.see[2] = FHE.and(FHE.eq(pin, a.pin[2]), FHE.not(FHE.or(first, s.see[1])));

        // An active alarm hides the real slot from the real PIN as well.
        s.see[0] = FHE.and(first, FHE.le(a.quietUntil, uint64(block.timestamp)));
        ebool trip = FHE.or(FHE.and(s.see[1], FHE.eq(a.mode[1], 2)), FHE.and(s.see[2], FHE.eq(a.mode[2], 2)));
        a.quietUntil = FHE.allowThis(FHE.select(trip, FHE.asEuint64(uint64(block.timestamp) + QUIET), a.quietUntil));
        a.tripped = FHE.allowThis(FHE.select(trip, FHE.asEuint64(uint64(block.timestamp)), a.tripped));
        if (a.guard != address(0)) FHE.allow(a.tripped, a.guard);

        s.any = FHE.or(s.see[0], FHE.or(s.see[1], s.see[2]));
        euint64 zero = FHE.asEuint64(0);
        s.me = FHE.asEuint8(type(uint8).max);
        s.money = zero;
        s.key = FHE.asEuint128(0);
        for (uint256 i; i < BOXES; ++i) {
            s.me = FHE.select(s.see[i], FHE.asEuint8(uint8(i)), s.me);
            s.money = FHE.select(s.see[i], a.money[i], s.money);
            s.key = FHE.select(s.see[i], a.key[i], s.key);
        }

        s.toReal = zero;
        if (a.spilled) {
            euint64 mine = FHE.select(s.see[0], a.spill, zero);
            s.money = FHE.add(s.money, mine);
            s.toReal = FHE.sub(a.spill, mine);
            a.spilled = false;
            a.spill = euint64.wrap(0);
        }
        Arrival[] storage all = _arrivals[msg.sender];
        uint256 end = all.length;
        for (uint256 i = a.swept; i < end; ++i) {
            Arrival storage x = all[i];
            ebool small = FHE.le(x.amount, SMALL);
            x.box = FHE.allowThis(FHE.select(FHE.and(small, s.any), s.me, FHE.asEuint8(0)));
            euint64 mine = FHE.select(FHE.eq(x.box, s.me), x.amount, zero);
            s.money = FHE.add(s.money, mine);
            s.toReal = FHE.add(s.toReal, FHE.sub(x.amount, mine));
        }
        a.swept = uint32(end);
    }

    /// @dev Writes all slots and grants the result to `eye`.
    function _leave(Session memory s, address eye) private {
        if (eye == address(0)) revert NoReader();
        Account storage a = _accounts[msg.sender];
        for (uint256 i; i < BOXES; ++i) {
            euint64 rest = i == 0 ? FHE.add(a.money[0], s.toReal) : a.money[i];
            a.money[i] = FHE.allowThis(FHE.select(s.see[i], s.money, rest));
        }

        euint64 zero = FHE.asEuint64(0);
        View storage v = _views[msg.sender];
        v.time = uint40(block.timestamp);
        v.money = _show(s.money, eye);
        v.key = _show(s.key, eye);
        v.fake = _show(FHE.select(s.see[0], a.money[1], zero), eye);
        v.second = _show(FHE.select(s.see[0], a.money[2], zero), eye);
        euint128 noKey = FHE.asEuint128(0);
        v.fakeKey = _show(FHE.select(s.see[0], a.key[1], noKey), eye);
        v.secondKey = _show(FHE.select(s.see[0], a.key[2], noKey), eye);
        euint8 none = FHE.asEuint8(0);
        v.fakeMode = _show(FHE.select(s.see[0], a.mode[1], none), eye);
        v.secondMode = _show(FHE.select(s.see[0], a.mode[2], none), eye);
        v.tripped = _show(FHE.select(s.see[0], a.tripped, zero), eye);

        Arrival[] storage all = _arrivals[msg.sender];
        uint256 end = a.swept;
        uint256 from = end > SHOWN ? end - SHOWN : 0;
        v.first = uint32(from);
        for (uint256 i = from; i < end; ++i) {
            Arrival storage x = all[i];
            v.shown[i - from] = _show(FHE.select(FHE.eq(x.box, s.me), x.amount, zero), eye);
        }
    }

    /// @dev Grants `eye` and this contract access. The KMS requires both.
    function _show(euint64 x, address eye) private returns (euint64) {
        return FHE.allow(FHE.allowThis(x), eye);
    }

    function _show(euint8 x, address eye) private returns (euint8) {
        return FHE.allow(FHE.allowThis(x), eye);
    }

    function _show(euint128 x, address eye) private returns (euint128) {
        return FHE.allow(FHE.allowThis(x), eye);
    }

    function _record(Kind kind, address[SEATS] memory to, bytes32[3] calldata note, euint64 ask, ebool enough) private {
        Visit storage v = _visits[msg.sender].push();
        v.time = uint40(block.timestamp);
        v.kind = kind;
        v.to = to;
        v.note = note;
        v.ask = ask;
        v.enough = enough;
        emit Visited(msg.sender, _visits[msg.sender].length - 1);
    }

    /// @dev Queues an incoming payment. The recipient does not need an account.
    function _give(address to, address from, uint56 open, euint64 amount) private {
        Account storage a = _accounts[to];
        if (_arrivals[to].length - a.swept == SHOWN) {
            // Bounds the work per visit and prevents spam from hiding real payments.
            a.spill = FHE.allowThis(a.spilled ? FHE.add(a.spill, amount) : amount);
            a.spilled = true;
            return;
        }
        Arrival storage x = _arrivals[to].push();
        x.from = from;
        x.time = uint40(block.timestamp);
        x.open = open;
        x.amount = FHE.allowThis(amount);
    }
}
