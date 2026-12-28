/**
 * Reread의 색.
 *
 * 바탕은 **종이색**이고, 그 위의 색은 뜻마다 하나씩이다.
 *
 * - 안개 남색(`primary`) — 누를 수 있는 것, 지금 보는 것
 * - 풀빛(`read`) — 읽은 것: 진도 막대, 읽은 날
 * - 꿀색(`again`) — 다시 만난 표현
 * - 산호(`heart`) — 마음에 든 문장
 *
 * 한동안 포인트 색 하나(테라코타)가 이 넷을 다 말했다. 진하고 붉은 색이 화면마다
 * 서 있어 문장보다 먼저 보였고, 버튼과 '다시 만났다'가 같은 색이라 뜻이 갈리지 않았다.
 *
 * 채우는 색과 글자색을 나눈다. 연한 판 위의 글은 채우는 색으로 쓰면 4.5:1에 못 미쳐서,
 * 글과 아이콘은 언제나 `...Text`를 쓴다.
 *
 * 알파 헬퍼는 원색(primitive)에서만 파생된다.
 *
 * 웹(`apps/web`)과는 이제 갈라진다 — 두 앱을 잇는 코드는 원래 없었고(교차 import
 * 0, 공유 패키지 없음) 값도 이미 서로 어긋나 있었다. 모바일이 실제로 백엔드에
 * 붙어 있는 쪽이라 여기가 앞선다.
 */

/** 잉크 위에 얹는 흰색 */
export const onInk = (a: number) => `rgba(255,255,255,${a})`;
/** 종이 위의 먹 — 따뜻한 먹색 */
export const slate = (a: number) => `rgba(28,25,21,${a})`;
/** 중립 채움 — 종이에 맞춘 따뜻한 회색 */
export const neutral = (a: number) => `rgba(120,113,108,${a})`;
/** 포인트 색 — 안개 남색 */
export const accent = (a: number) => `rgba(90,110,156,${a})`;
/** 꿀색 — 사진 위에서 고른 표현 */
export const honey = (a: number) => `rgba(244,199,102,${a})`;
/** 잉크를 덮개로 쓸 때 — 뷰파인더 위, 시트 뒤 */
export const ink = (a: number) => `rgba(22,19,15,${a})`;

export const color = {
  /* --- brand ---------------------------------------------------------- */
  primary: '#5A6E9C',
  /** 종이나 연한 판 위의 글자와 아이콘 */
  primaryText: '#4C5E89',
  /** 버튼 아래의 두께, 켜진 탭의 글자 */
  primaryStrong: '#43547D',
  /** 아직 누를 수 없는 버튼 */
  primaryOff: '#C9D0E0',
  primaryBg: accent(0.08),
  primaryBgSoft: accent(0.05),
  primaryTint: '#E8ECF6',
  primaryLine: accent(0.3),
  /** 흰 버튼 아래의 두께 */
  primaryEdge: '#D3DAEB',

  /* --- 뜻이 있는 색 ---------------------------------------------------- */
  /** 읽은 것. `fill`은 종이와 회색 판 위에서 3:1을 넘는다 */
  read: {
    fill: '#669849',
    edge: '#55823B',
    track: '#EBE5D8',
    text: '#3E7240',
    /** 읽지 않은 날의 자리 */
    none: '#E6DECF',
    bg: '#EAF3DD',
  },
  /** 고른 표현과 다시 만난 것. `mark`는 문장 속 표현 뒤에 칠하는 형광펜이다 */
  again: {
    bg: '#FBEFD2',
    text: '#8A5A00',
    fill: '#F4C766',
    edge: '#D9A63A',
    mark: '#FBE3A6',
    /** `fill` 위의 글자 */
    ink: '#3D2A00',
  },
  /** 마음에 든 것 */
  heart: '#B0503A',
  heartBg: '#FBE6E0',
  /** `heartBg` 위의 작은 글자(4.5:1 넘게) */
  heartText: '#A84A34',
  /** 책장의 나무 */
  wood: { fill: '#CFA373', edge: '#A97C55' },

  /* --- text -----------------------------------------------------------
   * 종이 위 대비비를 재서 잡은 값이다. 정보를 지닌 글은 전부 4.5:1을 넘는다.
   * 예전에는 meta가 2.88, assistive가 1.83이어서 "그 책을 찾지 못했어요" 같은
   * 오류 문구를 읽을 수 없었다.
   */
  text: {
    primary: '#1C1915',
    neutral: slate(0.88),
    body: slate(0.76),
    secondary: slate(0.68),
    /** 날짜·쪽수·개수처럼 작지만 사실을 지닌 글 — 종이 4.84 / 회색판 4.70 */
    meta: slate(0.62),
    /** 아이콘·스피너 전용(3.12:1). **글자에는 쓰지 않는다** — 자리 글자도 `meta`다. */
    assistive: slate(0.48),
    onInk: '#FFFFFF',
    onInkStrong: onInk(0.92),
    onInkBody: onInk(0.9),
    onInkMuted: onInk(0.6),
    onInkSecondary: onInk(0.55),
    onInkMeta: onInk(0.55),
    onInkAssistive: onInk(0.45),
  },

  /* --- surface -------------------------------------------------------- */
  surface: {
    /** 종이 — 앱의 바탕 */
    base: '#FDFBF7',
    alt: '#F6F1E6',
    /** 카드는 바탕보다 한 겹 밝다 — 선이 아니라 밝기로 떠오른다 */
    card: '#FFFFFF',
    /** 잉크 — 지금 집중해야 할 것 하나에만 쓴다 */
    ink: '#16130F',
    /** 찍은 쪽을 보는 동안의 바탕 — 종이보다 먼저 눈에 띄지 않게 물러난다 */
    dim: '#37312A',
    /** 촬영된 책 페이지. 바탕보다 어두워야 '사진 속 종이'로 읽힌다 */
    page: '#EDE9E1',
    /** 카드 아래의 두께 — 책 한 권이 놓인 것처럼 */
    edge: '#E9DEC8',
    /** 캔버스 배경(디자인 문서의 바깥 여백) */
    canvas: '#1C1915',
  },

  /* --- fill / line ---------------------------------------------------- */
  fill: {
    subtle: neutral(0.05),
    default: neutral(0.08),
    normal: neutral(0.1),
    bold: neutral(0.18),
    onInk: onInk(0.08),
    onInkStrong: onInk(0.1),
  },
  border: {
    /** 카드의 테두리 */
    card: '#F0E8D8',
    hairline: neutral(0.1),
    subtle: neutral(0.14),
    default: neutral(0.18),
    strong: neutral(0.24),
    onInk: onInk(0.12),
  },

  /* --- status --------------------------------------------------------- */
  status: {
    positive: '#0E8A3E',
    positiveText: '#0A6E31',
    positiveBg: 'rgba(14,138,62,0.1)',
    cautionary: '#B25E00',
    cautionaryEdge: '#944E00',
    negative: '#C62828',
    negativeBg: 'rgba(198,40,40,0.08)',
  },
} as const;

/**
 * 화면의 좌우 여백. 값 하나뿐인 것이 요점이다 —
 *
 * 한동안 헤더는 24, 본문은 화면마다 20이나 24였다. 4px 차이는 한 화면만 보면
 * 보이지 않지만, 뒤로가기 화살표가 그 아래 글보다 4px 밖에 서 있고 화면을
 * 옮길 때마다 글이 좌우로 흔들린다. 여백은 눈에 띄는 순간 이미 틀린 것이라,
 * 고를 수 있게 두지 않고 한 값으로 못 박는다.
 *
 * 카드 안쪽 여백은 여기 없다 — 그건 카드가 제 크기에 맞춰 정한다.
 */
export const gutter = 20;

/**
 * 떠 있는 그림자가 아니라 **책 한 권의 두께**다 — 번지지 않는 단이 아래로만 보인다.
 * 번지는 그림자는 정말 떠 있는 것(크게 세운 표지)에만 쓴다.
 */
export const ledge = (tone: string, height = 4) => ({
  boxShadow: `0px ${height}px 0px ${tone}`,
});

/** 흰 카드의 겉모습. 목록의 줄처럼 `Card`로 감쌀 수 없는 자리도 같은 것을 쓴다 */
export const cardSurface = {
  backgroundColor: color.surface.card,
  borderRadius: 22,
  borderWidth: 1,
  borderColor: color.border.card,
  ...ledge(color.surface.edge),
} as const;

export const shadow = {
  cover: {
    shadowColor: '#1C1915',
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 6,
  },
} as const;
