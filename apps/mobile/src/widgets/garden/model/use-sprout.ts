import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import type { ItemSummary } from '@/entities/lexical-item/api/item.api';
import { freshDays, isAsleep, wasAsleep } from '../lib/days';
import { GROW_MS } from '../ui/growing-piece';
import { useSeenGarden } from './use-seen-garden';

/** 새싹의 짧은 말이 머무는 시간 */
const SAY_MS = 4200;
/** 화면이 자리 잡은 뒤에 자란다 */
const SETTLE_MS = 350;

/** 새싹은 한 번에 하나만 말한다. */
export type Speech = { kind: 'say'; text: string } | { kind: 'ask' } | null;

/**
 * 마당에 무엇이 새로 생겼고 새싹이 지금 무슨 말을 하는지.
 *
 * 앞의 것이 먼저다: 마당을 처음 보는 독자에게 하는 말 → 오늘 생긴 것 → 잠 → 오늘의 물음 →
 * 아직 읽은 날이 없을 때의 말. 책이 없으면 '책 추가하기'가 이 모두보다 앞이다(`GardenHome`).
 */
export function useSprout({
  days,
  hasBooks,
  reader,
  today,
  ask,
  askSeen,
  askReady,
}: {
  days: string[] | undefined;
  hasBooks: boolean;
  reader: string | undefined;
  today: string;
  ask: ItemSummary | undefined;
  askSeen: boolean;
  askReady: boolean;
}) {
  const reduce = useReducedMotion();
  const { seen, moved, keep } = useSeenGarden(reader);
  const [focused, setFocused] = useState(false);
  const [growing, setGrowing] = useState(false);
  const [shout, setShout] = useState<string | null>(null);
  const [woken, setWoken] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => {
        setFocused(false);
        setGrowing(false);
        setShout(null);
      };
    }, []),
  );

  const fresh = useMemo(
    () => new Set(days && !moved ? freshDays(days, seen ?? null, today) : []),
    [days, moved, seen, today],
  );

  useEffect(() => {
    if (!focused || !hasBooks || !days || seen === undefined) return;
    if (fresh.size === 0) {
      const same = seen?.days.join() === days.join();
      if (same) return;
      const timer = setTimeout(() => {
        if (!seen && !moved && days.length > 0)
          setShout('지금까지 읽은 날이 모두 여기 있어요');
        keep(days);
      }, 0);
      return () => clearTimeout(timer);
    }
    const start = setTimeout(() => {
      setGrowing(true);
      /** 지난 날만 채웠으면 말없이 생긴다 */
      if (fresh.has(today))
        setShout(
          wasAsleep(days, today)
            ? '다시 만나서 반가워요'
            : '오늘 하나 자랐어요',
        );
    }, SETTLE_MS);
    const end = setTimeout(
      () => {
        setGrowing(false);
        keep(days);
      },
      reduce ? SETTLE_MS + 50 : SETTLE_MS + GROW_MS + 50,
    );
    return () => {
      clearTimeout(start);
      clearTimeout(end);
    };
  }, [days, focused, fresh, hasBooks, keep, moved, reduce, seen, today]);

  useEffect(() => {
    if (!shout) return;
    const timer = setTimeout(() => setShout(null), SAY_MS);
    return () => clearTimeout(timer);
  }, [shout]);

  /** 새로 생긴 것을 아직 보이지 않았으면 물음은 기다린다 — 두 말풍선이 겹치지 않게 */
  const settled = seen?.days.join() === days?.join();
  const asleep = Boolean(days && isAsleep(days, today)) && !woken && !shout;
  const speech: Speech = !days
    ? null
    : shout
      ? { kind: 'say', text: shout }
      : asleep || !askReady || !settled
        ? null
        : ask
          ? askSeen
            ? null
            : { kind: 'ask' }
          : days.length === 0 && !seen?.grown
            ? { kind: 'say', text: '읽은 날마다 하나씩 생겨요' }
            : null;

  return {
    /** 지난번 마당을 읽기 전에는 무엇이 새것인지 몰라 그리지 않는다 */
    isReady: seen !== undefined,
    fresh,
    growing,
    asleep,
    glad: Boolean(shout),
    speech,
    wake: () => setWoken(true),
  };
}
