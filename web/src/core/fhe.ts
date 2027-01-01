import type { Place } from './places';
import type { Hex } from './types';

export type Plaintext = {
  type: 'bool' | 'uint8' | 'uint32' | 'uint64';
  value: bigint | number | boolean;
};

/** Encrypts inputs and decrypts values the session key may read. */
export interface Locksmith {
  seal(values: Plaintext[], contract: Hex, user: Hex): Promise<{ handles: Hex[]; proof: Hex }>;
  /** Creates the decryption permit of a session key ahead of time. */
  prepare(contract: Hex, eyeKey: Hex): Promise<void>;
  /** Results keep the order of `handles`. */
  read(handles: readonly Hex[], contract: Hex, eyeKey: Hex): Promise<bigint[]>;
  /** Decrypts a public value and returns the proof for on-chain verification. */
  readPublic(handle: Hex): Promise<{ value: bigint; proof: Hex }>;
}

type Job =
  | { [K in keyof Locksmith]: { do: K; with: Parameters<Locksmith[K]> } }[keyof Locksmith]
  | { do: 'load'; with: [] };
export type Ask = Job & { id: number; place: Place['name'] };

let worker: Worker | null = null;
let count = 0;
const waiting = new Map<number, { yes(out: never): void; no(e: Error): void }>();

function ask<T>(place: Place, job: Job): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL('./fhe.worker.ts', import.meta.url), {
      type: 'module',
      name: 'encryption',
    });
    worker.onmessage = ({ data }: MessageEvent<{ id: number; out?: never; bad?: string }>) => {
      const w = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.bad !== undefined) w?.no(new Error(data.bad));
      else w?.yes(data.out as never);
    };
    worker.onerror = (e) => {
      for (const w of waiting.values())
        w.no(new Error(e.message || 'The encryption worker stopped.'));
      waiting.clear();
      worker?.terminate();
      worker = null;
    };
  }
  const id = ++count;
  return new Promise<T>((yes, no) => {
    waiting.set(id, { yes: yes as (out: never) => void, no });
    worker!.postMessage({ ...job, id, place: place.name } satisfies Ask);
  });
}

/** Client for the encryption worker. The SDK is loaded on first use. */
export const locksmith = (place: Place): Locksmith & { load(): Promise<void> } => ({
  load: () => ask(place, { do: 'load', with: [] }),
  seal: (...with_) => ask(place, { do: 'seal', with: with_ }),
  prepare: (...with_) => ask(place, { do: 'prepare', with: with_ }),
  read: (...with_) => ask(place, { do: 'read', with: with_ }),
  readPublic: (...with_) => ask(place, { do: 'readPublic', with: with_ }),
});
