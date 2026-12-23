import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { api, isUnreachable } from '@/shared/api/client';
import { readDevice, writeDevice } from '@/shared/lib/device-store';

const KEY = 'features.garden';
/** 적어 둔 값이 없는 첫 실행에서 홈이 기다리는 시간 */
const WAIT = 1_000;
/** 켜 둔 채 쓰는 독자에게도 끈 것이 닿게 다시 묻는 간격 */
const STALE = 10 * 60_000;

/** 지금 화면이 쓰는 값. `undefined`면 아직 모른다. */
let garden: boolean | undefined;
/** 서버가 마지막으로 준 값 — 화면이 보이는 동안에는 쓰지 않고 들고만 있는다 */
let latest: boolean | undefined;
let askedAt = 0;
let started = false;
const listeners = new Set<() => void>();

function settle(value: boolean) {
  if (garden === value) return;
  garden = value;
  listeners.forEach((listener) => listener());
}

async function ask() {
  askedAt = Date.now();
  try {
    const features = await api<{ garden?: unknown }>('/features', {
      anonymous: true,
      timeoutMs: 5_000,
    });
    latest = features.garden === true;
  } catch (error) {
    /** 못 받은 것은 답이 아니다 — 적어 둔 값을 지킨다. 404는 마당이 없는 옛 서버의 답이다. */
    if (isUnreachable(error)) return;
    latest = false;
  }
  await writeDevice(KEY, latest);
  if (garden === undefined) settle(latest);
}

/** 앱이 켜질 때 한 번 부른다. */
export function startFeatures() {
  if (started) return;
  started = true;

  const timer = setTimeout(() => {
    if (garden === undefined) settle(false);
  }, WAIT);
  void readDevice<boolean>(KEY).then((stored) => {
    if (stored === null || garden !== undefined) return;
    clearTimeout(timer);
    settle(stored);
  });
  void ask();

  /** 바꾸는 것은 앱이 화면 뒤로 물러난 때뿐이다 — 보고 있는 홈이 다른 홈으로 바뀌지 않게 */
  AppState.addEventListener('change', (next) => {
    if (next === 'background' && latest !== undefined) settle(latest);
    if (next === 'active' && Date.now() - askedAt > STALE) void ask();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * 서버에서 끄고 켜는 홈의 마당. 꺼지면 홈은 책 줄·'이번 주'·'오늘 다시 볼 문장'의 배치로
 * 돌아가고 기록은 그대로 남는다. `isWaiting` 동안에는 어느 홈도 그리지 않는다.
 */
export function useGarden() {
  const value = useSyncExternalStore(subscribe, () => garden);
  return { garden: value === true, isWaiting: value === undefined };
}
