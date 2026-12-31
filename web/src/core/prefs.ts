/** Device preferences. Shared by all accounts so they do not reveal which one is open. */
const LOCK = 'innerfold.lock';
const HIDE = 'innerfold.hide';
export const LOCKS = [1, 4, 10] as const;
export type LockAfter = (typeof LOCKS)[number];

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {}
};

/** Minutes of inactivity before the wallet locks. */
export const lockAfter = (): LockAfter => LOCKS.find((m) => String(m) === read(LOCK)) ?? 4;
export const keepLockAfter = (minutes: LockAfter): void => write(LOCK, String(minutes));
export const hidesFirst = (): boolean => read(HIDE) === 'yes';
export const keepHidesFirst = (on: boolean): void => write(HIDE, on ? 'yes' : 'no');
export const minutes = (m: number): string => (m === 1 ? '1 minute' : `${m} minutes`);
