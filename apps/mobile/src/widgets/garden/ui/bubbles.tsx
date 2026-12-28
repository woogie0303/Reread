import { useEffect, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  StyleSheet,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  ZoomIn,
  ZoomOut,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import type { ItemSummary } from '@/entities/lexical-item/api/item.api';
import { BookCover } from '@/entities/book/ui/book-cover';
import { aroundMark } from '@/entities/sentence/lib/around';
import { markSegments, type Segment } from '@/entities/sentence/lib/segments';
import { color, ledge, type } from '@/shared/config';
import {
  ActionButton,
  AppText,
  Icon,
  Quote,
  SpokenClose,
  Tap,
  useSwipeClose,
} from '@/shared/ui';

/** 말풍선의 바탕 — 종이보다 한 겹 밝다 */
export const BUBBLE = '#FFFDF7';
const MAX_SCALE = 1.35;
/** 꼬리가 말풍선 아래로 나온 길이. 그림은 10이고 1은 말풍선에 겹친다 */
const TAIL = 9;

/** 톡 튀어나왔다가 제자리로 온다. 움직임 줄이기를 켜면 reanimated가 바로 세운다. */
export const popIn = (duration = 320) =>
  ZoomIn.duration(duration).easing(Easing.bezier(0.3, 1.5, 0.5, 1).factory());
export const popOut = ZoomOut.duration(160);

function Tail({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <Svg
      width={16}
      height={10}
      viewBox="0 0 16 10"
      style={[styles.tail, style]}
    >
      <Path d="M0 0h16L8 10z" fill={BUBBLE} />
    </Svg>
  );
}

/** 화면 옆 끝에서 말풍선까지, 말풍선 옆 끝에서 꼬리까지 */
const MARGIN = 10;
const CORNER = 20;

/**
 * 걷고 도는 새싹을 따라다니는 말풍선. 화면 밖으로 나가지 않게 옆으로 비키고, 꼬리만
 * 새싹을 가리킨다.
 */
function Follow({
  head,
  ceiling,
  children,
}: {
  /** 새싹 머리의 자리 */
  head: SharedValue<{ x: number; y: number }>;
  /** 이보다 위로는 올라가지 않는다 — 위의 단추를 가리지 않게 */
  ceiling: number;
  children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const size = useSharedValue({ width: 0, height: 0 });
  const place = useAnimatedStyle(() => {
    const { x, y } = head.get();
    const mine = size.get();
    return {
      opacity: mine.width > 0 && x > 0 ? 1 : 0,
      transform: [
        {
          translateX: Math.min(
            width - mine.width - MARGIN,
            Math.max(MARGIN, x - mine.width / 2),
          ),
        },
        { translateY: Math.max(ceiling, y - mine.height - TAIL - 6) },
      ],
    };
  });
  const point = useAnimatedStyle(() => {
    const { x } = head.get();
    const mine = size.get().width;
    const left = Math.min(
      width - mine - MARGIN,
      Math.max(MARGIN, x - mine / 2),
    );
    return {
      transform: [
        {
          translateX: Math.min(mine - CORNER, Math.max(CORNER, x - left)) - 8,
        },
      ],
    };
  });
  return (
    <Animated.View
      style={[styles.follow, { maxWidth: width - MARGIN * 2 }, place]}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        size.set({ width: w, height: h });
      }}
      pointerEvents="box-none"
    >
      <Animated.View entering={popIn()} exiting={popOut}>
        {children}
        <Animated.View style={[styles.point, point]}>
          <Tail style={styles.pointTail} />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

type Following = Omit<Parameters<typeof Follow>[0], 'children'>;

/** 새싹의 짧은 말. 누를 수 없다. */
export function Say({ text, ...at }: { text: string } & Following) {
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
  return (
    <Follow {...at}>
      <View style={styles.small} pointerEvents="none">
        <AppText
          maxFontSizeMultiplier={MAX_SCALE}
          lineBreakStrategyIOS="hangul-word"
          style={styles.sayText}
        >
          {text}
        </AppText>
      </View>
    </Follow>
  );
}

/** "make out 기억나요?" 긴 표현은 줄임표로 자른다(글자를 키웠으면 두 줄까지). */
export function AskBubble({
  term,
  onPress,
  ...at
}: { term: string; onPress: () => void } & Following) {
  const large = useWindowDimensions().fontScale > 1.2;
  return (
    <Follow {...at}>
      <Tap
        onPress={onPress}
        hitSlop={4}
        style={styles.small}
        accessibilityRole="button"
        accessibilityLabel={`${term} 기억나요?`}
      >
        <View style={styles.term}>
          <Quote
            numberOfLines={large ? 2 : 1}
            maxFontSizeMultiplier={MAX_SCALE}
            style={styles.termText}
          >
            {term}
          </Quote>
        </View>
        <AppText
          maxFontSizeMultiplier={MAX_SCALE}
          lineBreakStrategyIOS="hangul-word"
          style={styles.sayText}
        >
          기억나요?
        </AppText>
      </Tap>
    </Follow>
  );
}

/** 읽는 책이 없을 때 새싹이 건네는 자리 */
export function AddBubble({
  onAdd,
  onHeight,
  head,
}: {
  onAdd: () => void;
  onHeight: (height: number) => void;
  /** 새싹 머리의 자리. 아직 마당이 없으면 꼬리는 가운데를 가리킨다 */
  head: SharedValue<{ x: number; y: number }>;
}) {
  const { width } = useWindowDimensions();
  const mine = useSharedValue(0);
  const point = useAnimatedStyle(() => {
    const x = head.get().x || width / 2;
    const most = Math.max(0, mine.get() / 2 - CORNER * 2);
    return {
      transform: [
        { translateX: Math.min(most, Math.max(-most, x - width / 2)) },
      ],
    };
  });
  return (
    <View
      style={styles.add}
      onLayout={(e) => {
        onHeight(e.nativeEvent.layout.height);
        mine.set(e.nativeEvent.layout.width);
      }}
    >
      <AppText style={styles.addTitle}>어떤 책을 읽고 있어요?</AppText>
      <ActionButton
        label="책 추가하기"
        icon={<Icon name="plus" size={18} color={color.text.onInk} />}
        onPress={onAdd}
      />
      <Animated.View style={[styles.addPoint, point]} pointerEvents="none">
        <Tail style={styles.addTail} />
      </Animated.View>
    </View>
  );
}

/** 마당 위에 펼쳐지는 판. `dots`가 누른 것에서 판까지를 잇는다. */
export function Panel({
  children,
  onHeight,
  from,
  onClose,
  label,
}: {
  children: ReactNode;
  onHeight: (height: number) => void;
  /** 판의 왼쪽 끝에서 잰, 누른 것의 가로 자리 */
  from: { x: number; side: -1 | 1 };
  onClose: () => void;
  label?: string;
}) {
  const swipe = useSwipeClose(onClose);
  return (
    <Animated.View
      entering={popIn()}
      exiting={popOut}
      style={[styles.panelPlace, { transformOrigin: [from.x, 150, 0] }]}
      onLayout={(e) => onHeight(e.nativeEvent.layout.height)}
      accessibilityViewIsModal
      onAccessibilityEscape={onClose}
      accessibilityLabel={label}
    >
      <GestureDetector gesture={swipe.gesture}>
        <Animated.View style={[styles.panel, swipe.style]}>
          {children}
          <SpokenClose onClose={onClose} />
          {DOTS.map(([dx, dy, size]) => (
            <View
              key={size}
              style={[
                styles.dot,
                {
                  left: from.x + from.side * dx - size / 2,
                  bottom: -dy - size / 2,
                  width: size,
                  height: size,
                },
              ]}
              pointerEvents="none"
            />
          ))}
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

/** 옆으로, 아래로, 지름 */
const DOTS = [
  [15, 16, 13],
  [10, 34, 9],
  [6, 49, 6],
] as const;

/** 판이 탭 막대 밑으로 넘치지 않는 만큼. 온전한 문장은 누르면 나온다 */
const ASK_SCALE = 1.6;

/** 새싹이 물은 표현이 든 문장. 뜻은 보이지 않는다 — 누르면 그 표현의 화면에 있다. */
export function AskSentence({
  item,
  onPress,
}: {
  item: ItemSummary;
  onPress: () => void;
}) {
  const { latest } = item;
  /** 글자를 크게 쓰는 독자에게도 물어본 표현은 잘리지 않아야 한다 */
  const large = useWindowDimensions().fontScale > 1.4;
  const surface = item.encounters.find(
    (met) => met.sentenceId === latest?.sentenceId,
  )?.surface;
  const segments = latest
    ? aroundMark(
        markSegments(latest.text, [
          { surface: surface ?? item.term, term: item.term, meaning: '' },
        ]),
        large ? 8 : undefined,
      )
    : [{ text: item.term }];
  const book = item.books.at(-1);
  const source = [latest?.bookTitle, latest?.page ? `p.${latest.page}` : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <Tap
      style={styles.ask}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${latest?.text ?? item.term} ${source}`}
      accessibilityHint="뜻과 만난 문장 보기"
    >
      <View style={styles.askTop}>
        {book ? (
          <BookCover book={book} width={48} height={70} radius={5} />
        ) : null}
        <Quote
          numberOfLines={large ? 4 : 3}
          maxFontSizeMultiplier={ASK_SCALE}
          style={styles.sentence}
        >
          {segments.map((seg, i) => (
            <Quote
              key={i}
              maxFontSizeMultiplier={ASK_SCALE}
              style={marked(seg) && styles.marked}
            >
              {/* 고른 표현이 줄 끝에서 갈라지면 칠한 자리가 빈칸까지 번진다 */}
              {marked(seg) ? seg.text.replaceAll(' ', '\u00A0') : seg.text}
            </Quote>
          ))}
        </Quote>
      </View>
      <View style={styles.source}>
        <AppText
          numberOfLines={1}
          maxFontSizeMultiplier={ASK_SCALE}
          style={styles.sourceText}
        >
          {source}
        </AppText>
        <Icon name="chevronRight" size={16} color={color.text.meta} />
      </View>
    </Tap>
  );
}

const marked = (seg: Segment) => Boolean(seg.mark) && seg.text.length < 24;

const styles = StyleSheet.create({
  small: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    maxWidth: '100%',
    paddingHorizontal: 15,
    paddingVertical: 5,
    borderRadius: 19,
    backgroundColor: BUBBLE,
    boxShadow: '0px 4px 12px rgba(40,45,30,0.2)',
  },
  tail: { position: 'absolute', bottom: -TAIL },
  follow: { position: 'absolute', left: 0, top: 0 },
  point: { position: 'absolute', left: 0, bottom: 0 },
  pointTail: { left: 0 },
  addPoint: { position: 'absolute', bottom: 0, alignSelf: 'center', width: 16 },
  addTail: { left: 0, bottom: -12, transform: [{ scale: 1.6 }] },
  sayText: { ...type.label1, fontWeight: '600', color: color.text.primary },
  term: {
    flexShrink: 1,
    borderBottomWidth: 3,
    borderBottomColor: '#F9D98A',
  },
  termText: { fontSize: 17, lineHeight: 22, fontWeight: '600' },

  add: {
    alignSelf: 'center',
    width: 266,
    maxWidth: '100%',
    gap: 14,
    paddingTop: 20,
    paddingBottom: 22,
    paddingHorizontal: 18,
    borderRadius: 28,
    backgroundColor: BUBBLE,
    ...ledge(color.surface.edge),
  },
  addTitle: { ...type.heading2, fontWeight: '700', textAlign: 'center' },

  panelPlace: { position: 'absolute', top: 12, left: 32, right: 32 },
  panel: {
    minHeight: 138,
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: BUBBLE,
    boxShadow: `0px 4px 0px ${color.surface.edge}, 0px 8px 18px rgba(60,55,35,0.12)`,
  },
  dot: {
    position: 'absolute',
    borderRadius: 7,
    backgroundColor: BUBBLE,
    boxShadow: '0px 2px 5px rgba(60,55,35,0.16)',
  },

  ask: { paddingVertical: 20, paddingHorizontal: 20, gap: 10 },
  askTop: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  sentence: { flex: 1, fontSize: 18, lineHeight: 27 },
  marked: { fontWeight: '600', backgroundColor: color.again.mark },
  source: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sourceText: { ...type.caption1, flex: 1, color: color.text.meta },
});
