import { useSyncExternalStore } from 'react';

/**
 * 방금 남긴 기록. 홈으로 돌아왔을 때 책갈피가 옮겨 가는 것을 보이고, 쉬다 온 독자를 반긴다.
 * 한 번 보면 지운다 — 다음에 열면 보통 홈이다. 저장하지 않는다.
 */
export type JustSaved = {
  bookId: string;
  /** 'YYYY-MM-DD' — 날이 바뀌면 방금이 아니다 */
  day: string;
  from: number;
  to: number;
  /** 사흘 넘게 쉬다가 남긴 기록인지 */
  rested: boolean;
};

let current: JustSaved | null = null;
const listeners = new Set<() => void>();

export function setJustSaved(next: JustSaved | null) {
  if (current === next) return;
  current = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useJustSaved = () =>
  useSyncExternalStore(subscribe, () => current);
