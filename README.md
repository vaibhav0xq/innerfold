# Innerfold

Confidential wallet with a fake PIN on BNB Smart Chain, built on Zama FHEVM.

Real PIN opens the real account. Fake PIN opens a decoy account with its own balance and history. Balances, payment amounts and PINs stay encrypted on-chain, so nobody can look up what the decoy hides. The contract compares PINs under encryption and does not learn which account opened.

Runs on BNB Smart Chain Testnet. Built for the BNB Chain Privacy Hackathon, Zama track. Not audited, test funds only.

[![ci](https://github.com/vaibhav0xq/innerfold/actions/workflows/ci.yml/badge.svg)](https://github.com/vaibhav0xq/innerfold/actions/workflows/ci.yml)

![Innerfold landing page](docs/images/landing.jpg)

## Why

CertiK counted 52 verified physical attacks on crypto holders in the first half of 2026, up from 39 a year earlier ([report](https://www.certik.com/certik-report/intel3d/intel3d-wrench-h1-2026)). Hidden wallets and duress PINs exist, but balances behind them are public. An attacker who knows an address can read its balance on any explorer. Innerfold encrypts the balance itself.

| Real PIN | Fake PIN |
| --- | --- |
| ![Real account with $184,300](docs/images/wallet-real.jpg) | ![Decoy account with $48](docs/images/wallet-decoy.jpg) |

## Features

- Real PIN, fake PIN and optional second fake PIN, each with a separate balance and history
- Private payments with an encrypted amount and four listed recipients, only one of which is paid
- Silent alarm that hides the real account for 24 hours after a fake PIN is used, even from the real PIN
- Alert contact with a private page that warns when an alarm PIN was used
- Proof of funds letters that confirm a minimum balance without revealing it
- Payment links that accept deposits from any BNB Chain wallet
- Injected wallets through EIP-6963 or a passkey wallet derived from WebAuthn PRF
- Demo wallet that runs the same rules in the browser without a wallet or network
- Optional 3D vault view for unlocking

| Activity with public view per entry | Proof of funds |
| --- | --- |
| ![Activity entry with owner and public view](docs/images/activity.jpg) | ![Proof of funds letter](docs/images/proof-of-funds.jpg) |

## Deployment

| Contract | Network | Address |
| --- | --- | --- |
| Innerfold | BNB Smart Chain Testnet (97) | [`0x7322486e7c3297E0f31c7bD668907cCfC68df7B3`](https://testnet.bscscan.com/address/0x7322486e7c3297E0f31c7bD668907cCfC68df7B3) |
| Confidential test dollar (Zama) | BNB Smart Chain Testnet (97) | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |
| Test dollar (Zama) | BNB Smart Chain Testnet (97) | [`0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`](https://testnet.bscscan.com/address/0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC) |

The contract has no owner, no admin functions and no upgrade path.

## How it works

Every account has three slots: real, decoy and second decoy. Each slot has an encrypted PIN and an encrypted balance. Unused slots hold a random PIN, so accounts with and without a fake PIN look the same.

```
PIN ── encrypted in browser ──▶ visit()
                                 ├─ compare with 3 slots under encryption
                                 ├─ settle pending payments
                                 ├─ pay 4 listed recipients (0 to 4 non-zero amounts)
                                 ├─ rewrite all 3 slots
                                 └─ grant result to session key `eye`
browser ◀── decrypt with session key via Zama KMS
```

- **One function.** Unlocking, paying, creating a letter and entering a wrong PIN all call `visit`. Seven cases from the same state each used 3,082,518 gas and wrote 107 events.
- **Session keys.** FHEVM decryption permissions are permanent. Results are granted to a key generated per session and discarded on lock. The account's own address can never decrypt its balance.
- **Small payments.** Payments up to $20 settle into the slot opened next, so sending a few dollars does not reveal which account is open.
- **Private history.** Notes are encrypted with a per-slot key. Without the key they are indistinguishable from the random bytes other visits store.
- **Bounded work.** A visit settles at most five payments. Further ones are summed, so spam cannot block an account. PIN attempts are limited to 50 per day.

## Limitations

- Deposits, withdrawals and the time of each action are public.
- A decoy account does not show payments above $20 from other people. An attacker who sends more and then forces an unlock could notice.
- A technical attacker with the unlocked device can detect a decoy, because decrypted decoy fields are zero.
- Adding a fake PIN after signup takes 24 hours in every account. This is enforced by the app, not by the contract.
- PINs cannot be reset.
- Decryption relies on the Zama KMS. A colluding threshold of its operators could read balances.

## Repository layout

```
contracts/       Innerfold.sol and Foundry tests
web/src/core     Contract client, demo ledger, encryption worker, wallets, passkeys
web/src/ui       React components for website and wallet
web/src/journey  3D scene of the landing page
web/src/scene    3D vault
web/api          Vercel function that funds new passkey wallets with test BNB
web/test         Browser tests
audit/           Python model of the contract, privacy checks and replay against the app
scripts/         Local FHEVM chain, ABI export, demo and contract comparison
studio/          Path traced renders used on the website
```

## Run it

Requires Node 22 or later.

```sh
cd web
npm install
npm run dev        # http://localhost:5180
```

The demo wallet needs no wallet and no network. Other wallets connect to the deployed contract.

### Local chain

Requires [Foundry](https://getfoundry.sh).

```sh
cd contracts && npm install && forge soldeer install && forge build && cd ..
node scripts/local-chain.mjs
```

Open http://localhost:5180/wallet?chain=local.

### Deploy your own

Set `innerfold` in `web/src/core/live.json` to `null`, open `/launch` and confirm the deployment in your wallet. Then write the new address to `live.json`. Deployment uses about 3.4 million gas.

| Variable | Description |
| --- | --- |
| `FUEL_KEY` | Optional. Private key of a wallet that only holds test BNB. Sends 0.004 test BNB to each new passkey wallet. |

## Tests

```sh
cd contracts && forge test                         # contract
node scripts/compare-demo.mjs                      # demo rules against contract, needs local chain
python -m unittest discover -s audit               # independent Python model

cd web && npm run build && npm run preview
npm test                                           # website and demo wallet
npm run test:onchain                               # wallet lifecycle and connections, needs local chain
```

`audit/` is a second implementation of the contract rules in Python 3.10 or later without dependencies. It replays 25 recorded sequences from the app and compares every decrypted result. It also checks that the public trace of a call stays the same when PINs, balances and amounts change. After a change to the rules run `node scripts/export-scenarios.mjs`.

Browser tests need Chrome. Contract tests cover identical gas and events across PIN outcomes, decryption permissions, conservation of funds under random actions and the silent alarm.

## Stack

Solidity 0.8.27, Zama FHEVM, OpenZeppelin Confidential Contracts, Foundry, TypeScript, Python, React 19, Vite, viem, three.js

## Author

[Vaibhav Gangani](https://vaibhav0xq.com) · [X](https://x.com/vaibhav_0xq)

## License

[MIT](LICENSE)
