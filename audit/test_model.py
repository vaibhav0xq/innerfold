import json
import random
import unittest
from dataclasses import asdict
from pathlib import Path

from model import DAY, KEEP, SMALL, TRIES, Innerfold, Reverted

USD = 1_000_000
REAL, DECOY, SECOND, WRONG = 274_951, 880_011, 605_040, 123_987
UNUSED = 9_000_001
CROWD = ["ann", "ben", "cas", "dov"]


def wallet(pins=(REAL, DECOY, UNUSED), modes=(1, 0), balance=5_000 * USD, decoy=50 * USD):
    """Account with a settled balance and an optional decoy balance."""
    chain = Innerfold()
    chain.create("me", list(pins), modes)
    chain.add("me", balance, ["me", *CROWD[:3]], 0)
    chain.visit("me", REAL, CROWD, [0] * 4)
    chain.arrange("me", REAL, 1, amount=decoy)
    return chain


class Secrecy(unittest.TestCase):
    def test_trace_is_equal_for_every_pin_and_action(self):
        calls = {
            "real": (REAL, [0] * 4, 0),
            "decoy": (DECOY, [0] * 4, 0),
            "wrong": (WRONG, [0] * 4, 0),
            "payment": (REAL, [0, 120 * USD, 0, 0], 0),
            "too much": (REAL, [0, 9_999 * USD, 0, 0], 0),
            "letter": (REAL, [0] * 4, 500 * USD),
        }
        traces = {name: wallet().visit("me", pin, CROWD, a, ask)[1] for name, (pin, a, ask) in calls.items()}
        self.assertEqual(len(set(traces.values())), 1, traces)

    def test_trace_does_not_depend_on_secret_state(self):
        rng = random.Random(1)
        for _ in range(300):
            secrets = [
                {
                    "pins": rng.sample(range(1_000_000), 3),
                    "modes": (rng.randint(0, 2), rng.randint(0, 2)),
                    "typed": rng.randrange(1_000_000),
                    "amounts": [rng.choice([0, 5, 25, 900]) * USD for _ in range(4)],
                    "seats": [rng.randrange(4) for _ in range(7)],
                }
                for _ in range(2)
            ]
            deposits = rng.randint(0, 7)
            traces = []
            for s in secrets:
                chain = Innerfold()
                chain.create("me", s["pins"], s["modes"])
                for i in range(deposits):
                    chain.add("ann", 10 * USD, ["ben", "me", "cas", "dov"], s["seats"][i])
                typed = s["pins"][rng.randrange(3)] if rng.random() < 0.7 else s["typed"]
                traces.append([chain.visit("me", typed, CROWD, s["amounts"])[1] for _ in range(3)])
            self.assertEqual(*traces)

    def test_decoy_view_hides_the_other_slots(self):
        view = wallet().visit("me", DECOY, CROWD, [0] * 4)[0]
        self.assertEqual(view.balance, 50 * USD)
        self.assertEqual((view.decoy, view.second, view.decoy_mode, view.second_mode), (0, 0, 0, 0))

    def test_decoy_cannot_change_other_slots(self):
        chain = wallet()
        chain.arrange("me", DECOY, 1, new_pin=111_222, amount=0, mode=2)
        chain.arrange("me", DECOY, 2, new_pin=333_444, amount=0, mode=2)
        self.assertEqual(chain.accounts["me"].pins, [REAL, DECOY, UNUSED])
        self.assertEqual(chain.accounts["me"].balances, [4_950 * USD, 50 * USD, 0])


class Payments(unittest.TestCase):
    def test_small_payment_appears_in_the_slot_opened_next(self):
        for pin in (REAL, DECOY):
            chain = wallet()
            before = chain.accounts["me"].balances[(REAL, DECOY).index(pin)]
            chain.add("ann", SMALL, ["me", *CROWD[1:]], 0)
            self.assertEqual(chain.visit("me", pin, CROWD, [0] * 4)[0].balance, before + SMALL)

    def test_large_payment_goes_to_the_real_slot(self):
        chain = wallet()
        chain.add("ann", SMALL + 1, ["me", *CROWD[1:]], 0)
        self.assertEqual(chain.visit("me", DECOY, CROWD, [0] * 4)[0].balance, 50 * USD)
        self.assertEqual(chain.visit("me", REAL, CROWD, [0] * 4)[0].balance, 4_950 * USD + SMALL + 1)

    def test_spam_cannot_hide_a_payment(self):
        chain = wallet()
        for _ in range(40):
            chain.add("ann", 0, ["me", *CROWD[1:]], 0)
        chain.add("ben", 700 * USD, ["me", *CROWD[1:]], 0)
        _, trace, _ = chain.visit("me", REAL, CROWD, [0] * 4)
        self.assertLessEqual(trace.settled, 5)
        self.assertEqual(chain.accounts["me"].balances[0], 5_650 * USD)

    def test_attempts_are_limited_per_day(self):
        chain = Innerfold()
        chain.create("me", [REAL, DECOY, UNUSED], (1, 0))
        for _ in range(TRIES):
            chain.visit("me", WRONG, CROWD, [0] * 4)
        with self.assertRaises(Reverted):
            chain.visit("me", REAL, CROWD, [0] * 4)
        chain.now += DAY
        self.assertTrue(chain.visit("me", REAL, CROWD, [0] * 4)[0].open)


class Alarm(unittest.TestCase):
    def test_alarm_hides_the_real_slot_for_a_day(self):
        chain = wallet(modes=(2, 0))
        self.assertTrue(chain.visit("me", DECOY, CROWD, [0] * 4)[0].open)
        self.assertFalse(chain.visit("me", REAL, CROWD, [0] * 4)[0].open)
        chain.now += DAY - 1
        self.assertFalse(chain.visit("me", REAL, CROWD, [0] * 4)[0].open)
        chain.now += 1
        view = chain.visit("me", REAL, CROWD, [0] * 4)[0]
        self.assertEqual((view.open, view.balance), (True, 4_950 * USD))


class Conservation(unittest.TestCase):
    def test_random_actions_never_create_or_lose_funds(self):
        for seed in range(150):
            rng = random.Random(seed)
            chain, people = Innerfold(), CROWD[:]
            for p in people:
                chain.create(p, [REAL, DECOY, SECOND], (rng.randint(1, 2), rng.randint(0, 2)))
            for _ in range(120):
                who, pin = rng.choice(people), rng.choice([REAL, REAL, DECOY, SECOND, WRONG])
                amount = rng.choice([0, 1, 19, 20, 21, 300, 5_000]) * USD
                seats = [rng.choice([*people, "guest"]) for _ in range(4)]
                try:
                    match rng.randrange(4):
                        case 0:
                            chain.add(who, amount, seats, rng.randrange(6))
                        case 1:
                            chain.visit(who, pin, seats, [amount if rng.random() < 0.5 else 0 for _ in seats])
                        case 2:
                            chain.arrange(who, pin, rng.randrange(4), amount=rng.choice([amount, KEEP]))
                        case 3:
                            chain.take_out(who, pin, amount, who)
                except Reverted:
                    pass
                chain.now += rng.choice([1, 600, DAY])
                self.assertEqual(chain.total(), chain.deposited - chain.withdrawn, f"seed {seed}")


class Replay(unittest.TestCase):
    """Replays sequences recorded from web/src/core/rules.ts and compares every decrypted result."""

    def test_app_rules_give_the_same_results(self):
        path = Path(__file__).parent / "fixtures" / "scenarios.json"
        for number, scenario in enumerate(json.loads(path.read_text())):
            chain = Innerfold()
            for step, call in enumerate(scenario):
                chain.now = call["now"]
                match call["do"]:
                    case "create":
                        chain.create(call["who"], call["pins"], tuple(call["modes"]))
                        continue
                    case "add":
                        chain.add(call["who"], call["amount"], call["to"], call["seat"])
                        continue
                    case "visit":
                        view, _, enough = chain.visit(call["who"], call["pin"], call["to"], call["amounts"], call["ask"])
                        self.assertEqual(enough, call["enough"], f"scenario {number} step {step}")
                    case "arrange":
                        view, _ = chain.arrange(
                            call["who"], call["pin"], call["step"], call["newPin"], call["amount"], call["mode"]
                        )
                    case "takeOut":
                        view, _, out = chain.take_out(call["who"], call["pin"], call["amount"], call["who"])
                        self.assertEqual(out, call["out"], f"scenario {number} step {step}")
                got = {k: v for k, v in asdict(view).items() if k != "open"} | {"shown": list(view.shown)}
                self.assertEqual(got, call["view"], f"scenario {number} step {step}: {call['do']}")


if __name__ == "__main__":
    unittest.main()
