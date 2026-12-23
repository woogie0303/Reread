import type { Segment } from './segments';

/** 표현 앞에 남겨 둘 글자 수 — 두 줄짜리 자리에서 표현이 첫 줄에 보인다 */
const LEAD = 22;

/** 긴 문장을 고른 표현의 조금 앞에서 시작하게 자른다. 뒤는 화면이 줄 수로 자른다. */
export function aroundMark(segments: Segment[], lead = LEAD): Segment[] {
  const at = segments.findIndex((seg) => seg.mark);
  if (at < 1) return segments;
  const before = segments
    .slice(0, at)
    .map((seg) => seg.text)
    .join('');
  if (before.length <= lead * 1.4) return segments;
  const tail = before.slice(-lead);
  /** 낱말 가운데서 자르지 않는다 */
  const cut = tail.indexOf(' ');
  return [
    { text: `…${cut < 0 ? tail : tail.slice(cut + 1)}` },
    ...segments.slice(at),
  ];
}
