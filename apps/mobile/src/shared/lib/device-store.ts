import * as SecureStore from 'expo-secure-store';

/**
 * 이 기기에만 적어 두는 작은 값. 읽거나 적지 못해도 앱이 멈출 일은 아니라서 실패를 던지지
 * 않는다 — 못 읽으면 없는 것과 같다. 한 값은 2KB를 넘기지 않는다(키체인의 한도).
 */
export async function readDevice<T>(key: string): Promise<T | null> {
  try {
    const raw = await SecureStore.getItemAsync(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** 적기와 지우기는 부른 차례대로 끝낸다 — 늦게 끝난 적기가 지운 값을 되살리지 않게 */
let queue: Promise<void> = Promise.resolve();
function inTurn(work: () => Promise<void>): Promise<void> {
  queue = queue.then(work).catch(() => undefined);
  return queue;
}

export function writeDevice(key: string, value: unknown): Promise<void> {
  return inTurn(() => SecureStore.setItemAsync(key, JSON.stringify(value)));
}

export function clearDevice(key: string): Promise<void> {
  return inTurn(() => SecureStore.deleteItemAsync(key));
}
