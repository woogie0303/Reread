/**
 * 읽은 날의 목록을 마당 한 장으로 짠다. 땅은 책 한 권이고 그 위에 풀이 덮였다.
 *
 * 칸 (i, j)는 뒤 모서리가 (0, 0)이고 앞 모서리가 (n, n)이다. 물건의 그림은 같은 시점에서
 * 한 장씩 그려 둔 것이라 발이 닿는 자리만 맞추면 어디에 놓아도 어긋나지 않는다.
 */

/** 물건 그림에서 한 칸의 반 폭과, 발이 닿는 높이를 정하는 값 — 그림을 구운 카메라에서 왔다 */
const CELL = 240 * Math.SQRT1_2;
const RISE = 240 * Math.cos(Math.PI / 6);
/** 땅과 화면 가장자리 사이 */
const PAD = 14;
/** 풀이 흘러내린 길이와 땅의 두께 */
const GRASS = 9;
const DEEP = 25;

export type PieceName =
  | 'tree1'
  | 'tree2'
  | 'tree3'
  | 'flowers1'
  | 'flowers2'
  | 'books'
  | 'lamp'
  | 'bench'
  | 'house'
  | 'tuft'
  | 'pebble'
  | 'stones'
  | 'fenceX'
  | 'fenceZ'
  | 'shelf'
  | 'sprout-awake'
  | 'sprout-happy'
  | 'sprout-sleep';

/** 그림의 원래 크기와 바닥이 놓인 높이 */
const wide = (name: PieceName) =>
  name === 'house' || name === 'shelf'
    ? 720
    : name.startsWith('sprout')
      ? 600
      : 480;
const high = (name: PieceName) => (name.startsWith('sprout') ? 660 : 600);
const foot = (name: PieceName) =>
  name.startsWith('sprout') ? 330 + 0.95 * RISE : 300 + 0.8 * RISE;

export type Piece = {
  key: string;
  name: PieceName;
  /** 이 물건이 읽은 날이면 그날. 울타리, 돌, 풀은 읽은 날로 세지 않는다. */
  day?: string;
  /** 발이 닿는 자리 */
  x: number;
  y: number;
  /** 그림이 놓일 상자 */
  left: number;
  top: number;
  width: number;
  height: number;
};

export type Garden = {
  width: number;
  height: number;
  /** 한 칸의 반 폭 */
  half: number;
  /** 땅의 윤곽 — 그림자를 이 안에서만 그린다 */
  outline: string;
  land: string;
  flats: Piece[];
  /** 뒤에서 앞으로 */
  pieces: Piece[];
  /** 새싹과 책장의 발과 키 */
  sprout: Spot;
  shelf: Spot;
};

export type Spot = { x: number; y: number; size: number };

const hash = (n: number) => {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
};

/**
 * 무엇이 생기는지는 날짜('YYYY-MM-DD')로 정한다 — 닷새마다 다섯 가지가 순서를 바꿔 한 번씩
 * 나온다. 같은 날은 어느 기기에서 언제 봐도 같은 것이다.
 */
export function kindOf(day: string): PieceName {
  const d = Math.round(Date.parse(day) / 86_400_000);
  const left = ['tree', 'flowers', 'books', 'lamp', 'bench'] as const;
  const rest = [...left] as (typeof left)[number][];
  let h = hash(Math.floor(d / 5));
  let pick: (typeof left)[number] = 'tree';
  for (let i = 0; i <= d % 5; i++) {
    pick = rest.splice(h % rest.length, 1)[0];
    h = Math.floor(h / 5);
  }
  if (pick === 'tree') return `tree${(1 + (hash(d) % 3)) as 1 | 2 | 3}`;
  if (pick === 'flowers') return `flowers${(1 + (hash(d) % 2)) as 1 | 2}`;
  return pick;
}

/** 책장이 앞 모서리에서 떨어진 칸 */
const SHELF = { i: 0.76, j: 2.42, scale: 0.9 };

/** 물건이 들어갈 칸을 고른다. 땅은 다 들어가는 가장 작은 크기다. */
function lay(count: number, withShelf: boolean) {
  const kept = (i: number, j: number, n: number) =>
    withShelf && i === n - Math.ceil(SHELF.i) && j === n - Math.ceil(SHELF.j);

  for (let n = 3; ; n++) {
    /** 앞 모서리의 이만큼은 새싹 자리다 */
    const corner = n < 8 ? 2 : Math.round(n / 4);
    const free: [number, number][] = [];
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        if ((i < n - corner || j < n - corner) && !kept(i, j, n))
          free.push([i, j]);
    if (free.length < count) continue;

    /** 대각선의 돌길 — 남는 칸이 있는 만큼만 뒤로 이어진다 */
    const path = new Set<number>();
    for (let k = n - 1; k >= n - corner; k--) path.add(k);
    let spare = free.length - count;
    for (let k = n - corner - 1; k >= 0 && spare > 0; k--, spare--) path.add(k);

    const middle = (n - 1) / 2;
    const far = ([i, j]: [number, number]) =>
      Math.hypot(i - middle, j - middle);
    const cells = free
      .filter(([i, j]) => i !== j || !path.has(i))
      .sort((a, b) => far(a) - far(b) || a[0] - b[0] || a[1] - b[1]);
    return {
      n,
      corner,
      path: [...path],
      cells: cells.slice(0, count),
      rest: cells.slice(count),
    };
  }
}

type Point = readonly [number, number];

/**
 * @param days 읽은 날, 오래된 날부터
 * @param houses 책을 다 읽은 날 — 그날 것은 집이 된다
 */
export function layGarden({
  days,
  houses,
  width,
  withShelf,
}: {
  days: string[];
  houses: ReadonlySet<string>;
  width: number;
  withShelf: boolean;
}): Garden {
  const { n, corner, path, cells, rest } = lay(days.length, withShelf);
  const half = (width / 2 - PAD) / n;
  const f = half / CELL;
  /** 칸이 잘게 나뉘면 울타리를 빼고 물건을 조금 키운다 */
  const big = n > 9;
  const tall = Math.max(34, half * (big ? 3.4 : 1.45));
  const height = Math.ceil(tall + n * half + DEEP + 20);
  const at = (i: number, j: number, z = 0): Point => [
    width / 2 + (i - j) * half,
    tall + ((i + j) * half) / 2 + z,
  ];

  const place = (
    key: string,
    name: PieceName,
    i: number,
    j: number,
    scale: number,
    day?: string,
  ): Piece & { depth: number } => {
    const [x, y] = at(i, j);
    const k = f * scale;
    return {
      key,
      name,
      day,
      x,
      y,
      left: x - (wide(name) * k) / 2,
      top: y - foot(name) * k,
      width: wide(name) * k,
      height: high(name) * k,
      depth: i + j,
    };
  };

  const pieces = cells.map(([i, j], k) => {
    const day = days[k];
    const done = houses.has(day);
    return place(
      day,
      done ? 'house' : kindOf(day),
      i + 0.5,
      j + 0.5,
      big ? (done ? 1.7 : 1.12) : 1,
      day,
    );
  });
  rest.forEach(([i, j], k) =>
    pieces.push(
      place(
        `rest${k}`,
        k % 3 === 1 ? 'pebble' : 'tuft',
        i + 0.5,
        j + 0.5,
        1.25,
      ),
    ),
  );

  if (!big) {
    const e = 0.1;
    const round = Math.min(0.7, 26 / half) > 0.3;
    for (let k = 0; k < n; k++) {
      /** 둥근 모서리에 걸리는 울타리는 짧게 */
      const [mid, scale] =
        round && k === n - 1
          ? [k + 0.36, 0.8]
          : round && k === 0
            ? [k + 0.62, 0.8]
            : [k + 0.5, 1];
      for (const back of [
        place(`backX${k}`, 'fenceX', mid, e, scale),
        place(`backZ${k}`, 'fenceZ', e, mid, scale),
      ])
        pieces.push({ ...back, depth: back.depth - 9 });
      if (k > 0 && k < n - corner)
        pieces.push(
          place(`frontX${k}`, 'fenceX', k + 0.5, n - e, 1),
          place(`frontZ${k}`, 'fenceZ', n - e, k + 0.5, 1),
        );
    }
  }

  const size = 0.8 * (n === 3 ? 1.12 : corner === 2 ? 1.28 : corner * 0.7);
  const home = n - corner / 2;
  pieces.push(place('sprout', 'sprout-awake', home, home, size));
  if (withShelf)
    pieces.push(place('shelf', 'shelf', n - SHELF.i, n - SHELF.j, SHELF.scale));
  pieces.sort((a, b) => a.depth - b.depth);

  const spot = (i: number, j: number, scale: number): Spot => {
    const [x, y] = at(i, j);
    return { x, y, size: f * scale * 240 };
  };
  const outline = shape(at, n, half, 0);

  return {
    width,
    height,
    half,
    outline,
    land: drawLand({ at, n, half, tall, width, height, outline }),
    flats: path.map((k) => place(`path${k}`, 'stones', k + 0.5, k + 0.5, 1)),
    pieces,
    sprout: spot(home, home, size),
    shelf: spot(n - SHELF.i, n - SHELF.j, SHELF.scale),
  };
}

type At = (i: number, j: number, z?: number) => Point;

const p = ([x, y]: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;
/** 모서리를 둥글린 정도(칸) */
const bend = (half: number) => Math.min(0.7, 26 / half);

/** z만큼 내려간 높이에서 자른 땅의 윤곽. `e`만큼 바깥으로 넓힌다. */
function shape(at: At, n: number, half: number, z: number, e = 0): string {
  const r = bend(half);
  const v: Point[] = [
    [-e, -e],
    [n + e, -e],
    [n + e, n + e],
    [-e, n + e],
  ];
  const toward = (a: Point, b: Point): Point => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [a[0] + ((b[0] - a[0]) * r) / l, a[1] + ((b[1] - a[1]) * r) / l];
  };
  return (
    [0, 1, 2, 3]
      .map((k) => {
        const [a, b, c] = [v[k], v[(k + 1) % 4], v[(k + 2) % 4]];
        const from = p(at(...toward(b, a), z));
        const to = p(at(...toward(b, c), z));
        return `${k ? 'L' : 'M'}${from}Q${p(at(...b, z))} ${to}`;
      })
      .join('') + 'Z'
  );
}

/** 땅 한 장. 왼쪽 면은 밝고 오른쪽 면은 그늘이다. */
function drawLand({
  at,
  n,
  half,
  tall,
  width,
  height,
  outline,
}: {
  at: At;
  n: number;
  half: number;
  tall: number;
  width: number;
  height: number;
  outline: string;
}): string {
  const r = bend(half);
  const mid = width / 2;

  /** 윤곽을 z0에서 z1까지 내려 그은 옆면 — 볼록한 모양이라 위, 아래, 사이의 네모면 된다 */
  const slab = (z0: number, z1: number, e: number) => {
    const side = (n + 2 * e) * half - (r * half) / 2;
    const [, y0] = at(0, n, z0);
    const [, y1] = at(0, n, z1);
    return `${shape(at, n, half, z0, e)}${shape(at, n, half, z1, e)}M${(mid - side).toFixed(1)} ${y0.toFixed(1)}H${(mid + side).toFixed(1)}V${y1.toFixed(1)}H${(mid - side).toFixed(1)}Z`;
  };
  const lit = (id: string, left: string, right: string) =>
    `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${mid - half * r * 0.7}" y1="0" x2="${mid + half * r * 0.7}" y2="0"><stop offset="0" stop-color="${left}"/><stop offset="1" stop-color="${right}"/></linearGradient>`;

  /** 바닥의 그림자 — 흐림 필터 대신 옅은 겹을 쌓는다 */
  const shadow = Array.from({ length: 14 }, (_, k) => 0.35 - k * 0.05)
    .map(
      (e) =>
        `<path d="${shape(at, n, half, DEEP + 8, (e * 26) / half - 0.05)}" fill="#403A28" fill-opacity="0.02"/>`,
    )
    .join('');

  /** 책장(冊張)의 결 */
  let sheets = '';
  for (let z = GRASS + 3; z < DEEP - 4; z += 3.4)
    sheets += `<path d="${shape(at, n, half, z)}" fill="none" stroke="url(#sheet)" stroke-width="0.7"/>`;

  /** 앞쪽 두 변을 따라 흘러내린 풀 */
  const count = Math.round((n * half) / 5.2);
  const edge: Point[] = [];
  for (let k = 0; k <= count; k++) edge.push(at((k / count) * n, n));
  for (let k = 1; k <= count; k++) edge.push(at(n, n - (k / count) * n));
  let blades = '';
  edge.forEach(([x, y], k) => {
    const off = Math.abs(x - mid);
    if (off > n * half - r * half * 0.8) return;
    const t = off / half;
    const top = y - (t < r * 0.7 ? ((r * 0.7 - t) * half * 0.72) / 2 : 0);
    const drop = GRASS * (0.62 + (hash(k + 3) % 45) / 100);
    blades += `M${(x - 4.1).toFixed(1)} ${(top - 4).toFixed(1)}h8.2v4a4.1 ${drop.toFixed(1)} 0 0 1-8.2 0Z`;
  });

  let checks = '';
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      if ((i + j) % 2)
        checks += `M${p(at(i, j))}L${p(at(i + 1, j))}L${p(at(i + 1, j + 1))}L${p(at(i, j + 1))}Z`;
  let tufts = '';
  if (n <= 9)
    for (let k = 0; k < n * n * 3; k++) {
      const [x, y] = at(
        ((hash(k * 3 + 1) % 1000) / 1000) * n,
        ((hash(k * 7 + 2) % 1000) / 1000) * n,
      );
      tufts += `M${(x - 1.6).toFixed(1)} ${(y - 2.2).toFixed(1)}l1.6 2.2 1.6-2.2`;
    }

  const lip = 2.4 / half;
  return `<svg viewBox="0 0 ${width} ${height}"><defs>${lit('cover', '#6C80B0', '#50628F')}${lit('paper', '#FFFBF0', '#E7DCC6')}${lit('sheet', '#EADFC9', '#D2C4A8')}${lit('grass', '#93C56F', '#79AD5B')}<linearGradient id="top" gradientUnits="userSpaceOnUse" x1="0" y1="${tall}" x2="0" y2="${tall + n * half}"><stop offset="0" stop-color="#B9DE90"/><stop offset="1" stop-color="#A9D47F"/></linearGradient><clipPath id="ground"><path d="${outline}"/></clipPath></defs>${shadow}<path d="${slab(DEEP - 4, DEEP, lip)}" fill="url(#cover)"/><path d="${slab(3, DEEP - 4, 0)}" fill="url(#paper)"/>${sheets}<path d="${blades}" fill="url(#grass)"/><path d="${outline}" fill="url(#top)"/><g clip-path="url(#ground)"><path d="${checks}" fill="#FFFFDC" fill-opacity="0.13"/><path d="${tufts}" fill="none" stroke="#609646" stroke-opacity="0.38" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
}
