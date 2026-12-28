import * as Crypto from 'expo-crypto';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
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
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Path } from 'react-native-svg';

import type { Book } from '@/entities/book/model/types';
import { BookCover } from '@/entities/book/ui/book-cover';
import {
  SHELF_ID,
  useMovePiece,
  usePlaceItem,
} from '@/entities/garden/api/garden.api';
import { HOUSE, KIND_NAMES } from '@/entities/garden/lib/kinds';
import { untilOpen, whyNotNow } from '@/entities/garden/lib/shop';
import type { Garden, Spot } from '@/entities/garden/model/types';
import {
  markAskSeen,
  type ItemSummary,
} from '@/entities/lexical-item/api/item.api';
import { color, gutter, type } from '@/shared/config';
import { saidBy } from '@/shared/lib/spoken';
import { ApiError, isUnreachable } from '@/shared/api/client';
import {
  AppText,
  Tap,
  showToast,
  useCoverTabBar,
  useTabBarSpace,
} from '@/shared/ui';
import { useHints } from '../model/use-hints';
import { useSprout } from '../model/use-sprout';
import { AddBubble, AskBubble, AskSentence, Panel, Say } from './bubbles';
import { FrameIcon, RecordIcon, SeedIcon, ShopIcon } from './icons';
import { BigShelf, rowMax, ShelfRow, type Rect } from './shelf-panels';
import { Shop, shopHeight } from './shop';
import { YardView, type YardHandle } from './yard-view';

/** 펼친 판의 바깥 여백과 위 여백 */
const EDGE = 32;
const PANEL_TOP = 12;
const PANEL = 138;
/** 기록과 상점이 서는 줄 */
const PILLS = 60;
/** 낮은 화면에서도 마당에 남기는 높이(폭에 견준 값). 모자라면 책 정보를 밀어 올린다 */
const YARD = 0.8;
/** 고른 표지가 맨 위로 날아가는 시간 */
const FLY_MS = 480;
const ROUND = 32;
const SKY = ['#F1F3E6', '#DEEBCB'] as const;

const WHY = {
  taken: '거기에는 놓을 수 없어요',
  trap: '새싹이 지나갈 길이 없어져요',
};

const slide = { duration: 420, easing: Easing.bezier(0.3, 0.8, 0.3, 1) };

/**
 * 마당이 있는 홈. 마당은 화면 전체에 깔려 있고, 읽고 있는 책이 그 위에 얹힌다.
 *
 * 마당 위의 손짓은 모두 마당의 것이다 — 끌면 돌고, 두 손가락이면 커지고, 꾹 누르면 물건이
 * 들린다. 낮은 화면에서 화면을 미는 자리는 책 정보뿐이다. 새싹을 누르면 오늘 다시 볼
 * 문장, 책장을 누르면 읽는 책 고르기, 위의 두 단추는 읽기 기록과 상점이다.
 */
export function GardenHome({
  hero,
  heroId,
  heroCover,
  others,
  garden,
  failed,
  reader,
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
  /** 불러오는 동안은 비어 있다 */
  garden: Garden | undefined;
  /** 마당을 못 불러왔을 때 그 자리에 설 것 */
  failed?: ReactNode;
  reader: string | undefined;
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

  const yard = useRef<YardHandle>(null);
  const cheer = useCallback(() => void yard.current?.cheer(), []);
  const { told, tell } = useHints();
  const sprout = useSprout({
    garden,
    hasBooks,
    reader,
    ask: ask.ask,
    askSeen: ask.seen,
    askReady: ask.isReady,
    onNews: cheer,
  });

  const [open, setOpen] = useState<'ask' | 'shelf' | 'shop' | null>(null);
  /** 판을 펼친 것이 화면에 선 가로 자리 — 거기서 판이 나온다 */
  const [from, setFrom] = useState(0);
  const [heroHeight, setHeroHeight] = useState(0);
  const [panelHeight, setPanelHeight] = useState(PANEL);
  const [addHeight, setAddHeight] = useState(PANEL);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [landed, setLanded] = useState(false);
  const inShop = open === 'shop';
  useCoverTabBar(open !== null, inShop);

  /* ---- 상점 ---- */
  const [choice, setChoice] = useState<string | null>(null);
  /** 꾹 눌러 든 물건 */
  const [holding, setHolding] = useState<string>();
  const [answer, setAnswer] = useState('');
  const failedToSave = (error: Error) => {
    /** 서버가 독자에게 하는 말은 거절(409)뿐이다. 그 밖의 답은 앱을 만드는 사람이 볼 영어다 */
    const text = isUnreachable(error)
      ? '저장하지 못했어요. 연결을 확인해 주세요'
      : error instanceof ApiError && error.status === 409
        ? saidBy(error)
        : '저장하지 못했어요. 잠시 뒤 다시 해 주세요';
    if (inShop) setAnswer(text);
    else showToast(text);
  };
  const place = usePlaceItem({ onError: failedToSave });
  const move = useMovePiece({ onError: failedToSave });

  const choose = (kind: string) => {
    if (!garden) return;
    if (choice === kind) {
      setChoice(null);
      setAnswer('');
      return;
    }
    const item = garden.shop.find((one) => one.kind === kind);
    const no =
      kind === HOUSE || !item
        ? ''
        : item.unlocked
          ? whyNotNow(garden, item.price)
          : untilOpen(garden, item.unlockAt);
    setChoice(no ? null : kind);
    setAnswer(no);
  };
  const plant = (spot: Spot) => {
    if (!garden || !choice) return;
    const house = choice === HOUSE ? garden.houses[0] : undefined;
    const price =
      house?.price ?? garden.shop.find((one) => one.kind === choice)?.price;
    if (price === undefined) return;
    place.mutate({
      ...spot,
      id: Crypto.randomUUID(),
      kind: choice,
      price,
      book: house && { bookId: house.bookId, read: house.read },
    });
    setChoice(null);
    setAnswer('');
  };
  const note =
    answer ||
    (holding
      ? '옮길 자리에 놓으세요'
      : choice
        ? '놓을 자리를 누르세요'
        : garden?.houses.length
          ? '책을 다 읽어서 집을 받았어요'
          : garden
            ? whyNotNow(garden, 1) || '하나 골라 마당에 놓아 보세요'
            : '');

  const { clearFresh } = sprout;
  const close = useCallback(() => {
    setOpen(null);
    setChoice(null);
    setAnswer('');
  }, []);
  const toldMove = told.move || !garden?.items.length;
  const closeShop = useCallback(() => {
    close();
    clearFresh();
    if (toldMove) return;
    tell('move');
    showToast('물건을 꾹 누르면 옮길 수 있어요');
  }, [clearFresh, close, tell, toldMove]);
  /** 다른 화면에 다녀오면 닫혀 있다 */
  useFocusEffect(useCallback(() => close, [close]));

  /* ---- 자리 ---- */
  const big =
    open === 'shelf' && others.length > rowMax(window.width - EDGE * 2);
  /** 책이 없을 때의 말풍선은 마당 바로 위에 선다 — 남는 높이는 말풍선 위에 둔다 */
  const drop = hasBooks
    ? 0
    : Math.max(
        0,
        window.height -
          heroHeight -
          tabBar -
          (PILLS + addHeight + 12) -
          (window.width - 36) * YARD,
      ) * 0.85;
  const paneled = open === 'ask' || (open === 'shelf' && !big);
  const above = paneled
    ? PANEL_TOP + panelHeight + 8
    : hasBooks
      ? PILLS
      : PILLS + addHeight + 12 + drop;
  const spare = window.height - heroHeight - tabBar;
  const need = PILLS + (window.width - 36) * YARD;
  /** 낮은 화면에서 책 정보를 밀어 올릴 수 있는 만큼 */
  const most = Math.max(0, Math.min(heroHeight, Math.round(need - spare)));

  const [pushed, setPushed] = useState(0);
  const push = useSharedValue(0);
  /** 판을 펼치면 자리가 모자라서 다 밀어 올렸다가, 닫으면 제자리로 돌린다 */
  const at = open && !inShop ? most : Math.min(pushed, most);
  useEffect(() => {
    push.set(reduce ? at : withTiming(at, slide));
  }, [at, push, reduce]);
  const lift = useSharedValue(0);
  useEffect(() => {
    const to = inShop ? 1 : 0;
    lift.set(reduce ? to : withTiming(to, slide));
  }, [inShop, lift, reduce]);
  const sheet = useAnimatedStyle(() => ({
    transform: [
      { translateY: -push.get() - lift.get() * (heroHeight + ROUND) },
    ],
  }));

  const begun = useSharedValue(0);
  const drag = useMemo(
    () =>
      Gesture.Pan()
        .enabled(most > 0 && open === null)
        .activeOffsetY([-8, 8])
        .onStart(() => begun.set(push.get()))
        .onUpdate((e) =>
          push.set(Math.min(most, Math.max(0, begun.get() - e.translationY))),
        )
        .onEnd((e) => {
          const to = push.get() - e.velocityY * 0.12 > most / 2 ? most : 0;
          push.set(withTiming(to, slide));
          scheduleOnRN(setPushed, to);
        }),
    [begun, most, open, push],
  );

  const shop = shopHeight(window);
  const yardInsets = useMemo(
    () =>
      inShop
        ? { top: insets.top + 8, bottom: shop }
        : { top: heroHeight - at + above, bottom: tabBar },
    [above, at, heroHeight, inShop, insets.top, shop, tabBar],
  );
  const shelfHeight = Math.max(
    220,
    window.height - (heroHeight - at) - tabBar - PANEL_TOP - 10,
  );

  /* ---- 누르기 ---- */
  const head = useSharedValue({ x: 0, y: 0 });
  const [turned, setTurned] = useState(false);
  const pressSprout = (x: number) => {
    cheer();
    if (!hasBooks) return;
    sprout.wake();
    if (!ask.ask) return;
    setFrom(x);
    setOpen('ask');
    markAskSeen(ask.ask.id);
  };
  const pressShelf = (x: number) => {
    if (!hasBooks) {
      onAddBook();
      return;
    }
    setFrom(x);
    setOpen('shelf');
  };

  /** 표지가 맨 위로 날아간 뒤에 바뀐다. 움직임 줄이기면 바로 바뀐다. */
  const pick = (book: Book, start: Rect) => {
    if (flight) return;
    const land = () => {
      onPickBook(book.id);
      setLanded(true);
      setOpen(null);
      cheer();
    };
    const target = heroCover.current;
    if (reduce || !target) {
      land();
      return;
    }
    target.measureInWindow((x, y, width, height) => {
      /** 닫히면서 책 정보가 제자리로 내려온다 — 내려온 뒤의 자리로 날아간다 */
      const back = at - Math.min(pushed, most);
      setFlight({
        book,
        from: start,
        to: { x, y: y + back, width, height },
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

  const speech = open || flight || holding || !garden ? null : sprout.speech;
  const ceiling = heroHeight - at + PILLS - 4;
  const panelX = from - EDGE;
  const panelWidth = window.width - EDGE * 2;
  const pieces = useMemo(
    () =>
      garden
        ? [{ ...garden.shelf, id: SHELF_ID, kind: SHELF_ID }, ...garden.items]
            /** 쓰지 않는 것까지 넘기면 놓을 때마다 모두 새것으로 보인다 */
            .map(({ id, kind, x, z, turn }) => ({ id, kind, x, z, turn }))
        : [],
    [garden],
  );

  return (
    <View style={styles.screen}>
      <LinearGradient colors={SKY} style={StyleSheet.absoluteFill} />
      {garden && heroHeight > 0 ? (
        <YardView
          ref={yard}
          style={StyleSheet.absoluteFill}
          size={garden.size}
          pieces={pieces}
          insets={yardInsets}
          editing={inShop}
          choice={choice}
          liftable={open === null || inShop}
          talking={
            speech !== null || open === 'ask' || (!hasBooks && open === null)
          }
          asleep={sprout.asleep}
          still={reduce}
          paused={!sprout.focused}
          names={KIND_NAMES}
          sky={[...SKY]}
          onPress={({ nativeEvent: { what, x } }) => {
            if (inShop) {
              /** 고른 것이 있으면 고르기만 거둔다. 아무것도 고르지 않았으면 바깥을 누른 것이다 */
              if (!choice) closeShop();
              setChoice(null);
              setAnswer('');
              return;
            }
            if (what === 'sprout') pressSprout(x);
            if (what === 'shelf') pressShelf(x);
          }}
          onPlace={(e) => plant(spotOf(e.nativeEvent))}
          onRefuse={({ nativeEvent: { why } }) => {
            setChoice(null);
            if (inShop) setAnswer(WHY[why]);
            else showToast(WHY[why]);
          }}
          onMove={({ nativeEvent }) => {
            setAnswer('');
            move.mutate({ id: nativeEvent.id, ...spotOf(nativeEvent) });
          }}
          onHold={({ nativeEvent: { id } }) => {
            setHolding(id ?? undefined);
            if (id) {
              setChoice(null);
              setAnswer('');
            }
          }}
          onTouch={() => tell('turn')}
          onLook={({ nativeEvent: { x, y, moved } }) => {
            head.set({ x, y });
            setTurned(moved);
          }}
        />
      ) : null}

      {speech?.kind === 'say' ? (
        <Say
          key={speech.text}
          text={speech.text}
          head={head}
          ceiling={ceiling}
        />
      ) : speech?.kind === 'ask' && ask.ask ? (
        <AskBubble
          term={ask.ask.term}
          head={head}
          ceiling={ceiling}
          onPress={() => pressSprout(head.get().x)}
        />
      ) : garden && !told.turn && !open && hasBooks ? (
        <Animated.View
          exiting={FadeOut.duration(200)}
          style={[styles.hint, { bottom: tabBar + 8 }]}
          pointerEvents="none"
        >
          <AppText maxFontSizeMultiplier={1.2} style={styles.hintText}>
            {window.fontScale > 1.4
              ? '끌어서 돌려 보세요'
              : '끌어서 돌리고, 두 손가락으로 확대해 보세요'}
          </AppText>
        </Animated.View>
      ) : null}

      {turned && (open === null || inShop) && !holding ? (
        <Animated.View
          entering={FadeIn.duration(200)}
          exiting={FadeOut.duration(160)}
          style={[styles.reset, { bottom: (inShop ? shop : tabBar) + 10 }]}
        >
          <Tap
            style={styles.round}
            onPress={() => void yard.current?.comeBack()}
            accessibilityRole="button"
            accessibilityLabel="마당을 처음 모습으로"
          >
            <FrameIcon />
          </Tap>
        </Animated.View>
      ) : null}

      {open && !inShop ? <Backdrop onPress={close} /> : null}

      <Animated.View
        style={[StyleSheet.absoluteFill, sheet]}
        pointerEvents="box-none"
        accessibilityElementsHidden={inShop}
      >
        <GestureDetector gesture={drag}>
          <View
            style={
              hasBooks
                ? [styles.hero, { paddingTop: insets.top + gutter }]
                : { height: insets.top + 8 }
            }
            onLayout={(e) =>
              setHeroHeight(Math.round(e.nativeEvent.layout.height))
            }
          >
            {hero}
            {open ? <Backdrop onPress={close} /> : null}
          </View>
        </GestureDetector>

        <View style={styles.floor} pointerEvents="box-none">
          {hasBooks ? <Corners /> : null}
          {(garden || failed) && !open ? (
            <Animated.View
              entering={FadeIn.duration(200)}
              exiting={FadeOut.duration(160)}
              style={styles.pills}
              pointerEvents="box-none"
            >
              <Tap
                style={styles.pill}
                onPress={onOpenRecord}
                accessibilityRole="button"
                accessibilityLabel="읽기 기록"
              >
                <RecordIcon />
                <AppText maxFontSizeMultiplier={1.4} style={styles.pillText}>
                  기록
                </AppText>
              </Tap>
              {garden ? (
                <Tap
                  style={[styles.pill, styles.pillShop]}
                  onPress={() => setOpen('shop')}
                  accessibilityRole="button"
                  accessibilityLabel={`상점, 씨앗 ${garden.seeds}개${
                    garden.houses.length
                      ? `, 받은 집 ${garden.houses.length}개`
                      : ''
                  }`}
                >
                  <ShopIcon />
                  <AppText maxFontSizeMultiplier={1.4} style={styles.pillText}>
                    상점
                  </AppText>
                  <View style={styles.seeds}>
                    <SeedIcon />
                    <AppText
                      maxFontSizeMultiplier={1.4}
                      style={styles.seedText}
                    >
                      {garden.seeds}
                    </AppText>
                  </View>
                  {garden.houses.length ? <View style={styles.dot} /> : null}
                </Tap>
              ) : null}
            </Animated.View>
          ) : null}

          {!hasBooks && !open ? (
            <View
              style={[styles.add, { top: PILLS + 4 + (garden ? drop : 0) }]}
              pointerEvents="box-none"
            >
              <AddBubble
                onAdd={onAddBook}
                onHeight={setAddHeight}
                head={head}
              />
            </View>
          ) : null}
          {garden ? null : failed ? (
            <View
              pointerEvents="box-none"
              style={[
                styles.failed,
                {
                  paddingBottom: tabBar,
                  paddingTop: hasBooks ? PILLS : PILLS + addHeight + 12,
                },
              ]}
            >
              {failed}
            </View>
          ) : (
            /** 보통은 이 전에 온다 — 잠깐 떴다 사라지는 표시를 만들지 않는다 */
            <Animated.View
              entering={FadeIn.delay(1500)}
              style={styles.loading}
              accessible
              accessibilityLabel="마당을 불러오는 중"
            >
              <ActivityIndicator color={color.text.assistive} />
            </Animated.View>
          )}

          {open === 'ask' && ask.ask ? (
            <Panel
              from={{ x: panelX, side: -1 }}
              onHeight={setPanelHeight}
              onClose={close}
            >
              <AskSentence
                item={ask.ask}
                onPress={() => ask.ask && onOpenItem(ask.ask.id)}
              />
            </Panel>
          ) : null}
          {big ? (
            <BigShelf
              books={others}
              width={panelWidth}
              height={shelfHeight}
              origin={{ x: panelX, y: shelfHeight / 2 }}
              taken={flight?.book.id}
              onPick={pick}
              onAdd={onAddBook}
              onClose={close}
            />
          ) : open === 'shelf' ? (
            <Panel
              from={{ x: panelX, side: 1 }}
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
          ) : null}
        </View>
      </Animated.View>

      {/* 작은 화면에서 판에 밀려 올라간 책 제목이 시계와 겹치지 않게 */}
      {hasBooks && !inShop ? (
        <View
          pointerEvents="none"
          style={[styles.clock, { height: insets.top }]}
        />
      ) : null}

      {inShop && garden ? (
        <Shop
          garden={garden}
          chosen={choice}
          fresh={sprout.fresh}
          note={note}
          height={shop}
          bottom={insets.bottom}
          onChoose={choose}
          onClose={closeShop}
        />
      ) : null}
      {flight ? <FlyingCover flight={flight} /> : null}
    </View>
  );
}

/** 네이티브 이벤트에는 보낸 곳(`target`)도 섞여 온다 */
const spotOf = ({ x, z, turn }: Spot): Spot => ({ x, z, turn });

function Backdrop({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      style={StyleSheet.absoluteFill}
      onPress={onPress}
      accessible={false}
    />
  );
}

/** 마당 판의 둥근 위쪽. 마당은 화면 전체에 깔려 있어서 종이가 모서리를 덮는다 */
function Corners() {
  const path = `M0 0H${ROUND}A${ROUND} ${ROUND} 0 0 0 0 ${ROUND}Z`;
  return (
    <>
      {[styles.left, styles.right].map((side, i) => (
        <Svg
          key={i}
          width={ROUND}
          height={ROUND}
          style={[styles.corner, side]}
          pointerEvents="none"
        >
          <Path d={path} fill={color.surface.base} />
        </Svg>
      ))}
    </>
  );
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
  screen: { flex: 1, overflow: 'hidden', backgroundColor: SKY[1] },
  hero: {
    paddingHorizontal: gutter,
    paddingBottom: 16,
    backgroundColor: color.surface.base,
  },
  clock: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: color.surface.base,
  },
  floor: { flex: 1 },
  corner: { position: 'absolute', top: -0.5 },
  left: { left: 0 },
  right: { right: 0, transform: [{ scaleX: -1 }] },
  pills: {
    position: 'absolute',
    top: PANEL_TOP,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingLeft: 11,
    paddingRight: 14,
    borderRadius: 22,
    backgroundColor: 'rgba(255,254,250,0.94)',
    boxShadow: '0px 3px 0px #D5DEC2',
  },
  pillShop: { paddingRight: 9 },
  pillText: { ...type.label1, fontWeight: '600', color: color.primaryStrong },
  seeds: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginLeft: 2,
    paddingLeft: 6,
    paddingRight: 9,
    paddingVertical: 4,
    borderRadius: 13,
    backgroundColor: '#FBE8BC',
  },
  seedText: { ...type.label2, fontWeight: '700', color: '#6E4700' },
  dot: {
    position: 'absolute',
    top: 1,
    right: 3,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: '#FFFEFA',
    backgroundColor: '#EE9D88',
  },
  add: { position: 'absolute', left: gutter, right: gutter },
  hint: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  hintText: {
    ...type.label1,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 16,
    overflow: 'hidden',
    textAlign: 'center',
    backgroundColor: 'rgba(247,250,238,0.86)',
    color: '#4B6238',
  },
  reset: { position: 'absolute', right: 16 },
  round: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.88)',
  },
  loading: { flex: 1, justifyContent: 'center' },
  failed: { flexGrow: 1, justifyContent: 'center', padding: gutter, gap: 16 },
  flying: { position: 'absolute', transformOrigin: 'top left' },
});
