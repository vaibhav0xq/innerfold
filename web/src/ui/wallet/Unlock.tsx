import { useApp } from '../../state/app';
import { Progress, TextButton } from '../controls';
import { PinScreen } from './PinScreen';
import { useDemoPins, useUnlock } from './useUnlock';

export function Unlock() {
  const { bank, doing, stage, error, setGate } = useApp();
  const { typed, shake } = useUnlock();
  const { demo, pins } = useDemoPins();
  return (
    <PinScreen
      title="Enter PIN"
      lead={
        error ??
        (demo ? (
          <>
            Demo PINs: real <b>{pins[0]}</b>, fake <b>{pins[1]}</b>
          </>
        ) : (
          'Enter your 6 digit PIN.'
        ))
      }
      bad={Boolean(error)}
      shake={shake}
      onDone={typed}
      busy={doing === 'open'}
      progress={
        doing === 'open' && <Progress stage={stage} asks={bank!.asks} wallet={bank!.walletName} />
      }
      extra={<TextButton onClick={() => setGate('home')}>Back to home</TextButton>}
    />
  );
}
