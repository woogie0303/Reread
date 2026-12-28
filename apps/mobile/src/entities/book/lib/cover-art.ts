/**
 * 진짜 표지가 없는 책의 그림 표지 — 장면 8 × 색 6 × 작은 변화.
 *
 * 그림은 우리가 그린 도형이고 화면 밖의 것을 받아오지 않는다. 폭 130짜리 표지의
 * 왼쪽 **아래**가 원점이라 y는 바닥에서 잰 높이다(위로 갈수록 음수).
 *
 * **장면과 색의 차례를 바꾸면 안 된다.** 차례가 곧 책마다 정해지는 번호라서,
 * 끼워 넣거나 순서를 바꾸면 이미 있는 책의 표지가 모두 바뀐다.
 */

/** bg 바탕, ink 제목, sun 해나 달, a·b·c 먼 곳부터 가까운 곳, d 가장 진한 것, l 가장 밝은 것, p 도드라지는 것 */
type Tone = {
  name: string;
  bg: string;
  ink: string;
  sun: string;
  a: string;
  b: string;
  c: string;
  d: string;
  l: string;
  p: string;
};

/** n 장면 안의 세부(0~2), f 좌우 뒤집기, s 해의 자리(0~2), moon 해 대신 달 */
export type CoverPick = {
  scene: number;
  tone: number;
  n: number;
  f: number;
  s: number;
  moon: number;
};

type Scene = {
  name: string;
  /** 해나 달이 뜨는 장면인지 */
  sky?: boolean;
  art: (t: Tone, v: CoverPick) => string;
  /** 창문처럼 안쪽만 보여야 하는 장면의 가림 모양 */
  clip?: (v: CoverPick) => string;
};

const TONES: Tone[] = [
  {
    name: '숲',
    bg: '#3F5C58',
    ink: '#FBF5E6',
    sun: '#F1DDB4',
    a: '#7FA58B',
    b: '#648C74',
    c: '#527A66',
    d: '#2B413F',
    l: '#F3EBDA',
    p: '#E3A98C',
  },
  {
    name: '모래',
    bg: '#EAD9B0',
    ink: '#43352A',
    sun: '#DE9C77',
    a: '#C9BE8C',
    b: '#8FA98C',
    c: '#6F9080',
    d: '#5C4638',
    l: '#FFFDF6',
    p: '#DE9C77',
  },
  {
    name: '밤',
    bg: '#4C5E88',
    ink: '#FBF5E6',
    sun: '#F1DDB4',
    a: '#8695BC',
    b: '#6C7CA8',
    c: '#3D4C79',
    d: '#2A365C',
    l: '#F3EBDA',
    p: '#F4C766',
  },
  {
    name: '살구',
    bg: '#EBC9B8',
    ink: '#4A3028',
    sun: '#FBEBD2',
    a: '#D9A893',
    b: '#A9BFA0',
    c: '#7FA187',
    d: '#6B4A40',
    l: '#FFF8EC',
    p: '#C9705C',
  },
  {
    name: '하늘',
    bg: '#C4D6DF',
    ink: '#2C3F4C',
    sun: '#FFF6E0',
    a: '#9DBBC9',
    b: '#7C9FB2',
    c: '#5F859B',
    d: '#3B5768',
    l: '#FFFDF6',
    p: '#E9A583',
  },
  {
    name: '자두',
    bg: '#6E5873',
    ink: '#FBF1E6',
    sun: '#F3D3B0',
    a: '#AF97B1',
    b: '#917698',
    c: '#543D5A',
    d: '#3A2A3F',
    l: '#F6E9E2',
    p: '#E8A493',
  },
];

/** 땅과 물은 바깥(-30~160)까지 그려 작게 줄여도 옆이 비지 않는다. y는 바닥에서 잰 높이 */
const wave = (y: number, h: number, c: string) =>
  `<path d="M-30 ${-y}${[0, 1, 2, 3].map((k) => `q12 ${-h} 24 0t24 0`).join('')}V40H-30z" fill="${c}"/>`;
const hill = (y0: number, y1: number, y2: number, c: string) =>
  `<path d="M-30 ${-y0}Q30 ${-y1} 75 ${-(y1 + y2) / 2 + 6}T160 ${-y2}V40H-30z" fill="${c}"/>`;
const pine = (x: number, y: number, h: number, c: string, t: string) =>
  `<path d="M${x} ${-y - h}l${h * 0.24} ${h * 0.42}h${-h * 0.09}l${h * 0.17} ${h * 0.5}h${-h * 0.64}l${h * 0.17} ${-h * 0.5}h${-h * 0.09}z" fill="${c}"/><rect x="${x - 2}" y="${-y - h * 0.09}" width="4" height="10" fill="${t}"/>`;
const round = (x: number, y: number, r: number, c: string, t: string) =>
  `<rect x="${x - 2.5}" y="${-y - r}" width="5" height="${r + 4}" rx="2" fill="${t}"/><ellipse cx="${x}" cy="${-y - r * 1.7}" rx="${r}" ry="${r * 1.18}" fill="${c}"/>`;
const home = (x: number, y: number, k: number, t: Tone) =>
  `<g transform="translate(${x} ${-y}) scale(${k})"><rect x="-15" y="-24" width="30" height="24" fill="${t.l}"/><path d="M-21-21 0-41 21-21l-4 4L0-33-17-17z" fill="${t.d}"/><rect x="-5" y="-14" width="10" height="14" rx="5" fill="${t.p}"/></g>`;

const SCENES: Scene[] = [
  {
    name: '언덕',
    sky: true,
    art: (t, v) =>
      hill(56, 84, 76, t.a) +
      (v.n === 0
        ? home(92, 60, 0.8, t)
        : v.n === 1
          ? round(88, 62, 12, t.c, t.d) + round(106, 60, 9, t.b, t.d)
          : '') +
      hill(26, 60, 34, t.b) +
      (v.n === 2
        ? `<path d="M46 6V-34a17 17 0 0 1 34 0V6z" fill="${t.d}"/><path d="M55 6V-37M63 6V-46M71 6V-37" stroke="${t.sun}" stroke-width="2.4"/>`
        : '') +
      hill(4, 24, 14, t.c),
  },
  {
    name: '바다',
    sky: true,
    art: (t, v) =>
      wave(50, 5, t.a) +
      (v.n === 0
        ? `<path d="M62-96V-50H32z" fill="${t.l}"/><path d="M66-88V-50H90z" fill="${t.p}"/><path d="M28-47H96L84-33H40z" fill="${t.d}"/>`
        : v.n === 1
          ? `<path d="M78 0 87-68h16L112 0z" fill="${t.l}"/><path d="M85.500-54h19l1.800 13H83.700zM81.900-26h26.200l1.800 13H80.100z" fill="${t.p}"/><rect x="87" y="-79" width="16" height="11" fill="${t.sun}"/><path d="M84-78 95-89l11 11z" fill="${t.d}"/>`
          : `<path d="M20-20C22-48 52-54 72-42 88-32 98-34 104-50c8 6 12 0 18-4-2 14-6 34-26 38z" fill="${t.d}"/><circle cx="38" cy="-31" r="2.200" fill="${t.l}"/><path d="M46-54c-2-8-8-9-13-8M46-54c0-9 6-12 12-11" stroke="${t.l}" stroke-width="3" fill="none" stroke-linecap="round"/>`) +
      wave(28, 5, t.b) +
      wave(10, 4, t.c),
  },
  {
    name: '산',
    sky: true,
    art: (t, v) => {
      const m = (x: number, w: number, h: number, c: string) =>
        `<path d="M${x - w} 10 ${x}${-h} ${x + w} 10z" fill="${c}"/><path d="M${x}${-h}l${w * 0.27} ${(h + 10) * 0.27}-${w * 0.13}-${h * 0.06}-${w * 0.14} ${h * 0.1}-${w * 0.13}-${h * 0.1}-${w * 0.14} ${h * 0.06}z" fill="${t.l}"/>`;
      return (
        (v.n === 0
          ? m(88, 74, 84, t.a) + m(34, 70, 64, t.b)
          : v.n === 1
            ? m(65, 88, 92, t.a)
            : m(20, 60, 66, t.a) + m(112, 62, 74, t.a) + m(64, 62, 54, t.b)) +
        hill(16, 34, 20, t.c) +
        (v.n === 1
          ? pine(24, 14, 36, t.d, t.d) + pine(42, 12, 27, t.d, t.d)
          : '')
      );
    },
  },
  {
    name: '나무',
    sky: true,
    art: (t, v) =>
      hill(36, 60, 46, t.a) +
      (v.n === 0
        ? pine(24, 22, 62, t.c, t.d) +
          pine(106, 20, 68, t.c, t.d) +
          pine(84, 28, 40, t.b, t.d)
        : v.n === 1
          ? `<path d="M61 4c4-18 3-30 1-48h9c-2 18-2 30 2 48z" fill="${t.d}"/><path d="M66-30 84-46" stroke="${t.d}" stroke-width="4" stroke-linecap="round"/>${[
              [48, -58, 21],
              [82, -60, 22],
              [65, -76, 22],
            ]
              .map(
                ([x, y, r]) =>
                  `<circle cx="${x}" cy="${y}" r="${r}" fill="${t.b}"/>`,
              )
              .join('')}${[
              [46, -62],
              [72, -80],
              [88, -58],
              [64, -56],
            ]
              .map(
                ([x, y]) =>
                  `<circle cx="${x}" cy="${y}" r="3.600" fill="${t.p}"/>`,
              )
              .join('')}`
          : round(28, 24, 15, t.c, t.d) +
            round(62, 18, 20, t.b, t.d) +
            round(100, 24, 16, t.c, t.d)) +
      hill(12, 30, 18, v.n === 1 ? t.c : t.b),
  },
  {
    name: '창문',
    art: (t, v) =>
      `<rect x="25" y="-98" width="80" height="82" rx="${v.n === 1 ? 40 : 6}" fill="${t.d}"/><g clip-path="url(#w)"><rect x="31" y="-92" width="68" height="70" fill="${t.a}"/><circle cx="${v.f ? 50 : 82}" cy="-70" r="10" fill="${t.sun}"/>${hill(36, 54, 40, t.b).replace(/V40/, 'V0')}</g><path d="M65-92V-22M31-55H99" stroke="${t.d}" stroke-width="4"/>${v.n === 0 ? `<path d="M31-92h20c0 26-6 42-20 50zM99-92H79c0 26 6 42 20 50z" fill="${t.l}"/>` : ''}<rect x="16" y="-20" width="98" height="8" rx="3" fill="${t.l}"/>${v.n === 2 ? `<path d="M38-36h18l-3 16H41z" fill="${t.p}"/><path d="M47-36c-10-4-12-12-10-18 8 2 11 8 10 18zM47-36c0-10 4-16 11-18 1 8-2 15-11 18z" fill="${t.c}"/>` : `<path d="M74-20v-6h26v6zM77-26v-6h22v6z" fill="${t.p}"/><rect x="77" y="-32" width="22" height="6" fill="${t.l}"/><path d="M77-32h22" stroke="${t.d}" stroke-width="1.500"/>`}`,
    clip: (v) =>
      `<rect x="31" y="-92" width="68" height="70" rx="${v.n === 1 ? 34 : 2}"/>`,
  },
  {
    name: '밤 도시',
    sky: true,
    art: (t, v) => {
      const H = [
          [52, 78, 60, 88, 46],
          [70, 44, 86, 56, 74],
          [40, 62, 50, 72, 84],
        ][v.n],
        w = (x: number, y: number) =>
          `<rect x="${x}" y="${y}" width="5" height="7" rx="1" fill="${t.p === t.d ? t.l : '#F6D58A'}"/>`;
      return (
        H.map(
          (h, i) =>
            `<rect x="${i * 27 - 6 - (i === 0 ? 24 : 0)}" y="${-h}" width="${25 + (i === 0 || i === 4 ? 24 : 0)}" height="${h + 40}" fill="${i % 2 ? t.d : t.c}"/>${i % 2 ? `<path d="M${i * 27 - 6}${-h}l12.500-10 12.500 10z" fill="${t.d}"/>` : ''}${[0, 1, 2, 3].flatMap((r) => [0, 1].map((k) => (-h + 10 + r * 15 < -14 && (i * 3 + r * 5 + k * 2 + v.n) % 4 ? w(i * 27 - 1 + k * 10, -h + 10 + r * 15) : ''))).join('')}`,
        ).join('') +
        `<rect x="-30" y="-8" width="190" height="48" fill="${t.b}"/>`
      );
    },
  },
  {
    name: '꽃',
    art: (t, v) => {
      const fl = (x: number, h: number, r: number, c: string, k: number) =>
        `<path d="M${x} 6Q${x + 5}${-h / 2} ${x}${-h}" stroke="${t.b === c ? t.d : t.b}" stroke-width="3.500" fill="none"/><path d="M${x + 1}${-h * 0.4}q15-3 17-17-15 1-17 17z" fill="${t.b}"/>${k ? `<path d="M${x - r}${-h - r}q${r * 0.5} ${r * 0.5} ${r * 0.5} ${r * 0.1}q${r * 0.4}-${r * 0.7} ${r * 0.5}-${r * 0.7}q${r * 0.1} 0 ${r * 0.5} ${r * 0.7}q0 ${r * 0.4} ${r * 0.5}-${r * 0.1}q${r * 0.2} ${r * 2}-${r} ${r * 2}t-${r}-${r * 2}z" fill="${c}"/>` : `${[0, 1, 2, 3, 4, 5].map((i) => `<ellipse cx="${x}" cy="${-h - r * 0.72}" rx="${r * 0.4}" ry="${r * 0.56}" fill="${c}" transform="rotate(${i * 60} ${x} ${-h})"/>`).join('')}<circle cx="${x}" cy="${-h}" r="${r * 0.36}" fill="${t.sun === c ? t.p : t.sun}"/>`}`;
      return (
        (v.n === 0
          ? fl(30, 52, 16, t.l, 0) +
            fl(66, 76, 20, t.p, 0) +
            fl(102, 46, 17, t.l, 0)
          : v.n === 1
            ? fl(36, 60, 16, t.p, 1) +
              fl(68, 80, 17, t.l, 1) +
              fl(99, 54, 15, t.p, 1)
            : fl(65, 66, 29, t.l, 0)) + hill(10, 24, 14, t.c)
      );
    },
  },
  {
    name: '길',
    sky: true,
    art: (t, v) =>
      hill(54, 72, 62, t.a) +
      (v.n === 1 ? home(98, 54, 0.7, t) : '') +
      `<path d="M-30-46Q40-62 160-50V40H-30z" fill="${t.b}"/><path d="M69-54C88-46 32-34 46-22 60-10 96-6 92 40H18C14 6 6-12 20-24 34-36 74-44 66-54z" fill="${t.l}"/>` +
      (v.n === 0
        ? pine(108, 26, 44, t.c, t.d) + pine(16, 36, 30, t.c, t.d)
        : v.n === 1
          ? round(108, 14, 12, t.c, t.d)
          : `<rect x="102" y="-52" width="4" height="50" rx="2" fill="${t.d}"/><path d="M86-50h28l7 6-7 6H86z" fill="${t.p}"/>`),
  },
];

/** 띄어쓰기, 문장부호, 대소문자가 달라도 같은 책이면 같은 값 */
const keyOf = (title: string, author: string) =>
  `${title}|${author}`
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}|]/gu, '');

/** 제목과 지은이로 그림을 정한다 — 같은 책은 어느 기기에서나 같은 표지다 */
export function pickCover(title: string, author: string): CoverPick {
  let h = 2166136261;
  for (const ch of keyOf(title, author))
    h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 16777619);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h = (h ^ (h >>> 16)) >>> 0;
  const take = (n: number) => {
    const r = h % n;
    h = Math.floor(h / n);
    return r;
  };
  return {
    scene: take(SCENES.length),
    tone: take(TONES.length),
    n: take(3),
    f: take(2),
    s: take(3),
    moon: take(2),
  };
}

/** 서버가 책에 적어 둔 번호(0~1727)를 그림으로. 나누는 차례가 서버와 같아야 한다. */
export function coverOfNumber(art: number): CoverPick {
  /** 깨진 값이면 첫 그림 — 표지 하나 때문에 화면이 죽으면 안 된다 */
  let rest = Number.isInteger(art) && art > 0 ? art : 0;
  const take = (n: number) => {
    const r = rest % n;
    rest = Math.floor(rest / n);
    return r;
  };
  const moon = take(2);
  const s = take(3);
  const f = take(2);
  const n = take(3);
  const tone = take(TONES.length);
  return { scene: rest % SCENES.length, tone, n, f, s, moon };
}

export const coverTone = (pick: CoverPick) => TONES[pick.tone];

/** 그림의 폭. 높이는 부르는 쪽의 비율을 따른다 */
export const ART_WIDTH = 130;

/** 제목을 뺀 그림 전체를 SVG로 — 모서리는 바깥 상자가 자른다 */
export function coverArt(pick: CoverPick, height: number, zoom: number) {
  const t = TONES[pick.tone];
  const scene = SCENES[pick.scene];
  const x = [30, 65, 100][pick.s];
  const y = pick.s === 1 ? -92 : -88;
  const sun = !scene.sky
    ? ''
    : pick.moon
      ? `<path transform="translate(${x} ${y})" d="M3-13a13 13 0 1 0 10 18A11 11 0 0 1 3-13z" fill="${t.sun}"/>`
      : `<circle cx="${x}" cy="${y}" r="14" fill="${t.sun}"/>`;
  const mirror = pick.f ? 'translate(130 0) scale(-1 1)' : 'translate(0 0)';
  const clip = scene.clip
    ? `<defs><clipPath id="w">${scene.clip(pick)}</clipPath></defs>`
    : '';
  return `<svg viewBox="0 0 ${ART_WIDTH} ${height}">${clip}<rect width="${ART_WIDTH}" height="${height}" fill="${t.bg}"/><g transform="translate(${65 - 65 * zoom} ${height}) scale(${zoom})"><g transform="${mirror}">${sun}${scene.art(t, pick)}</g></g><rect x="6" width="1.5" height="${height}" fill="#fff" opacity="0.22"/></svg>`;
}
