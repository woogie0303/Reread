import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { api, isUnreachable } from '@/shared/api/client';
import { readDevice, writeDevice } from '@/shared/lib/device-store';

const KEY = 'features.garden';
const WAIT = 5_000;
/**
 * 적어 둔 값이 없는 첫 실행. 쉬던 서버는 깨는 데 1분쯤 걸리므로 그동안은 실패로 보이지 않고 조용히
 * 다시 묻는다. 한 번을 길게 기다리지 않는 것은 답 없이 매달린 연결 하나에 1분을 다 쓰지 않기 위해서다.
 */
const FIRST = { most: 70_000, each: 20_000, gap: 4_000 };
/** 켜 둔 채 쓰는 독자에게도 끈 것이 닿게 다시 묻는 간격 */
const STALE = 10 * 60_000;

/** 지금 화면이 쓰는 값. `undefined`면 아직 모르고, 오류면 알아내지 못했다. */
let garden: boolean | Error | undefined;
/** 서버가 마지막으로 준 값 — 화면이 보이는 동안에는 쓰지 않고 들고만 있는다 */
let latest: boolean | undefined;
let askedAt = 0;
let started = false;
const listeners = new Set<() => void>();

function settle(value: boolean | Error | undefined) {
  if (garden === value) return;
  garden = value;
  listeners.forEach((listener) => listener());
}

const known = () => typeof garden === 'boolean';
const rest = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** 마지막에 시작한 물음. 앞의 것은 다시 묻기를 그만둔다 */
let turn = 0;

async function ask() {
  const mine = ++turn;
  const began = Date.now();
  askedAt = began;
  for (;;) {
    try {
      const features = await api<{ garden?: unknown }>('/features', {
        anonymous: true,
        timeoutMs: known() ? WAIT : FIRST.each,
      });
      latest = features.garden === true;
      break;
    } catch (error) {
      /** 404는 마당이 없는 옛 서버의 답이다 */
      if (!isUnreachable(error)) {
        latest = false;
        break;
      }
      /** 못 받은 것은 답이 아니다 — 적어 둔 값을 지킨다 */
      if (known() || mine !== turn) return;
      if (Date.now() - began + FIRST.gap >= FIRST.most) {
        settle(error as Error);
        return;
      }
      await rest(FIRST.gap);
      if (known() || mine !== turn) return;
    }
  }
  await writeDevice(KEY, latest);
  if (!known()) settle(latest);
}

/** 앱이 켜질 때 한 번 부른다. */
export function startFeatures() {
  if (started) return;
  started = true;

  void readDevice<boolean>(KEY).then((stored) => {
    if (stored !== null && !known()) settle(stored);
    void ask();
  });

  /** 바꾸는 것은 앱이 화면 뒤로 물러난 때뿐이다 — 보고 있는 홈이 다른 홈으로 바뀌지 않게 */
  AppState.addEventListener('change', (next) => {
    if (next === 'background' && latest !== undefined) settle(latest);
    if (next !== 'active') return;
    if (garden instanceof Error) retry();
    else if (Date.now() - askedAt > STALE) void ask();
  });
}

/** 알아내지 못했을 때 다시 묻는다 */
function retry() {
  settle(undefined);
  void ask();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * 서버에서 끄고 켜는 홈의 마당. 꺼지면 홈은 책 줄·'이번 주'·'오늘 다시 볼 문장'의 배치로
 * 돌아가고 기록은 그대로 남는다.
 *
 * 적어 둔 값이 없는 첫 실행에서는 답이 올 때까지 `isWaiting`이고, 1분 남짓 다시 물어도 닿지
 * 못하면 `error`다. 그동안 옛 홈을 먼저 보이지 않는다 — 책은 그대로 쓰고 마당 자리만 비워 둔다.
 */
export function useGarden() {
  const value = useSyncExternalStore(subscribe, () => garden);
  /** 첫 안내를 읽는 사이에 못 알아냈으면 홈이 설 때 새로 묻는다 — 오류부터 보이지 않게 */
  useEffect(() => {
    if (garden instanceof Error) retry();
  }, []);
  return {
    garden: value === true,
    isWaiting: value === undefined,
    error: value instanceof Error ? value : undefined,
    retry,
  };
}
