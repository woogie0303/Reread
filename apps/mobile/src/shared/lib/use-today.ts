import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { dayKey, msToTomorrow } from './date';

/** 오늘('YYYY-MM-DD'). 앱으로 돌아올 때와, 켜 둔 채 자정을 넘길 때 바뀐다. */
export function useToday(): string {
  const [today, setToday] = useState(() => dayKey());
  useEffect(() => {
    let midnight: ReturnType<typeof setTimeout>;
    const sync = () => {
      setToday(dayKey());
      clearTimeout(midnight);
      midnight = setTimeout(sync, msToTomorrow());
    };
    sync();
    /** 기기가 자는 동안에는 시계가 멈춘다 — 돌아올 때 다시 맞춘다 */
    const app = AppState.addEventListener('change', (next) => {
      if (next === 'active') sync();
    });
    return () => {
      clearTimeout(midnight);
      app.remove();
    };
  }, []);
  return today;
}
