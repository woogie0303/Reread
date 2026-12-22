import * as SecureStore from 'expo-secure-store';

/**
 * '읽은 날이 더 있어요?'에 답한 기록. 이 기기에만 둔다 — 안 읽었다고 넘긴 날은 우리가
 * 모을 까닭이 없다.
 */
export type FillPrompt = {
  /** 마지막으로 답한 날 — 그날은 다시 묻지 않는다 */
  answeredOn?: string;
  /** 다시 묻지 않을 날들 */
  passed: string[];
};

const KEY = 'reading.fillPrompt';
/** 서버가 채워 주는 날은 지난 이레뿐이라 그보다 오래된 것은 들고 있을 일이 없다 */
const KEEP = 14;

const listeners = new Set<(prompt: FillPrompt) => void>();

/** 달력에서 취소한 날도 떠 있는 홈이 바로 알아야 한다 — 저장소는 바뀐 것을 알려주지 않는다 */
export function onFillPrompt(
  listener: (prompt: FillPrompt) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function readFillPrompt(): Promise<FillPrompt> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<FillPrompt>) : {};
    return {
      answeredOn: parsed.answeredOn,
      passed: Array.isArray(parsed.passed) ? parsed.passed : [],
    };
  } catch {
    return { passed: [] };
  }
}

/** 이 날들은 다시 묻지 않는다. `answeredOn`을 주면 그날은 더 묻지 않는다. */
export async function passFillDays(
  days: string[],
  answeredOn?: string,
): Promise<void> {
  const before = await readFillPrompt();
  const next: FillPrompt = {
    answeredOn: answeredOn ?? before.answeredOn,
    passed: [...new Set([...before.passed, ...days])].sort().slice(-KEEP),
  };
  listeners.forEach((listener) => listener(next));
  try {
    await SecureStore.setItemAsync(KEY, JSON.stringify(next));
  } catch {
    /* 못 적으면 다음에 한 번 더 물을 뿐이다 */
  }
}

/** 로그아웃·계정 삭제 — 다음에 들어온 독자의 날이 아니다 */
export async function clearFillPrompt(): Promise<void> {
  listeners.forEach((listener) => listener({ passed: [] }));
  await SecureStore.deleteItemAsync(KEY).catch(() => undefined);
}
