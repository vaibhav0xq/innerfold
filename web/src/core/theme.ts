/** Also evaluated inline in index.html before the first paint. */
export type Theme = 'light' | 'dark';
const KEY = 'innerfold.theme';

/** Routes that support dark mode. */
export const hasTheme = (path: string) => ['/wallet', '/try', '/pay'].includes(path);

export type ThemeChoice = Theme | 'device';
export const deviceDark = () => matchMedia('(prefers-color-scheme: dark)');

export function firstTheme(): ThemeChoice {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {}
  return 'device';
}

export function keepTheme(theme: ThemeChoice): void {
  try {
    if (theme === 'device') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {}
}
