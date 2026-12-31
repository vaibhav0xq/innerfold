import { Icon, type IconName } from './Icon';

const TONES = 6;
export function Avatar({ name, icon }: { name: string; icon?: IconName }) {
  let n = 0;
  for (const c of name) n = (n * 56 + c.charCodeAt(0)) % 1009;
  const letters = name.startsWith('0x')
    ? ''
    : name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase();
  return (
    <span className="avatar" data-tone={icon ? 'plain' : n % TONES} aria-hidden="true">
      {icon ? <Icon name={icon} /> : letters || <Icon name="person" />}
    </span>
  );
}
