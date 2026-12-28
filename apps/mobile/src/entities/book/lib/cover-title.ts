/**
 * 그림 표지에 적을 제목의 글자 크기를 고른다.
 *
 * 줄은 화면이 나눈다. 여기서는 낱말이 중간에 끊기지 않고 자리에 다 들어가는 가장 큰
 * 크기를 어림으로 고를 뿐이고, 어림이 빗나가도 넘친 글은 말줄임이 된다.
 */

/** 부제와 괄호는 표지에 쓰지 않는다 */
export const shortTitle = (title: string) =>
  title.replace(/\s*[:：(（[].*$/, '').trim() || title;

export const isHangul = (title: string) => /[가-힣]/.test(title);

/** 글자 하나의 폭(글자 크기의 몇 배). 넉넉하게 잡아 모자라는 쪽으로는 틀리지 않게 한다 */
function widthOf(ch: string): number {
  if (/[\u1100-\u11ff\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(ch))
    return 0.95;
  if (/[mwMW]/.test(ch)) return 0.9;
  if (/[A-Z]/.test(ch)) return 0.72;
  if (/[iljtfr.,'’ ]/.test(ch)) return 0.38;
  return 0.57;
}
const measure = (text: string) =>
  [...text].reduce((sum, ch) => sum + widthOf(ch), 0);

function countLines(title: string, em: number) {
  let lines = 1;
  let used = 0;
  for (const word of title.split(/\s+/)) {
    const w = measure(word);
    /** 한 낱말이 한 줄을 넘으면 이 크기로는 낱말이 끊긴다 */
    if (w > em) return Infinity;
    if (used === 0) used = w;
    else if (used + widthOf(' ') + w <= em) used += widthOf(' ') + w;
    else {
      lines += 1;
      used = w;
    }
  }
  return lines;
}

export const LINE = 1.2;

export function fitTitle(
  title: string,
  width: number,
  room: number,
  sizes: readonly number[],
) {
  const fit = (size: number) => ({
    size,
    lines: Math.max(1, Math.floor(room / (size * LINE))),
  });
  for (const size of sizes) {
    const { lines } = fit(size);
    if (countLines(title, width / size) <= lines) return { size, lines };
  }
  return fit(sizes[sizes.length - 1]);
}
