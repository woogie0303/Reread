import type { ImageSourcePropType } from 'react-native';

export const HOUSE = 'house';

/**
 * 물건의 이름과 상점 그림. `kind`는 서버와 맞춘 이름이라 바꾸지 않는다. 3D 모양은
 * `modules/garden-view`가 같은 이름으로 들고 있다. 여기 없는 것은 이 앱이 모르는
 * 새 물건이다 — 상점에서 숨긴다.
 */
const KINDS: Record<string, { name: string; art: ImageSourcePropType }> = {
  flowers1: {
    name: '꽃밭',
    art: require('@/assets/images/shop/flowers1.webp'),
  },
  tree1: { name: '나무', art: require('@/assets/images/shop/tree1.webp') },
  stones: { name: '돌길', art: require('@/assets/images/shop/stones.webp') },
  tuft: { name: '들풀', art: require('@/assets/images/shop/tuft.webp') },
  flowers2: {
    name: '라일락',
    art: require('@/assets/images/shop/flowers2.webp'),
  },
  tree3: { name: '전나무', art: require('@/assets/images/shop/tree3.webp') },
  lamp: { name: '등불', art: require('@/assets/images/shop/lamp.webp') },
  fence: { name: '울타리', art: require('@/assets/images/shop/fence.webp') },
  bench: { name: '벤치', art: require('@/assets/images/shop/bench.webp') },
  books: { name: '책 더미', art: require('@/assets/images/shop/books.webp') },
  tree2: { name: '열매나무', art: require('@/assets/images/shop/tree2.webp') },
  pond: { name: '연못', art: require('@/assets/images/shop/pond.webp') },
  [HOUSE]: { name: '집', art: require('@/assets/images/shop/house.webp') },
};

export const kindOf = (kind: string) =>
  Object.hasOwn(KINDS, kind) ? KINDS[kind] : undefined;

/** 마당이 VoiceOver에 읽어 줄 이름 */
export const KIND_NAMES: Record<string, string> = {
  ...Object.fromEntries(
    Object.entries(KINDS).map(([kind, { name }]) => [kind, name]),
  ),
  shelf: '책장',
};
