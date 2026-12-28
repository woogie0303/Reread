export const LATER = '잠시 후 다시 시도해 주세요.';

/**
 * 독자에게 그대로 보여도 되는 글인가. 우리가 쓴 말은 한국어이고, 서버의 틀이나 기기가 던지는
 * 글('Internal server error')은 영어다.
 */
export const isSpoken = (text: unknown): text is string =>
  typeof text === 'string' && /[가-힣]/.test(text);

/** 오류를 독자에게 할 말로. 화면은 `error.message`를 바로 쓰지 않는다 */
export function saidBy(error: unknown, fallback = LATER): string {
  const text = error instanceof Error ? error.message : undefined;
  return isSpoken(text) ? text : fallback;
}
