// Starts anvil with the FHEVM test contracts, test tokens and Innerfold.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'),
  need = createRequire(path.join(root, 'web/package.json'));
const { createPublicClient, createWalletClient, http } = need('viem'),
  { foundry } = need('viem/chains'),
  { privateKeyToAccount } = need('viem/accounts');
const bin = (n) =>
    path.join(os.homedir(), '.foundry/bin', process.platform === 'win32' ? `${n}.exe` : n),
  url = 'http://127.0.0.1:8545';
const anvil = spawn(bin('anvil'), ['--port', '8545', '--silent', '--code-size-limit', '60000'], {
  stdio: 'inherit',
});
process.on('exit', () => anvil.kill());
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit());
const pub = createPublicClient({ chain: foundry, transport: http(url), pollingInterval: 100 });
for (let i = 0; ; i++) {
  try {
    await pub.getChainId();
    break;
  } catch {
    if (i > 60) throw new Error('anvil did not start');
    await new Promise((r) => setTimeout(r, 100));
  }
}
const done = spawnSync(bin('forge'), ['test', '--match-path', 'test/local/Provision.t.sol'], {
  cwd: path.join(root, 'contracts'),
  env: { ...process.env, LOCAL_CHAIN: 'true', ANVIL_RPC_URL: url },
  encoding: 'utf8',
});
if (!/1 passed/.test(done.stdout)) {
  console.error(done.stdout, done.stderr);
  process.exit(1);
}
await pub.request({
  method: 'anvil_setCode',
  params: [
    '0x7109709ECfa91a80626fF3989D68f67F5b1DD12D',
    '0x5a6000524360205242604052606060002060005260206000f3',
  ],
});
const keys = ['0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80'];
const owner = createWalletClient({
  account: privateKeyToAccount(keys[0]),
  chain: foundry,
  transport: http(url),
});
const art = (f, n) =>
  JSON.parse(fs.readFileSync(path.join(root, 'contracts/out', f, `${n}.json`), 'utf8'));
const put = async (f, n, args) => {
  const a = art(f, n),
    hash = await owner.deployContract({ abi: a.abi, bytecode: a.bytecode.object, args });
  return (await pub.waitForTransactionReceipt({ hash })).contractAddress;
};
const dollars = await put('Cash.sol', 'Dollars', []),
  cash = await put('Cash.sol', 'Cash', [dollars]),
  innerfold = await put('Innerfold.sol', 'Innerfold', [cash]);
fs.writeFileSync(
  path.join(root, 'web/src/core/local.json'),
  JSON.stringify({ innerfold, cash, dollars }, null, 2) + '\n',
);
console.log(JSON.stringify({ ready: true, innerfold, cash, dollars }));
setInterval(() => {}, 1 << 30);
