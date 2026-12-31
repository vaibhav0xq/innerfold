import { createPublicClient, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { sepolia as sepoliaChain } from 'viem/chains';
import type { Ask, Plaintext } from './fhe';
import { placeNamed, type Place } from './places';
import type { Hex } from './types';

// Runs FHE encryption and proof generation off the main thread.

const HOUR = 3600;
let ready: ReturnType<typeof load> | null = null;

async function load(place: Place) {
  const { setFhevmRuntimeConfig, hasFhevmRuntimeConfig, createFhevmClient } =
    await import('@fhevm/sdk/viem');
  // Threads need SharedArrayBuffer, which requires cross-origin isolation.
  if (!hasFhevmRuntimeConfig())
    setFhevmRuntimeConfig(
      globalThis.crossOriginIsolated
        ? { numberOfThreads: Math.min(8, Math.max(2, navigator.hardwareConcurrency - 1)) }
        : { singleThread: true },
    );
  const client = await (async () => {
    if (place.name === 'local') {
      const [{ createFhevmCleartextClient }, { defineFhevmChain }] = await Promise.all([
        import('@fhevm/sdk/viem/cleartext'),
        import('@fhevm/sdk/chains'),
      ]);
      // Fixed addresses of the FHEVM local test network.
      const chain = defineFhevmChain({
        id: 31337,
        fhevm: {
          contracts: {
            acl: { address: '0x50157CFfD6bBFA2DECe204a89ec419c23ef5755D' },
            inputVerifier: { address: '0x36772142b74871f255CbD7A3e89B401d3e45825f' },
            kmsVerifier: { address: '0x901F8942346f7AB3a01F6D7613119Bca447Bb030' },
            protocolConfig: { address: '0x44aA028fd264C76BF4A8f8B4d8A5272f6AE25CAc' },
          },
          relayerUrl: 'http://127.0.0.1:1',
          gateway: {
            id: 100733346448153,
            contracts: {
              decryption: { address: '0xEaaA2FC6BC259dF015Aa7Dc8e59e0B67df622721' },
              inputVerification: { address: '0x6189F6c0c3E40B4a3c72ec86262295D78d845297' },
            },
          },
        },
      });
      return createFhevmCleartextClient({ chain, publicClient: place.client });
    }
    const { bscTestnet, sepolia } = await import('@fhevm/sdk/chains');
    return createFhevmClient({
      chain: bscTestnet,
      publicClient: place.client,
      // Verify the FHE public key against the Zama protocol contracts on Ethereum.
      options: {
        keyVerification: {
          chain: sepolia,
          client: createPublicClient({
            chain: sepoliaChain,
            transport: http('https://ethereum-sepolia-rpc.publicnode.com'),
          }),
        },
      },
    });
  })();
  await client.ready;

  return {
    async seal(values: Plaintext[], contract: Hex, user: Hex) {
      const { encryptedValues, inputProof } = await client.encryptValues({
        values,
        contractAddress: contract,
        userAddress: user,
      });
      return {
        handles: encryptedValues.map(
          (v) =>
            (typeof v === 'string' ? v : (v as unknown as { bytes32Hex: Hex }).bytes32Hex) as Hex,
        ),
        proof: inputProof as Hex,
      };
    },
    async read(handles: readonly Hex[], contract: Hex, eyeKey: Hex) {
      const eye = privateKeyToAccount(eyeKey);
      // Device clocks can run ahead of the chain. Use the earlier of both.
      const [transportKeyPair, block] = await Promise.all([
        client.generateTransportKeyPair(),
        place.client.getBlock(),
      ]);
      const signedPermit = await client.signLegacyDecryptionPermit({
        contractAddresses: [contract],
        startTimestamp: Math.min(Number(block.timestamp), Math.floor(Date.now() / 1000)) - HOUR,
        // Tests move the local chain forward by days.
        durationSeconds: (place.name === 'local' ? 300 : 2) * 24 * HOUR,
        signerAddress: eye.address,
        signer: eye,
        transportKeyPair,
      });
      const clear = await patient(() =>
        client.decryptValues({
          encryptedValues: [...handles],
          contractAddress: contract,
          transportKeyPair,
          signedPermit,
        }),
      );
      return clear.map((x) => BigInt(x.value as bigint | number | boolean));
    },
    async readPublic(handle: Hex) {
      const out = await patient(() =>
        client.decryptPublicValuesWithSignatures({ encryptedValues: [handle] }),
      );
      return {
        value: BigInt(out.clearValues[0].value as bigint),
        proof: out.checkSignaturesArgs.decryptionProof as Hex,
      };
    },
  };
}

/** Retries until the coprocessor has processed the block. */
async function patient<T>(ask: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await ask();
    } catch (e) {
      if (i >= 7) throw e;
      await new Promise((done) => setTimeout(done, 600 + i * 700));
    }
  }
}

self.onmessage = async ({ data }: MessageEvent<Ask>) => {
  try {
    ready ??= load(placeNamed(data.place)).catch((e: unknown) => {
      ready = null;
      throw e;
    });
    const kit = await ready;
    const out =
      data.do === 'seal'
        ? await kit.seal(...data.with)
        : data.do === 'read'
          ? await kit.read(...data.with)
          : data.do === 'readPublic'
            ? await kit.readPublic(...data.with)
            : null;
    self.postMessage({ id: data.id, out });
  } catch (e) {
    self.postMessage({ id: data.id, bad: e instanceof Error ? e.message : String(e) });
  }
};
