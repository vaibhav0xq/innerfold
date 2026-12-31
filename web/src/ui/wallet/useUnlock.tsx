import { useCallback, useEffect, useState } from 'react';
import { DEMO_FAKE, DEMO_PIN, DemoLedger } from '../../core/demo';
import { useApp } from '../../state/app';

export function useDemoPins() {
  const demo = useApp().bank?.kind === 'demo';
  const [pins, setPins] = useState<[string, string]>([DEMO_PIN, DEMO_FAKE]);
  useEffect(() => {
    if (demo) void DemoLedger.pins().then(setPins);
  }, [demo]);
  return {
    demo,
    pins,
    changed: pins[0] !== DEMO_PIN || pins[1] !== DEMO_FAKE,
    reset: () => {
      DemoLedger.reset();
      setPins([DEMO_PIN, DEMO_FAKE]);
    },
  };
}

export function useUnlock() {
  const { bank, run, show } = useApp();
  const [shake, setShake] = useState(0);
  const typed = useCallback(
    async (pin: string) => {
      const opened = await run('open', (on) => bank!.open(pin, on));
      if (opened) show(opened, pin);
      else setShake((s) => s + 1);
    },
    [bank, run, show],
  );
  return { typed, shake };
}
