import { useCallback, useEffect, useState } from 'react';

import { readDevice, writeDevice } from '@/shared/lib/device-store';

const KEY = 'garden.hints';

type Told = { turn?: true; move?: true };

/**
 * 손짓은 눈에 보이지 않아서 한 번씩만 알려 준다 — 돌리기는 처음 만질 때까지, 옮기기는 첫
 * 물건을 놓은 뒤에 한 번. 기기마다 한 번이면 된다.
 */
export function useHints() {
  /** 읽기 전에는 이미 아는 것으로 친다 — 안내가 떴다 사라지지 않게 */
  const [told, setTold] = useState<Told>({ turn: true, move: true });
  useEffect(() => {
    let live = true;
    void readDevice<Told>(KEY).then((value) => {
      if (live) setTold(value ?? {});
    });
    return () => {
      live = false;
    };
  }, []);

  const tell = useCallback((what: keyof Told) => {
    setTold((old) => {
      if (old[what]) return old;
      const next = { ...old, [what]: true as const };
      void writeDevice(KEY, next);
      return next;
    });
  }, []);
  return { told, tell };
}
