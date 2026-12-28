import { Image, type ImageRef } from 'expo-image';
import { useEffect, useMemo, useState } from 'react';
import { PixelRatio } from 'react-native';

import type { Garden, PieceName } from '../lib/land';
import { ART } from '../ui/art';

/** 미리 풀어 둔 그림. 없는 것은 `ART`에서 그때 읽는다. */
export type ReadyArt = Partial<Record<PieceName, ImageRef>>;

/** 원본의 높이 */
const FULL = 600;
/** 크기는 몇 가지로 묶는다 — 기간을 넘길 때마다 새로 풀지 않는다 */
const STEP = 120;

const loaded = new Map<string, ImageRef>();

/**
 * 마당에 놓일 그림을 종류마다 한 번만 풀어 둔다. 한 해를 채운 마당은 물건이 삼백 개가 넘어,
 * 저마다 읽게 두면 그림자만 깔린 땅에 물건이 뒤에서부터 하나씩 나타난다.
 *
 * 다 풀기 전에는 `undefined`다. 풀지 못한 그림이 있어도 마당은 그린다.
 */
export function useReadyArt(garden: Garden): ReadyArt | undefined {
  const wanted = useMemo(() => {
    const sizes = new Map<PieceName, number>();
    for (const { name, height } of garden.pieces) {
      const px = Math.ceil((height * PixelRatio.get()) / STEP) * STEP;
      sizes.set(name, Math.min(FULL, Math.max(px, sizes.get(name) ?? 0)));
    }
    return [...sizes].map(([name, px]) => ({ name, px, key: `${name}@${px}` }));
  }, [garden]);
  const [settled, setSettled] = useState<typeof wanted>();

  useEffect(() => {
    if (wanted.every(({ key }) => loaded.has(key))) return;
    let live = true;
    void Promise.allSettled(
      wanted.map(async ({ name, px, key }) => {
        if (loaded.has(key)) return;
        loaded.set(key, await Image.loadAsync(ART[name], { maxHeight: px }));
      }),
    ).then(() => {
      if (live) setSettled(wanted);
    });
    return () => {
      live = false;
    };
  }, [wanted]);

  return useMemo(() => {
    const ready =
      settled === wanted || wanted.every(({ key }) => loaded.has(key));
    return ready
      ? Object.fromEntries(
          wanted.map(({ name, key }) => [name, loaded.get(key)]),
        )
      : undefined;
  }, [settled, wanted]);
}
