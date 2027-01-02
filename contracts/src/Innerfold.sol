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
/// 5. Money leaves the real slot only within its encrypted daily limit. Raising the limit takes `LIMIT_WAIT`.
/// 6. A forgotten PIN can be replaced after `PIN_WAIT`, unless the current PIN is entered before that.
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

    /// Time until a higher daily limit applies. Lower limits apply at once.
    uint64 public constant LIMIT_WAIT = 3 days;
    /// Time until a PIN requested without the current PIN applies.
    uint40 public constant PIN_WAIT = 7 days;
    /// As `limit`: no limit. As `limitAt`: no change is waiting.
    uint64 public constant NEVER = type(uint64).max;
    /// Keeps the current limit in `arrange`.
    uint64 public constant KEEP_LIMIT = type(uint64).max - 1;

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
        /// Daily limit of the real slot, the amount used today and a requested higher limit with its start time.
        euint64 limit;
        euint64 spent;
        euint64 nextLimit;
        euint64 limitAt;
        /// PIN requested with `recover`. `freshOk` turns false when the current PIN is entered before `freshAt`.
        euint32 fresh;
        ebool freshOk;
        uint40 freshAt;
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
        /// Daily limit of the real slot. Zero unless the real slot is open.
        euint64 limit;
        euint64 spent;
        euint64 nextLimit;
        euint64 limitAt;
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
    event PinRequested(address indexed who, uint40 appliesAt);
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
    /// @param limit Daily limit of the real slot. `NEVER` for none.
    /// @param guard Address that may decrypt the time of the last alarm. Zero for none.
    function create(
        externalEuint32[BOXES] calldata pins,
        externalEuint8[2] calldata modes,
        externalEuint64 limit,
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
        a.limit = FHE.allowThis(FHE.fromExternal(limit, proof));
        a.spent = FHE.allowThis(FHE.asEuint64(0));
        a.nextLimit = FHE.allowThis(FHE.asEuint64(0));
        a.limitAt = FHE.allowThis(FHE.asEuint64(NEVER));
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

    /// @notice Requests a new PIN for the real slot without the current one. Applies after `PIN_WAIT`.
    /// @dev Also cancels a waiting limit increase, so the wallet owner can always stop one.
    function recover(externalEuint32 pin, bytes calldata proof) external {
        Account storage a = _accounts[msg.sender];
        if (a.born == 0) revert NoAccount();
        a.fresh = FHE.allowThis(FHE.fromExternal(pin, proof));
        a.freshOk = FHE.allowThis(FHE.asEbool(true));
        a.freshAt = uint40(block.timestamp) + PIN_WAIT;
        a.limitAt = FHE.allowThis(FHE.asEuint64(NEVER));
        emit PinRequested(msg.sender, a.freshAt);
    }

    // Visits

    /// @notice Unlocks a slot, pays, creates a letter or any combination.
    /// @param to Four recipients. At most one is paid.
    /// @param seat Encrypted index into `to`. Values above 3 select the first entry.
    /// @param amount Encrypted amount. Zero when nothing is paid.
    /// @param ask Minimum balance to prove. Zero when no letter is created.
    /// @param reader Address that may decrypt the result for `ask`.
    /// @param note 96 bytes, either an encrypted note or random data.
    function visit(
        address[SEATS] calldata to,
        externalEuint32 pin,
        externalEuint8 seat,
        externalEuint64 amount,
        externalEuint64 ask,
        bytes calldata proof,
        address eye,
        address reader,
        bytes32[3] calldata note
    ) external {
        if (reader == address(0)) revert NoReader();
        Session memory s = _enter(FHE.fromExternal(pin, proof));
        euint64 paid = _spend(s, FHE.fromExternal(amount, proof));
        _deal(to, msg.sender, 0, FHE.fromExternal(seat, proof), paid);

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
    /// @param amounts Target balance of the decoy, type(uint64).max keeps it, and new daily limit of the real slot.
    /// `KEEP_LIMIT` keeps the limit, the current limit cancels an increase.
    /// @param mode New decoy state. 0 keeps it.
    function arrange(
        externalEuint32 pin,
        externalEuint8 step,
        externalEuint32 newPin,
        externalEuint64[2] calldata amounts,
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
            // Money moved to a decoy counts as spent. Otherwise a decoy would be a way around the limit.
            euint64 want = FHE.fromExternal(amounts[0], proof);
            euint64 there = FHE.select(one, a.money[1], FHE.select(two, a.money[2], FHE.asEuint64(0)));
            euint64 all = FHE.add(s.money, there);
            euint64 more = FHE.select(FHE.gt(want, there), FHE.sub(want, there), FHE.asEuint64(0));
            euint64 used = FHE.add(a.spent, more);
            ebool ok = FHE.and(FHE.and(FHE.le(want, all), FHE.le(used, a.limit)), FHE.or(one, two));
            a.spent = FHE.allowThis(FHE.select(ok, used, a.spent));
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
        _setLimit(a, target[0], FHE.fromExternal(amounts[1], proof));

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
        euint64 out = _spend(s, FHE.fromExternal(amount, proof));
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

        _deal(to, msg.sender, amount, FHE.fromExternal(seat, proof), FHE.asEuint64(amount));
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

    /// @notice Time a requested PIN applies, or 0. Public, because the request is public as well.
    function pinRequestOf(address who) external view returns (uint40) {
        return _accounts[who].freshAt;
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
            a.spent = FHE.allowThis(FHE.asEuint64(0));
        }
        if (++a.tries > TRIES) revert TooManyTries();

        if (a.freshAt != 0 && block.timestamp >= a.freshAt) {
            a.pin[0] = FHE.allowThis(FHE.select(a.freshOk, a.fresh, a.pin[0]));
            a.freshAt = 0;
        }
        {
            ebool due = FHE.le(a.limitAt, uint64(block.timestamp));
            a.limit = FHE.allowThis(FHE.select(due, a.nextLimit, a.limit));
            a.limitAt = FHE.allowThis(FHE.select(due, FHE.asEuint64(NEVER), a.limitAt));
        }

        // At most one slot opens, even if two slots share a PIN. The real slot has priority.
        ebool first = FHE.eq(pin, a.pin[0]);
        // The current PIN proves that the request for a new one did not come from its owner.
        if (a.freshAt != 0) a.freshOk = FHE.allowThis(FHE.and(a.freshOk, FHE.not(first)));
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

        _settle(a, s);
    }

    /// @dev Credits pending arrivals. Small ones go to the open slot, all others to the real slot.
    function _settle(Account storage a, Session memory s) private {
        euint64 zero = FHE.asEuint64(0);
        // Sums are built as trees, so the coprocessor can work on them in parallel.
        Arrival[] storage all = _arrivals[msg.sender];
        uint256 end = all.length;
        uint256 count = end - a.swept;
        euint64[] memory whole = new euint64[](count + (a.spilled ? 1 : 0));
        euint64[] memory mine = new euint64[](whole.length);
        for (uint256 i; i < count; ++i) {
            Arrival storage x = all[a.swept + i];
            ebool here = FHE.and(FHE.le(x.amount, SMALL), s.any);
            x.box = FHE.allowThis(FHE.select(here, s.me, FHE.asEuint8(0)));
            whole[i] = x.amount;
            mine[i] = FHE.select(FHE.or(here, s.see[0]), x.amount, zero);
        }
        if (a.spilled) {
            whole[count] = a.spill;
            mine[count] = FHE.select(s.see[0], a.spill, zero);
            a.spilled = false;
            a.spill = euint64.wrap(0);
        }
        if (whole.length == 0) {
            s.toReal = zero;
        } else {
            euint64 got = _sum(mine);
            s.money = FHE.add(s.money, got);
            s.toReal = FHE.sub(_sum(whole), got);
        }
        a.swept = uint32(end);
    }

    /// @dev Takes `want` out of the open slot, or nothing if the balance or the daily limit is too low.
    function _spend(Session memory s, euint64 want) private returns (euint64 paid) {
        Account storage a = _accounts[msg.sender];
        euint64 used = FHE.add(a.spent, want);
        ebool free = FHE.or(FHE.not(s.see[0]), FHE.le(used, a.limit));
        ebool ok = FHE.and(FHE.le(want, s.money), free);
        paid = FHE.select(ok, want, FHE.asEuint64(0));
        s.money = FHE.sub(s.money, paid);
        a.spent = FHE.allowThis(FHE.select(FHE.and(ok, s.see[0]), used, a.spent));
    }

    /// @dev Lower limits apply at once and cancel an increase. Higher ones start to wait, also if one was waiting.
    function _setLimit(Account storage a, ebool real, euint64 want) private {
        ebool set = FHE.and(real, FHE.ne(want, KEEP_LIMIT));
        ebool lower = FHE.le(want, a.limit);
        ebool now_ = FHE.and(set, lower);
        ebool later = FHE.and(set, FHE.not(lower));
        euint64 at = FHE.select(later, FHE.asEuint64(uint64(block.timestamp) + LIMIT_WAIT), a.limitAt);
        a.limit = FHE.allowThis(FHE.select(now_, want, a.limit));
        a.nextLimit = FHE.allowThis(FHE.select(later, want, a.nextLimit));
        a.limitAt = FHE.allowThis(FHE.select(now_, FHE.asEuint64(NEVER), at));
    }

    /// @dev Credits `amount` to the recipient selected by `seat` and zero to the other three.
    function _deal(address[SEATS] calldata to, address from, uint56 open, euint8 seat, euint64 amount) private {
        euint64 zero = FHE.asEuint64(0);
        ebool other = FHE.asEbool(false);
        for (uint256 i = 1; i < SEATS; ++i) {
            ebool here = FHE.eq(seat, uint8(i));
            other = FHE.or(other, here);
            _give(to[i], from, open, FHE.select(here, amount, zero));
        }
        _give(to[0], from, open, FHE.select(other, zero, amount));
    }

    function _sum(euint64[] memory x) private returns (euint64) {
        uint256 n = x.length;
        while (n > 1) {
            uint256 half = n / 2;
            for (uint256 i; i < half; ++i) {
                x[i] = FHE.add(x[2 * i], x[2 * i + 1]);
            }
            if (n % 2 == 1) x[half] = x[n - 1];
            n = half + n % 2;
        }
        return x[0];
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
        v.limit = _show(FHE.select(s.see[0], a.limit, zero), eye);
        v.spent = _show(FHE.select(s.see[0], a.spent, zero), eye);
        v.nextLimit = _show(FHE.select(s.see[0], a.nextLimit, zero), eye);
        v.limitAt = _show(FHE.select(s.see[0], a.limitAt, zero), eye);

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
