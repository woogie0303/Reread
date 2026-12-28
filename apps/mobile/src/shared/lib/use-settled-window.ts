import { useSyncExternalStore } from 'react';
import { Dimensions } from 'react-native';

/** iOS가 바뀐 글자 크기로 화면의 글자를 모두 다시 잴 때까지 */
const SETTLE = 500;

let settled = Dimensions.get('window');
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

Dimensions.addEventListener('change', ({ window }) => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    settled = window;
    listeners.forEach((listener) => listener());
  }, SETTLE);
});

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * 창의 크기와 글자 배율. 글자 배율로 배치를 바꾸는 화면은 `useWindowDimensions` 대신 이걸
 * 쓴다 — 배치와 글자(`useFontScale`)가 한 번에 다시 그려져야 한다.
 */
export function useSettledWindow() {
  return useSyncExternalStore(subscribe, () => settled);
}

export function useFontScale(): number {
  return useSyncExternalStore(subscribe, () => settled.fontScale);
}
