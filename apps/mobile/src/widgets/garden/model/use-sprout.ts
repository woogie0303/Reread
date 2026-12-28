import { useIsFocused } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';

import type { Garden } from '@/entities/garden/model/types';
import type { ItemSummary } from '@/entities/lexical-item/api/item.api';
import { isAsleep, newsOf, seenOf } from '../lib/news';
import { useSeenGarden } from './use-seen-garden';

/** 새싹의 짧은 말이 머무는 시간 */
const SAY_MS = 4200;
/** 화면이 자리 잡은 뒤에 말한다 */
const SETTLE_MS = 600;

/** 새싹은 한 번에 하나만 말한다. */
export type Speech = { kind: 'say'; text: string } | { kind: 'ask' } | null;

const NONE: ReadonlySet<string> = new Set();

/**
 * 새싹이 지금 무슨 말을 하는지와, 이번에 새로 열린 물건.
 *
 * 앞의 것이 먼저다: 지난번에 본 뒤로 생긴 일 → 잠 → 오늘의 물음 → 아직 읽은 날이 없을 때의 말.
 * 책이 없으면 '책 추가하기'가 이 모두보다 앞이다(`GardenHome`).
 */
export function useSprout({
  garden,
  hasBooks,
  reader,
  ask,
  askSeen,
  askReady,
  onNews,
}: {
  garden: Garden | undefined;
  hasBooks: boolean;
  reader: string | undefined;
  ask: ItemSummary | undefined;
  askSeen: boolean;
  askReady: boolean;
  /** 말을 시작할 때 — 새싹이 기뻐한다 */
  onNews: () => void;
}) {
  const focused = useIsFocused();
  const { seen, moved, keep } = useSeenGarden(reader);
  const [shout, setShout] = useState<string | null>(null);
  const [woken, setWoken] = useState(false);
  const [fresh, setFresh] = useState(NONE);

  /** 놓고 옮기는 일로는 바뀌지 않는 것만 견준다 */
  const now = garden ? JSON.stringify(seenOf(garden)) : undefined;
  const last = useMemo(
    () =>
      seen
        ? JSON.stringify({
            readDays: seen.readDays,
            lastReadOn: seen.lastReadOn,
            open: seen.open,
            houses: seen.houses,
          })
        : seen,
    [seen],
  );
  const settled = !moved && now === last;

  useEffect(() => {
    if (!focused || !garden || seen === undefined || settled) return;
    const timer = setTimeout(() => {
      const news = moved ? null : newsOf(seen, garden);
      keep(seenOf(garden));
      if (!news) return;
      if (news.fresh.length)
        setFresh((old) => new Set([...old, ...news.fresh]));
      setShout(news.text);
      onNews();
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [focused, garden, keep, moved, onNews, seen, settled]);

  /** 아직 읽은 날이 없는 독자에게 한 번. 띄워 두면 새싹이 걷지 못한다 */
  const greeted = useRef(false);
  const isNew = focused && settled && hasBooks && garden?.readDays === 0;
  useEffect(() => {
    if (!isNew || greeted.current) return;
    const timer = setTimeout(() => {
      greeted.current = true;
      setShout('읽은 날마다 씨앗을 하나 받아요');
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [isNew]);

  useEffect(() => {
    if (!shout) return;
    const timer = setTimeout(() => setShout(null), SAY_MS);
    return () => clearTimeout(timer);
  }, [shout]);

  const asleep =
    Boolean(garden && isAsleep(garden.lastReadOn, garden.today)) &&
    !woken &&
    !shout;
  const speech: Speech =
    !garden || !hasBooks
      ? null
      : shout
        ? { kind: 'say', text: shout }
        : asleep || !askReady || !settled || !ask || askSeen
          ? null
          : { kind: 'ask' };

  return {
    focused,
    asleep,
    speech,
    fresh,
    clearFresh: () => setFresh(NONE),
    wake: () => setWoken(true),
  };
}
