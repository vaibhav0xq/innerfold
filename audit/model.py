"""Plaintext model of Innerfold.sol.

Written from the contract, independent of web/src/core/rules.ts. Every call returns what the open slot can decrypt
(`View`) and what everybody can read on-chain (`Trace`).
"""

from __future__ import annotations

from dataclasses import dataclass, field

SLOTS = 3
SEATS = 4
SHOWN = 5
TRIES = 50
DAY = 86_400
SMALL = 20_000_000
KEEP = 2**64 - 1
CLOSED = 255
LIMIT_WAIT = 3 * DAY
PIN_WAIT = 7 * DAY
NEVER = 2**64 - 1
KEEP_LIMIT = NEVER - 1


class Reverted(Exception):
    """The transaction would revert."""


@dataclass
class Arrival:
    sender: str
    public_amount: int
    amount: int
    slot: int = 0


@dataclass
class Account:
    pins: list[int]
    modes: list[int]
    balances: list[int] = field(default_factory=lambda: [0] * SLOTS)
    quiet_until: int = 0
    tripped: int = 0
    day: int = -1
    tries: int = 0
    limit: int = NEVER
    spent: int = 0
    next_limit: int = 0
    limit_at: int = NEVER
    fresh_pin: int = 0
    fresh_ok: bool = False
    fresh_at: int = 0


@dataclass
class Inbox:
    """Payments to an address. Exists before the address has an account."""

    arrivals: list[Arrival] = field(default_factory=list)
    settled: int = 0
    spill: int = 0
    spilled: bool = False


@dataclass(frozen=True)
class View:
    open: bool
    balance: int
    decoy: int
    second: int
    decoy_mode: int
    second_mode: int
    tripped: int
    limit: int
    spent: int
    next_limit: int
    limit_at: int
    first: int
    shown: tuple[int, ...]


@dataclass(frozen=True)
class Trace:
    """Public side of a call. Must not depend on any secret."""

    kind: str
    sender: str
    listed: tuple[str, ...]
    settled: int
    had_spill: bool
    shown: int
    tries: int
    pin_request: int


class Innerfold:
    def __init__(self) -> None:
        self.now = 0
        self.accounts: dict[str, Account] = {}
        self.inboxes: dict[str, Inbox] = {}
        self.deposited = 0
        self.withdrawn = 0

    def create(self, who: str, pins: list[int], modes: tuple[int, int], limit: int = NEVER) -> None:
        if who in self.accounts:
            raise Reverted("AlreadyJoined")
        self.accounts[who] = Account(list(pins), [0, *modes], limit=limit)

    def recover(self, who: str, pin: int) -> None:
        account = self.accounts.get(who)
        if account is None:
            raise Reverted("NoAccount")
        account.fresh_pin, account.fresh_ok = pin, True
        account.fresh_at = self.now + PIN_WAIT
        account.limit_at = NEVER

    def visit(
        self, who: str, pin: int, to: list[str], seat: int = 0, amount: int = 0, ask: int = 0
    ) -> tuple[View, Trace, bool]:
        slot, balance, to_real, trace = self._enter(who, pin, "visit", tuple(to))
        paid = self._spend(who, slot, balance, amount)
        balance -= paid
        self._deal(to, who, 0, seat, paid)
        enough = ask <= balance
        return self._leave(who, slot, balance, to_real), trace, enough

    def arrange(
        self,
        who: str,
        pin: int,
        step: int,
        new_pin: int = 0,
        amount: int = KEEP,
        mode: int = 0,
        limit: int = KEEP_LIMIT,
    ) -> tuple[View, Trace]:
        slot, balance, to_real, trace = self._enter(who, pin, "arrange", ())
        account = self.accounts[who]
        target = None
        if slot != CLOSED and step == 0:
            target = slot
        elif slot == 0 and step in (1, 2):
            target = step
        if target is not None and new_pin:
            account.pins[target] = new_pin
        if target is not None and slot == 0 and target > 0:
            held = account.balances[target]
            total = balance + held
            used = account.spent + max(0, amount - held)
            if amount <= total and used <= account.limit:
                account.spent = used
                balance = total - amount
                account.balances[target] = amount
            if mode:
                account.modes[target] = mode
        if target == 0 and limit != KEEP_LIMIT:
            if limit <= account.limit:
                account.limit, account.limit_at = limit, NEVER
            else:
                account.next_limit, account.limit_at = limit, self.now + LIMIT_WAIT
        return self._leave(who, slot, balance, to_real), trace

    def take_out(self, who: str, pin: int, amount: int, to: str) -> tuple[View, Trace, int]:
        slot, balance, to_real, trace = self._enter(who, pin, "take_out", (to,))
        out = self._spend(who, slot, balance, amount)
        self.withdrawn += out
        return self._leave(who, slot, balance - out, to_real), trace, out

    def add(self, sender: str, amount: int, to: list[str], seat: int) -> None:
        self.deposited += amount
        self._deal(to, sender, amount, seat, amount)

    def _deal(self, to: list[str], sender: str, public_amount: int, seat: int, amount: int) -> None:
        credited = seat if 1 <= seat < SEATS else 0
        for i in (1, 2, 3, 0):
            self._give(to[i], sender, public_amount, amount if i == credited else 0)

    def _spend(self, who: str, slot: int, balance: int, amount: int) -> int:
        account = self.accounts[who]
        if amount > balance or (slot == 0 and account.spent + amount > account.limit):
            return 0
        if slot == 0:
            account.spent += amount
        return amount

    def total(self) -> int:
        """All funds held by the contract."""
        held = sum(sum(a.balances) for a in self.accounts.values())
        waiting = sum(
            box.spill + sum(x.amount for x in box.arrivals[box.settled :])
            for box in self.inboxes.values()
        )
        return held + waiting

    def _enter(
        self, who: str, pin: int, kind: str, listed: tuple[str, ...]
    ) -> tuple[int, int, int, Trace]:
        account = self.accounts.get(who)
        if account is None:
            raise Reverted("NoAccount")
        today = self.now // DAY
        if account.day != today:
            account.day, account.tries, account.spent = today, 0, 0
        if account.tries >= TRIES:
            raise Reverted("TooManyTries")
        account.tries += 1

        if account.fresh_at and self.now >= account.fresh_at:
            if account.fresh_ok:
                account.pins[0] = account.fresh_pin
            account.fresh_at = 0
        if account.limit_at <= self.now:
            account.limit, account.limit_at = account.next_limit, NEVER

        match = next((i for i, p in enumerate(account.pins) if p == pin), CLOSED)
        if account.fresh_at and match == 0:
            account.fresh_ok = False
        hidden = account.quiet_until > self.now
        if match in (1, 2) and account.modes[match] == 2:
            account.quiet_until = self.now + DAY
            account.tripped = self.now
        slot = CLOSED if match == 0 and hidden else match

        inbox = self.inboxes.setdefault(who, Inbox())
        balance = account.balances[slot] if slot != CLOSED else 0
        to_real = 0
        had_spill = inbox.spilled
        if slot == 0:
            balance += inbox.spill
        else:
            to_real += inbox.spill
        inbox.spill, inbox.spilled = 0, False

        pending = inbox.arrivals[inbox.settled :]
        for arrival in pending:
            arrival.slot = slot if arrival.amount <= SMALL and slot != CLOSED else 0
            if arrival.slot == slot:
                balance += arrival.amount
            else:
                to_real += arrival.amount
        inbox.settled = len(inbox.arrivals)
        trace = Trace(
            kind,
            who,
            listed,
            len(pending),
            had_spill,
            min(SHOWN, len(inbox.arrivals)),
            account.tries,
            account.fresh_at,
        )
        return slot, balance, to_real, trace

    def _leave(self, who: str, slot: int, balance: int, to_real: int) -> View:
        account, inbox = self.accounts[who], self.inboxes[who]
        account.balances[0] += to_real
        if slot != CLOSED:
            account.balances[slot] = balance
        real = slot == 0
        first = max(0, inbox.settled - SHOWN)
        return View(
            open=slot != CLOSED,
            balance=balance,
            decoy=account.balances[1] if real else 0,
            second=account.balances[2] if real else 0,
            decoy_mode=account.modes[1] if real else 0,
            second_mode=account.modes[2] if real else 0,
            tripped=account.tripped if real else 0,
            limit=account.limit if real else 0,
            spent=account.spent if real else 0,
            next_limit=account.next_limit if real else 0,
            limit_at=account.limit_at if real else 0,
            first=first,
            shown=tuple(
                x.amount if x.slot == slot else 0 for x in inbox.arrivals[first : inbox.settled]
            ),
        )

    def _give(self, to: str, sender: str, public_amount: int, amount: int) -> None:
        inbox = self.inboxes.setdefault(to, Inbox())
        if len(inbox.arrivals) - inbox.settled == SHOWN:
            inbox.spill += amount
            inbox.spilled = True
            return
        inbox.arrivals.append(Arrival(sender, public_amount, amount))
