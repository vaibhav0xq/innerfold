# Security

Innerfold runs on BNB Smart Chain Testnet only and has not been audited. Do not use it with real funds.

## Reporting a problem

- Bugs without security impact: open an issue at <https://github.com/vaibhav0xq/innerfold/issues>.
- Anything that reveals a balance, a PIN, a recipient or the existence of a decoy: send a direct message to <https://x.com/vaibhav_0xq> instead of opening an issue.
- Never include private keys, seed phrases or PINs.

## Scope

- `contracts/src/Innerfold.sol`
- `web/src/core`: encryption, session keys, notes, passkey derivation and link secrets
- `web/api/fuel.ts`: funding of new passkey wallets

Known limitations are listed in the [README](README.md#limitations).
