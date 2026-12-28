/**
 * 진짜 표지가 없는 책의 그림 표지. 그림은 앱이 그리고, 서버는 어느 그림인지 번호 하나만 정한다.
 *
 * 번호(0~1727)에는 장면 8 × 색 6 × 세부 3 × 좌우 2 × 해·달의 자리 3 × 해·달 2가 이 차례로
 * 들어 있다. 앱이 같은 규칙으로 풀어 그리므로 **차례와 수를 바꾸면 이미 있는 책의 표지가 모두
 * 바뀐다.** 새 장면은 뒤에 붙이는 것도 안 된다 — 번호의 뜻을 새로 정해야 한다.
 */
const SCENES = 8;
const TONES = 6;
const PAIRS = SCENES * TONES;
/** 장면과 색을 뺀 작은 변화의 수 — 세부 3 × 좌우 2 × 자리 3 × 해·달 2 */
const DETAILS = 36;
export const COVER_ARTS = PAIRS * DETAILS;

/** 바로 앞에 더한 몇 권과는 더 멀리 떨어뜨린다 — 책장에서 이웃하기 때문이다 */
const NEAR = 4;

/** 고를 때 치르는 값. 소수로 더하면 비길 때 순서가 흔들려 열 배 한 정수로 센다. */
const COST = { scene: 20, nearScene: 30, tone: 15, nearTone: 18, pair: 400 };

type Named = { title: string; author: string };

/** 띄어쓰기, 기호, 전각 글자가 달라도 같은 책이면 같은 값에서 시작한다 */
function hashOf({ title, author }: Named): number {
  const key = `${title}|${author}`
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}|]/gu, '');
  let h = 2166136261;
  for (const letter of key) h = Math.imul(h ^ letter.codePointAt(0)!, 16777619);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** 다른 책을 보지 않고 제목과 지은이로만 정한 번호 */
export function ownCoverArt(book: Named): number {
  let rest = hashOf(book);
  const take = (count: number) => {
    const value = rest % count;
    rest = Math.floor(rest / count);
    return value;
  };
  const scene = take(SCENES);
  const tone = take(TONES);
  const detail = take(3);
  const flip = take(2);
  const place = take(3);
  const moon = take(2);
  return (
    (((scene * TONES + tone) * 3 + detail) * 2 + flip) * 6 + place * 2 + moon
  );
}

const pairOf = (art: number) => Math.floor(art / DETAILS);

/**
 * 이 독자의 책장에서 가장 덜 쓴 장면과 색을 고른다. 비기면 제목으로 정해진 차례를 따른다.
 * `had`는 이미 정해진 번호들이고, 맨 뒤가 바로 앞에 더한 책이다.
 */
export function chooseCoverArt(book: Named, had: readonly number[]): number {
  const cost = {
    scene: new Array<number>(SCENES).fill(0),
    tone: new Array<number>(TONES).fill(0),
    pair: new Array<number>(PAIRS).fill(0),
  };
  had.forEach((art, index) => {
    const pair = pairOf(art);
    const near = had.length - index <= NEAR;
    cost.scene[Math.floor(pair / TONES)] +=
      COST.scene + (near ? COST.nearScene : 0);
    cost.tone[pair % TONES] += COST.tone + (near ? COST.nearTone : 0);
    cost.pair[pair] += COST.pair;
  });

  const own = ownCoverArt(book);
  let best = 0;
  let low = Infinity;
  for (let step = 0; step < PAIRS; step++) {
    /** 19는 48과 서로소라 모든 짝을 한 번씩 지난다 */
    const pair = (pairOf(own) + step * 19) % PAIRS;
    const total =
      cost.scene[Math.floor(pair / TONES)] +
      cost.tone[pair % TONES] +
      cost.pair[pair];
    if (total < low) {
      low = total;
      best = pair;
    }
  }
  return best * DETAILS + (own % DETAILS);
}

export type Shelved = Named & {
  id: string;
  cover?: string;
  coverArt?: number | null;
};

/** 0도 쓰는 번호다 — 없는 것은 값이 없거나 null일 때뿐이다 */
export const hasCoverArt = (book: { coverArt?: number | null }) =>
  typeof book.coverArt === 'number';

/**
 * 아직 번호가 없는 책들의 번호. `books`는 더한 차례대로 선 그 독자의 책 전부다.
 *
 * 책장이 같으면 누가 언제 불러도 답이 같다 — 동시에 불러도 잠그지 않는 까닭이다. 진짜 표지가
 * 있는 책도 번호를 받지만(표지를 못 불러올 때 쓴다), 보이지 않는 그림이라 '쓴 그림'으로 세지
 * 않는다.
 */
export function missingCoverArts(
  books: readonly Shelved[],
): Map<string, number> {
  const chosen = new Map<string, number>();
  const artOf = (book: Shelved) => book.coverArt ?? chosen.get(book.id);
  books.forEach((book, index) => {
    if (hasCoverArt(book)) return;
    /** 뒤에 더한 책을 앞에 세운다 — 맨 뒤 네 권이 '바로 앞에 더한 책'이 되게 */
    const had = [...books.slice(index + 1), ...books.slice(0, index)]
      .filter((other) => !other.cover)
      .map(artOf)
      .filter((art) => art !== undefined);
    chosen.set(book.id, chooseCoverArt(book, had));
  });
  return chosen;
}
