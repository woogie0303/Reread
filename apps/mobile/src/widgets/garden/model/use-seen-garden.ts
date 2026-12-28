import { useCallback, useEffect, useState } from 'react';

import { readDevice, writeDevice } from '@/shared/lib/device-store';
import { SEEN_GARDEN_KEY } from '@/shared/session/device-keys';
import type { SeenGarden } from '../lib/days';

type Stored = SeenGarden & { reader: string };

/**
 * 이 기기에서 마지막으로 본 마당. 무엇이 새로 생겼는지를 이것과 견주어 안다 — 기록한
 * 화면이 어디였든(쪽수, 버튼, 찍은 문장) 다음에 홈을 열 때 한 번 생기는 모습을 보인다.
 *
 * `seen`은 읽는 동안 `undefined`, 본 적이 없으면 `null`이다.
 */
export function useSeenGarden(reader: string | undefined) {
  const [stored, setStored] = useState<Stored | null>();

  useEffect(() => {
    let live = true;
    void readDevice<Stored>(SEEN_GARDEN_KEY).then((value) => {
      if (live) setStored(value);
    });
    return () => {
      live = false;
    };
  }, [reader]);

  const mine = stored?.reader === reader ? stored : null;
  const grownBefore = Boolean(mine?.grown);
  const keep = useCallback(
    (days: string[]) => {
      if (!reader) return;
      const next = { reader, days, grown: grownBefore || days.length > 0 };
      setStored(next);
      void writeDevice(SEEN_GARDEN_KEY, next);
    },
    [reader, grownBefore],
  );

  /** 익명으로 쓰다 로그인했다 — 합쳐진 기록이 한꺼번에 생기는 모습을 보이지 않는다 */
  const moved = Boolean(stored && stored.reader !== reader);
  return { seen: moved ? null : stored, moved, keep };
}
