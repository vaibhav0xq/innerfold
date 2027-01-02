import { useApp } from '../../state/app';
import { Button } from '../controls';

export function Ways() {
  const { go } = useApp();
  return (
    <div className="ways">
      <Button onClick={() => go('/wallet')}>Open wallet</Button>
      <Button tone="plain" onClick={() => go('/try')}>
        Try the demo
      </Button>
    </div>
  );
}
