import { useEffect, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  StyleSheet,
  View,
  useWindowDimensions,
  type ViewStyle,
} from 'react-native';
import Animated, { Easing, ZoomIn, ZoomOut } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import type { ItemSummary } from '@/entities/lexical-item/api/item.api';
import { BookCover } from '@/entities/book/ui/book-cover';
import { aroundMark } from '@/entities/sentence/lib/around';
import { markSegments, type Segment } from '@/entities/sentence/lib/segments';
import { color, ledge, type } from '@/shared/config';
import { ActionButton, AppText, Icon, Quote, Tap } from '@/shared/ui';
import type { Spot } from '../lib/land';

/** 말풍선의 바탕 — 종이보다 한 겹 밝다 */
export const BUBBLE = '#FFFDF7';
const MAX_SCALE = 1.35;
/** 꼬리가 말풍선 아래로 나온 길이. 그림은 10이고 1은 말풍선에 겹친다 */
const TAIL = 9;

/** 톡 튀어나왔다가 제자리로 온다. 움직임 줄이기를 켜면 reanimated가 바로 세운다. */
export const popIn = (duration = 320) =>
  ZoomIn.duration(duration).easing(Easing.bezier(0.3, 1.5, 0.5, 1).factory());
export const popOut = ZoomOut.duration(160);

function Tail({ style }: { style: ViewStyle }) {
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

/** 새싹의 짧은 말. 누를 수 없고 새싹 바로 위 가운데에 선다. */
export function Say({ text, bottom }: { text: string; bottom: number }) {
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
  return (
    <View
      style={[styles.sayRow, { bottom: bottom - TAIL }]}
      pointerEvents="none"
    >
      <Animated.View
        entering={popIn()}
        exiting={popOut}
        style={[styles.say, { transformOrigin: 'bottom' }]}
      >
        <View style={styles.small}>
          <AppText maxFontSizeMultiplier={MAX_SCALE} style={styles.sayText}>
            {text}
          </AppText>
        </View>
        {/* 말풍선은 글만큼만 넓다. 그 안에 띄워 두면 가운데가 어긋나서 아래에 이어 세운다 */}
        <Tail style={styles.sayTail} />
      </Animated.View>
    </View>
  );
}

/** "make out 기억나요?" — 책장을 가리지 않게 새싹의 왼쪽으로 자란다. 긴 표현은 줄임표로 자른다(글자를 키웠으면 두 줄까지). */
export function AskBubble({
  term,
  bottom,
  right,
  onPress,
}: {
  term: string;
  bottom: number;
  right: number;
  onPress: () => void;
}) {
  const large = useWindowDimensions().fontScale > 1.2;
  return (
    <View
      style={[styles.askRow, { bottom, right }]}
      pointerEvents="box-none"
      accessibilityElementsHidden
    >
      <Animated.View
        entering={popIn()}
        exiting={popOut}
        style={{ transformOrigin: 'right bottom', maxWidth: '100%' }}
      >
        <Tap onPress={onPress} hitSlop={4} style={styles.small}>
          <View style={styles.term}>
            <Quote
              numberOfLines={large ? 2 : 1}
              maxFontSizeMultiplier={MAX_SCALE}
              style={styles.termText}
            >
              {term}
            </Quote>
          </View>
          <AppText maxFontSizeMultiplier={MAX_SCALE} style={styles.sayText}>
            기억나요?
          </AppText>
          <Tail style={{ right: 18 }} />
        </Tap>
      </Animated.View>
    </View>
  );
}

/** 읽는 책이 없을 때 새싹이 건네는 자리 */
export function AddBubble({
  bottom,
  onAdd,
}: {
  bottom: number;
  onAdd: () => void;
}) {
  return (
    <View style={[styles.add, { bottom }]}>
      <AppText style={styles.addTitle}>어떤 책을 읽고 있어요?</AppText>
      <ActionButton
        label="책 추가하기"
        icon={<Icon name="plus" size={18} color={color.text.onInk} />}
        onPress={onAdd}
      />
      <Tail
        style={{
          alignSelf: 'center',
          transform: [{ scale: 1.6 }],
          bottom: -12,
        }}
      />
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
  return (
    <Animated.View
      entering={popIn()}
      exiting={popOut}
      style={[styles.panel, { transformOrigin: [from.x, 150, 0] }]}
      onLayout={(e) => onHeight(e.nativeEvent.layout.height)}
      accessibilityViewIsModal
      onAccessibilityEscape={onClose}
      accessibilityLabel={label}
    >
      {children}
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
  );
}

/** 옆으로, 아래로, 지름 */
const DOTS = [
  [15, 16, 13],
  [10, 34, 9],
  [6, 49, 6],
] as const;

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
        <Quote numberOfLines={large ? 4 : 3} style={styles.sentence}>
          {segments.map((seg, i) => (
            <Quote key={i} style={marked(seg) && styles.marked}>
              {/* 고른 표현이 줄 끝에서 갈라지면 칠한 자리가 빈칸까지 번진다 */}
              {marked(seg) ? seg.text.replaceAll(' ', '\u00A0') : seg.text}
            </Quote>
          ))}
        </Quote>
      </View>
      <View style={styles.source}>
        <AppText numberOfLines={1} style={styles.sourceText}>
          {source}
        </AppText>
        <Icon name="chevronRight" size={16} color={color.text.meta} />
      </View>
    </Tap>
  );
}

const marked = (seg: Segment) => Boolean(seg.mark) && seg.text.length < 24;

/** 새싹 머리 위 말풍선의 바닥이 놓일 높이 */
export const sayBottom = (height: number, sprout: Spot) =>
  height - sprout.y + sprout.size * 1.42;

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
  say: { alignItems: 'center', maxWidth: '100%' },
  sayTail: { position: 'relative', bottom: 0, marginTop: TAIL - 10 },
  sayRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  sayText: { ...type.label1, fontWeight: '600', color: color.text.primary },
  /** 마당은 화면보다 좁다 — 왼쪽 여백까지 조금 쓴다 */
  askRow: { position: 'absolute', left: -12, alignItems: 'flex-end' },
  term: {
    flexShrink: 1,
    borderBottomWidth: 3,
    borderBottomColor: '#F9D98A',
  },
  termText: { fontSize: 17, lineHeight: 22, fontWeight: '600' },

  add: {
    position: 'absolute',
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

  panel: {
    position: 'absolute',
    top: 12,
    left: 32,
    right: 32,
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
