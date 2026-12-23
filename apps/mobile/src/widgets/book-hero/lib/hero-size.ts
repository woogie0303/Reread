const COVER = { width: 130, height: 200 };
const SMALLEST = 88;
const GAP = 16;
const TITLE = 24;
const SMALLEST_TITLE = 15;
export const TITLE_SCALE = 1.6;
const CAPTURE_SCALE = 1.3;
/** 찍기 버튼의 글을 뺀 폭, 글의 폭, 사이, 적기 버튼 */
const ACTIONS = { frame: 53, label: 74, gap: 8, write: 44 };

/** 글자 크기에 견준 글자의 폭 — 세리프 굵은 글씨를 어림한 값 */
const widthOf = (letter: string) =>
  /[mwMW]/.test(letter)
    ? 0.9
    : /[a-z]/.test(letter)
      ? /[fijlrt]/.test(letter)
        ? 0.38
        : 0.57
      : /[A-Z]/.test(letter)
        ? 0.74
        : 0.56;

/** 띄어쓰기에서만 줄이 바뀌는 글의 가장 긴 낱말. 한글은 글자 사이에서도 바뀐다. */
const longestWord = (title: string) =>
  Math.max(
    0,
    ...(title.match(/[A-Za-zÀ-ɏ0-9'’]+/g) ?? []).map((word) =>
      [...word].reduce((sum, letter) => sum + widthOf(letter), 0),
    ),
  );

/**
 * 좁은 화면이나 큰 글자에서 버튼 둘이 표지 밑에 깔리지 않게 표지를 줄이고, 긴 낱말이
 * 중간에서 끊기지 않게 제목을 줄인다. 보통 폭에서는 표지 130, 제목 24 그대로다.
 */
export function heroSize(width: number, fontScale: number, title: string) {
  const fixed = ACTIONS.frame + ACTIONS.gap + ACTIONS.write;
  const buttons = fixed + ACTIONS.label * Math.min(fontScale, CAPTURE_SCALE);
  const cover = Math.round(
    Math.min(COVER.width, Math.max(SMALLEST, width - GAP - buttons)),
  );
  const word = longestWord(title) * Math.min(fontScale, TITLE_SCALE);
  const left = width - GAP - cover;
  return {
    cover: {
      width: cover,
      height: Math.round((cover * COVER.height) / COVER.width),
    },
    /** 표지를 다 줄이고도 모자라면 찍기 버튼의 글자가 덜 커진다 */
    captureScale: Math.min(
      CAPTURE_SCALE,
      Math.max(1, (left - fixed) / ACTIONS.label),
    ),
    title: Math.max(
      SMALLEST_TITLE,
      word > 0 ? Math.min(TITLE, Math.floor(left / word)) : TITLE,
    ),
  };
}
