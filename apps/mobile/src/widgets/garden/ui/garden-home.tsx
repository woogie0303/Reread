import { useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Book } from '@/entities/book/model/types';
import { BookCover } from '@/entities/book/ui/book-cover';
import {
  markAskSeen,
  type ItemSummary,
} from '@/entities/lexical-item/api/item.api';
import { color, gutter } from '@/shared/config';
import { useCoverTabBar, useTabBarSpace } from '@/shared/ui';
import { layGarden } from '../lib/land';
import { useSprout } from '../model/use-sprout';
import {
  AddBubble,
  AskBubble,
  AskSentence,
  Panel,
  Say,
  sayBottom,
} from './bubbles';
import { GardenView } from './garden-view';
import { BigShelf, ROW_MAX, ShelfRow, type Rect } from './shelf-panels';

/** 펼친 판의 바깥 여백과 위 여백 */
const EDGE = 32;
const PANEL_TOP = 12;
const PANEL = 138;
/** 넓은 화면에서도 물건이 뭉개지지 않는 폭 */
const MAX_YARD = 430;
/** 고른 표지가 맨 위로 날아가는 시간 */
const FLY_MS = 480;
/** 누르는 자리의 가장 작은 변 */
const TOUCH = 44;

/**
 * 마당이 있는 홈. 위에는 읽고 있는 책이 그대로 서고, 그 아래가 화면 끝까지 마당이다.
 *
 * 마당에서 누르는 것은 셋이다 — 새싹(오늘 다시 볼 문장), 새싹 곁의 책장(읽는 책 고르기),
 * 그 밖의 마당(읽기 기록). 겹치면 말풍선, 새싹, 책장 차례로 받는다. 무엇이 펼쳐져 있을 때
 * 바깥을 누르면 닫기만 한다.
 */
export function GardenHome({
  hero,
  heroId,
  heroCover,
  others,
  days,
  houses,
  daysFailed,
  reader,
  today,
  ask,
  onOpenItem,
  onOpenRecord,
  onAddBook,
  onPickBook,
}: {
  /** 맨 위에 선 책. 읽는 책이 없으면 비운다. */
  hero: ReactNode;
  heroId: string | undefined;
  /** 그 책의 표지 — 책장에서 고른 책이 여기로 날아간다 */
  heroCover: RefObject<View | null>;
  others: Book[];
  /** 최근에 읽은 날. 불러오는 동안은 비어 있다. */
  days: string[] | undefined;
  houses: ReadonlySet<string>;
  /** 읽은 날을 못 불러왔을 때 마당 자리에 설 것 */
  daysFailed?: ReactNode;
  reader: string | undefined;
  today: string;
  ask: { ask?: ItemSummary; seen: boolean; isReady: boolean };
  onOpenItem: (id: string) => void;
  onOpenRecord: () => void;
  onAddBook: () => void;
  onPickBook: (id: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const tabBar = useTabBarSpace();
  const reduce = useReducedMotion();
  const window = useWindowDimensions();
  const hasBooks = Boolean(hero);

  const [open, setOpen] = useState<'ask' | 'shelf' | null>(null);
  const [hops, setHops] = useState(0);
  const [wobbles, setWobbles] = useState(0);
  const [floor, setFloor] = useState({ y: 0, height: 0 });
  const [panelHeight, setPanelHeight] = useState(PANEL);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [landed, setLanded] = useState(false);

  const sprout = useSprout({
    days,
    hasBooks,
    reader,
    today,
    ask: ask.ask,
    askSeen: ask.seen,
    askReady: ask.isReady,
  });
  const close = useCallback(() => setOpen(null), []);
  /** 다른 화면에 다녀오면 닫혀 있다 */
  useFocusEffect(useCallback(() => close, [close]));
  useCoverTabBar(open !== null);

  const yardWidth = Math.min(window.width - gutter * 2, MAX_YARD);
  const garden = useMemo(
    () =>
      days
        ? layGarden({ days, houses, width: yardWidth, withShelf: hasBooks })
        : null,
    [days, houses, yardWidth, hasBooks],
  );

  /** 마당은 남는 자리의 가운데에 있다가, 판이 펼쳐지면 그 아래로 비켜선다 */
  const height = garden?.height ?? 245;
  const lowered = PANEL_TOP + panelHeight - PANEL_TOP;
  const floorMin = Math.max(PANEL, hasBooks ? lowered : 180) + height + tabBar;
  const room = Math.max(floor.height, floorMin) - tabBar;
  const big = others.length > ROW_MAX;
  const moves = open === 'ask' || (open === 'shelf' && !big);
  /** 새싹의 발끝이 떠 있는 막대 위에 서는 자리. 낮은 화면에서는 이만큼 올라간다. */
  const clear =
    garden && floor.height > 0
      ? window.height - floor.y - tabBar - footOf(garden.sprout) - 6
      : Infinity;
  const rest = hasBooks
    ? Math.max(4, Math.min(clear, Math.max(48, (room - height) / 2 + 8)))
    : Math.max(150, (room - height) / 2 + 50);
  const top = moves ? Math.max(rest, lowered) : rest;

  const shift = useSharedValue(top);
  const placed = useRef(false);
  useEffect(() => {
    /** 처음 자리를 잡을 때는 움직이지 않는다 */
    const jump = !placed.current || reduce;
    placed.current = floor.height > 0;
    shift.set(
      jump
        ? top
        : withTiming(top, {
            duration: 380,
            easing: Easing.inOut(Easing.quad),
          }),
    );
  }, [floor.height, reduce, shift, top]);
  const yardStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: shift.get() }],
  }));

  const shelfHeight = Math.max(
    300,
    Math.min(room, window.height - floor.y - tabBar) - PANEL_TOP - 10,
  );

  const scroll = useRef<ScrollView>(null);
  const offset = useRef(0);
  /** 낮은 화면에서는 펼친 것이 막대에 가린다. 보일 만큼 밀어 올리고, 닫으면 제자리로 돌린다. */
  const before = useRef<number | null>(null);
  const reach =
    open === 'shelf' && big
      ? PANEL_TOP + shelfHeight
      : top + (garden ? footOf(garden.sprout) : 0);
  const hidden = open ? floor.y + reach + tabBar - window.height : 0;
  useEffect(() => {
    if (!open) {
      if (before.current === null) return;
      scroll.current?.scrollTo({ y: before.current, animated: !reduce });
      before.current = null;
      return;
    }
    if (hidden <= offset.current + 12) return;
    before.current ??= offset.current;
    scroll.current?.scrollTo({ y: hidden + 8, animated: !reduce });
  }, [open, hidden, reduce]);

  const pressSprout = () => {
    setHops((n) => n + 1);
    if (!hasBooks) return;
    sprout.wake();
    if (!ask.ask) return;
    setOpen('ask');
    markAskSeen(ask.ask.id);
  };
  const pressShelf = () => {
    setWobbles((n) => n + 1);
    setOpen('shelf');
  };

  /** 표지가 맨 위로 날아간 뒤에 바뀐다. 움직임 줄이기면 바로 바뀐다. */
  const pick = (book: Book, from: Rect) => {
    if (flight) return;
    const land = () => {
      onPickBook(book.id);
      setLanded(true);
      setOpen(null);
      setHops((n) => n + 1);
    };
    const target = heroCover.current;
    if (reduce || !target) {
      land();
      return;
    }
    scroll.current?.scrollTo({ y: 0, animated: true });
    target.measureInWindow((x, y, width, tall) => {
      setFlight({
        book,
        from,
        to: { x, y: y + offset.current, width, height: tall },
      });
      setTimeout(land, FLY_MS + 30);
    });
  };

  /** 날아온 표지는 맨 위가 그 책으로 바뀐 뒤에 걷는다. 먼저 걷으면 앞의 책이 비친다. */
  const arrived = heroId === flight?.book.id;
  useEffect(() => {
    if (!landed) return;
    const timer = setTimeout(
      () => {
        setFlight(null);
        setLanded(false);
      },
      arrived ? 120 : 800,
    );
    return () => clearTimeout(timer);
  }, [landed, arrived]);

  const { speech } = sprout;
  const quiet = open !== null || flight !== null;
  const bottom = garden ? sayBottom(garden.height, garden.sprout) : 0;
  const panelX = (window.width - yardWidth) / 2 - EDGE;
  const panelWidth = window.width - EDGE * 2;

  return (
    <View style={styles.screen}>
      <ScrollView
        ref={scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        alwaysBounceVertical={false}
        scrollEventThrottle={32}
        onScroll={(e) => {
          offset.current = e.nativeEvent.contentOffset.y;
        }}
      >
        <View
          style={
            hasBooks
              ? [styles.hero, { paddingTop: insets.top + gutter }]
              : { height: insets.top + 8 }
          }
        >
          {hero}
          {open ? <Backdrop onPress={close} /> : null}
        </View>

        <View
          style={[styles.floor, { minHeight: floorMin }]}
          onLayout={(e) => {
            const { y, height: tall } = e.nativeEvent.layout;
            setFloor({ y, height: tall });
          }}
        >
          <LinearGradient
            colors={['#F3F6E9', '#DFEBCB']}
            style={styles.ground}
          />
          {/* 끝까지 밀었을 때 종이색이 보이지 않게 */}
          <View style={styles.below} />

          {garden && sprout.isReady ? (
            <Animated.View
              style={[
                styles.yard,
                { width: yardWidth, height: garden.height },
                yardStyle,
              ]}
            >
              <Pressable
                style={StyleSheet.absoluteFill}
                onPress={open ? close : onOpenRecord}
                accessibilityRole="button"
                accessibilityLabel="최근에 읽은 날들. 읽기 기록 열기"
              />
              <GardenView
                garden={garden}
                fresh={sprout.fresh}
                growing={sprout.growing}
                mood={
                  sprout.asleep
                    ? 'sleep'
                    : sprout.glad || open === 'ask' || flight
                      ? 'happy'
                      : 'awake'
                }
                hops={hops}
                wobbles={wobbles}
              />
              {hasBooks ? (
                <Pressable
                  style={touch(garden.shelf, 1.25)}
                  onPress={open ? close : pressShelf}
                  accessibilityRole="button"
                  accessibilityLabel="책장. 읽는 책 고르기"
                />
              ) : null}
              <Pressable
                style={touch(garden.sprout, 1.1)}
                onPress={open ? close : pressSprout}
                accessibilityRole="button"
                accessibilityLabel={
                  hasBooks && ask.ask
                    ? `새싹, ${ask.ask.term} 기억나요?`
                    : '새싹'
                }
              />
              {!hasBooks ? (
                <AddBubble bottom={bottom + 12} onAdd={onAddBook} />
              ) : quiet ? null : speech?.kind === 'say' ? (
                <Say key={speech.text} text={speech.text} bottom={bottom} />
              ) : speech?.kind === 'ask' && ask.ask ? (
                <AskBubble
                  term={ask.ask.term}
                  bottom={bottom}
                  right={yardWidth - garden.sprout.x - 26}
                  onPress={pressSprout}
                />
              ) : null}
            </Animated.View>
          ) : daysFailed ? (
            <View style={[styles.failed, { paddingBottom: tabBar }]}>
              {daysFailed}
            </View>
          ) : (
            <ActivityIndicator
              style={{ marginTop: rest + height / 2 }}
              color={color.text.assistive}
            />
          )}

          {open ? <Backdrop onPress={close} /> : null}
          {open === 'ask' && ask.ask && garden ? (
            <Panel
              from={{ x: panelX + garden.sprout.x, side: -1 }}
              onHeight={setPanelHeight}
              onClose={close}
            >
              <AskSentence
                item={ask.ask}
                onPress={() => ask.ask && onOpenItem(ask.ask.id)}
              />
            </Panel>
          ) : null}
          {open === 'shelf' && garden ? (
            big ? (
              <BigShelf
                books={others}
                width={panelWidth}
                height={shelfHeight}
                origin={{ x: panelX + garden.shelf.x, y: rest + height / 2 }}
                taken={flight?.book.id}
                onPick={pick}
                onAdd={onAddBook}
                onClose={close}
              />
            ) : (
              <Panel
                from={{ x: panelX + garden.shelf.x, side: 1 }}
                onHeight={setPanelHeight}
                onClose={close}
              >
                <ShelfRow
                  books={others}
                  width={panelWidth}
                  taken={flight?.book.id}
                  onPick={pick}
                  onAdd={onAddBook}
                />
              </Panel>
            )
          ) : null}
        </View>
      </ScrollView>
      {flight ? <FlyingCover flight={flight} /> : null}
    </View>
  );
}

function Backdrop({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      style={StyleSheet.absoluteFill}
      onPress={onPress}
      accessible={false}
    />
  );
}

const footOf = (spot: { y: number; size: number }) => spot.y + spot.size * 0.12;

/** 새싹과 책장은 작아도 손가락이 닿을 만큼은 받는다. `tall`은 키에 견준 높이. */
function touch(spot: { x: number; y: number; size: number }, tall: number) {
  const width = Math.max(TOUCH, spot.size * 0.95);
  const height = Math.max(TOUCH, spot.size * tall);
  return {
    position: 'absolute',
    left: spot.x - width / 2,
    top: footOf(spot) - height,
    width,
    height,
  } as const;
}

type Flight = { book: Book; from: Rect; to: Rect };

/** 고른 책이 맨 위로 날아가는 모습. 다 큰 표지를 줄여 두고 키운다. */
function FlyingCover({ flight: { book, from, to } }: { flight: Flight }) {
  const at = useSharedValue(0);
  useEffect(() => {
    at.set(
      withTiming(1, {
        duration: FLY_MS,
        easing: Easing.inOut(Easing.quad),
      }),
    );
  }, [at]);
  const style = useAnimatedStyle(() => {
    const t = at.get();
    const small = from.width / to.width;
    return {
      transform: [
        { translateX: (from.x - to.x) * (1 - t) },
        {
          translateY: (from.y - to.y) * (1 - t) - Math.sin(t * Math.PI) * 16,
        },
        { scale: small + (1 - small) * t },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.flying, { left: to.x, top: to.y }, style]}
    >
      <BookCover book={book} width={to.width} height={to.height} radius={10} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.base },
  content: { flexGrow: 1 },
  hero: { paddingHorizontal: gutter, paddingBottom: 16 },
  floor: { flex: 1 },
  ground: {
    ...StyleSheet.absoluteFill,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
  },
  below: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '100%',
    height: 600,
    backgroundColor: '#DFEBCB',
  },
  yard: { alignSelf: 'center' },
  failed: { flexGrow: 1, justifyContent: 'center', padding: gutter, gap: 16 },
  flying: { position: 'absolute', transformOrigin: 'top left' },
});
