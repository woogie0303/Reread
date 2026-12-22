import { useCallback, useMemo, useRef } from 'react';

/**
 * 저장 버튼을 빠르게 두 번 눌러도 한 번만 보낸다.
 *
 * `loading`은 다음 그리기에서야 버튼을 막아서, 그 사이의 두 번째 누름은 그대로 통과한다.
 * `take()`는 바로 잠그고 이미 잠겨 있으면 거짓을 준다. 화면을 떠나는 일이면 성공한 뒤에도
 * 풀지 않는다 — 화면이 넘어가는 동안에도 버튼은 눌린다.
 */
export function useSubmitLock() {
  const locked = useRef(false);
  const take = useCallback(() => {
    if (locked.current) return false;
    locked.current = true;
    return true;
  }, []);
  const release = useCallback(() => {
    locked.current = false;
  }, []);
  return useMemo(() => ({ take, release }), [take, release]);
}
