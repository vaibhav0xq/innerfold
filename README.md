<p align="center">
  <img src="docs/images/landing.jpg" alt="Innerfold landing page with an open deposit box and a phone that shows $184,300" width="100%">
</p>

<h1 align="center">Innerfold</h1>

<p align="center">
  Confidential wallet with a fake PIN on BNB Smart Chain.<br>
  Real PIN opens the real account. Fake PIN opens a decoy. On-chain both look the same.
</p>

<p align="center">
  <a href="https://github.com/vaibhav0xq/innerfold/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/vaibhav0xq/innerfold/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License MIT" src="https://img.shields.io/badge/license-MIT-1b2c98"></a>
  <a href="https://testnet.bscscan.com/address/0x7322486e7c3297E0f31c7bD668907cCfC68df7B3"><img alt="BNB testnet 97" src="https://img.shields.io/badge/BNB_Chain-testnet_97-F0B90B?logo=bnbchain&logoColor=white"></a>
  <img alt="Zama FHEVM 0.14" src="https://img.shields.io/badge/Zama_FHEVM-0.14-FFD208">
  <img alt="Solidity 0.8.27" src="https://img.shields.io/badge/Solidity-0.8.27-363636?logo=solidity&logoColor=white">
  <img alt="TypeScript 5.9" src="https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=61DAFB">
  <img alt="three.js r188" src="https://img.shields.io/badge/three.js-r188-000000?logo=threedotjs&logoColor=white">
</p>

<p align="center">
  <a href="https://innerfold.xyz"><b>Live app</b></a> ·
  <a href="https://innerfold.xyz/try"><b>Demo wallet</b></a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#deployment">Deployment</a> ·
  <a href="#run-it">Run it</a> ·
  <a href="#tests">Tests</a> ·
  <a href="#limitations">Limitations</a>
</p>

---

Hidden wallets and duress PINs already exist, but the balances behind them are public. Anyone who knows an address can read its balance on an explorer. Innerfold stores balances, payment amounts and PINs as ciphertext and compares PINs inside the contract with Zama FHEVM. The contract does not learn which account opened.

CertiK counted 52 verified physical attacks on crypto holders in the first half of 2026, up from 39 a year earlier ([report](https://www.certik.com/certik-report/intel3d/intel3d-wrench-h1-2026)).

![Two wallet windows: real PIN shows $184,300 and fake PIN shows $48](docs/images/pins.jpg)

<p align="center"><sub>Same wallet and same address. Left opened with the real PIN, right with the fake PIN.</sub></p>

## Features

| Feature | What it does |
| --- | --- |
| **Decoy accounts** | Up to two fake PINs, each with its own balance and history |
| **Private payments** | Encrypted amount and four listed recipients, only one of which is paid |
| **Silent alarm** | Real account looks empty for 24 hours after a fake PIN is used, even with the real PIN |
| **Daily limit** | Encrypted cap on what leaves the real account. Raising it takes 3 days, so even the real PIN cannot empty it |
| **PIN recovery** | New PIN after 7 days with the wallet alone. Entering the current PIN stops the request |
| **Alert contact** | Private page that warns one person when an alarm PIN was used |
| **Proof of funds** | Letter that confirms a minimum balance without revealing it |
| **Payment links** | Accept deposits from any BNB Chain wallet |
| **Sign in** | Injected wallets through EIP-6963 or a passkey wallet derived from WebAuthn PRF |
| **Demo wallet** | Same rules in the browser, without wallet or network |

![Three phones: PIN pad, decoy account and the red page of the alert contact](docs/images/mobile.jpg)

| Activity | Proof of funds |
| --- | --- |
| ![Payment entry with owner view and public view](docs/images/payment.jpg) | ![Letter that confirms at least $100,000](docs/images/proof.jpg) |
| Every payment shows what you see next to what others see. | The contract compares both amounts under encryption. |

## How it works

Every account has three slots: real, decoy and second decoy. Each slot has an encrypted PIN and an encrypted balance. Unused slots hold a random PIN, so accounts with and without a fake PIN look the same.

```mermaid
sequenceDiagram
    participant B as Browser
    participant C as Innerfold contract
    participant K as Zama KMS
    B->>B: Encrypt PIN and create session key
    B->>C: visit(recipients, PIN, amounts, session key)
    C->>C: Compare PIN with all three slots
    C->>C: Settle pending payments and pay recipients
    C->>C: Rewrite all three slots
    C-->>B: Same gas and events for every PIN
    B->>K: Decrypt result with session key
    K-->>B: Balance and history of the open slot
```

- **One function for everything.** Unlocking, paying, creating a letter and entering a wrong PIN all call `visit`. In tests, seven cases from the same state each used 3,705,165 gas and wrote 135 events.
- **Daily limit.** Payments, withdrawals and transfers to a decoy count toward one encrypted limit. Above it the contract moves zero instead of reverting, so nobody can see that a limit exists. A lower limit applies at once, a higher one after 3 days.
- **Recovery.** `recover` stores a new encrypted PIN that replaces the old one after 7 days. Entering the current PIN cancels it under encryption. The call also cancels a waiting limit increase, so the wallet owner can stop a thief who changed the PIN.
- **Parallel work.** Payments are one encrypted amount and one encrypted seat. Sums are trees. The longest chain of dependent FHE operations in a visit fell from 1,922,000 to 849,000 HCU, which shortens the wait for the coprocessor.
- **Session keys.** FHEVM decryption permissions are permanent. Results are granted to a key that is generated per session and discarded on lock. The account's own address can never decrypt its balance.
- **Small payments.** Payments up to $20 settle into the slot opened next, so sending a few dollars does not reveal which account is open.
- **Private history.** Notes are encrypted with a key per slot. Without it they are indistinguishable from the random bytes other visits store.
- **Bounded work.** A visit settles at most five payments and sums up further ones, so spam cannot block an account. PIN attempts are limited to 50 per day.

## Privacy

| Encrypted | Public |
| --- | --- |
| Balances of all three slots | Address has an account |
| PINs and which one was entered | Time of each action |
| Amounts of payments between accounts | Amounts of deposits and withdrawals |
| Which of four recipients was paid | Four listed recipients |
| Whether a fake PIN, alarm or limit is set | Number of PIN attempts per day |
| | Requests for a new PIN |

### Who can decrypt

| Value | Key that can decrypt it |
| --- | --- |
| Balance, history key and received amounts of the opened account | Session key of that unlock |
| Daily limit, amount used today and waiting increase | Session key, only after the real PIN |
| Balances and settings of decoy accounts | Session key, only after the real PIN |
| PINs | No user key |
| Time of the last alarm | Session key after the real PIN and the alert contact, if one is set |
| Minimum amount and result of a proof of funds letter | Reader key inside the letter link |

The account's own address is not on this list, so a stolen seed phrase alone does not reveal a balance. Permissions are checked by Zama's access control contract before the KMS answers. See [limitations](#limitations) for what the KMS itself could do.

## 3D vault

Optional view for unlocking. One shader draws a wall of 1,000,000 doors, one for every PIN. Your PIN is your door.

![Open deposit box in the 3D vault next to the wallet](docs/images/vault.jpg)

## Deployment

| Contract | Address on BNB Smart Chain Testnet |
| --- | --- |
| Innerfold | [`0x7322486e7c3297E0f31c7bD668907cCfC68df7B3`](https://testnet.bscscan.com/address/0x7322486e7c3297E0f31c7bD668907cCfC68df7B3) |
| Confidential test dollar by Zama | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |
| Test dollar by Zama | [`0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`](https://testnet.bscscan.com/address/0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC) |

No owner, no admin functions and no upgrade path. Not audited, test funds only.

### Path to mainnet

1. **Audit** of the contract and of the app rules that protect decoy accounts.
2. **Production token.** The contract takes the confidential token as a constructor argument. Testnet uses Zama's test dollar.
3. **Network settings.** Zama's SDK already includes BNB Smart Chain mainnet. The app needs its chain, RPC and token addresses.

## Run it

Requires Node 22 or later.

```sh
git clone https://github.com/vaibhav0xq/innerfold.git
cd innerfold/web
npm install
npm run dev        # http://localhost:5180
```

Choose **Try the demo** to use it without a wallet. Other wallets connect to the deployed contract. The live app is at <https://innerfold.xyz>.

<details>
<summary><b>Local chain</b></summary>

Requires [Foundry](https://getfoundry.sh).

```sh
cd contracts && npm install && forge soldeer install && forge build && cd ..
node scripts/local-chain.mjs
```

Open http://localhost:5180/wallet?chain=local.

</details>

<details>
<summary><b>Deploy your own</b></summary>

Set `innerfold` in `web/src/core/live.json` to `null`, open `/launch` and confirm the deployment in your wallet. Then write the new address to `live.json`. Deployment uses about 3.4 million gas.

`FUEL_KEY` is optional. It is the private key of a wallet that only holds test BNB and sends 0.004 to each new passkey wallet.

</details>

## Tests

```sh
cd contracts && forge test                         # contract
python -m unittest discover -s audit               # independent Python model
node scripts/compare-demo.mjs                      # demo rules against contract, needs local chain

cd web && npm run build && npm run preview
npm test                                           # website and demo wallet
npm run test:onchain                               # account lifecycle, needs local chain
```

- **Contract:** equal gas and events for every PIN, decryption permissions, silent alarm, daily limit, recovery and conservation of funds under random actions.
- **Python model:** second implementation of the contract rules without dependencies. Replays 25 recorded sequences from the app and compares every decrypted result. A simulated thief with the real PIN tries random actions and never gets more than the daily limit.
- **Browser:** account lifecycle, rejected and switched wallets, concurrent tabs, decoy consistency, accessibility and contrast. Needs Chrome.

## Limitations

- A decoy account does not show payments above $20 from other people. An attacker who sends more and then forces an unlock could notice.
- A technical attacker with the unlocked device can detect a decoy, because its decrypted decoy fields are zero.
- Adding a fake PIN after signup takes 24 hours in every account. This is enforced by the app, not by the contract.
- A thief who knows the real PIN can take the daily limit each day until the owner reacts.
- A thief with the wallet can request a new PIN. The owner has to open the account within 7 days to stop it.
- The daily limit of a decoy is enforced by the app, not by the contract.
- Unlocking takes 15 to 20 seconds after the transaction on testnet. Most of it is the time Zama needs to compute the encrypted result.
- A proof of funds letter shows an account and a minimum at one point in time. It does not identify the owner.
- Decryption relies on the Zama KMS. A colluding threshold of its operators could read balances.

## Repository layout

```
contracts/       Innerfold.sol and Foundry tests
web/             Website and wallet: React, viem, three.js
  src/core       Contract client, demo ledger, encryption worker, wallets, passkeys
  src/ui         Components for website and wallet
  src/journey    3D scene of the landing page
  src/scene      3D vault
  api            Function that funds new passkey wallets with test BNB
audit/           Python model of the contract and replay against the app
scripts/         Local FHEVM chain, ABI export and comparison tools
studio/          Path traced renders used on the website
```

## Author

Built solo by [Vaibhav Gangani](https://vaibhav0xq.com) for the BNB Chain Privacy Hackathon, Zama track. Questions and feedback are welcome on [X](https://x.com/vaibhav_0xq).

## License

[MIT](LICENSE)
