import { Image } from 'expo-image';
import { useEffect } from 'react';
import {
  AccessibilityInfo,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  SlideInDown,
  SlideOutDown,
} from 'react-native-reanimated';

import { HOUSE, kindOf } from '@/entities/garden/lib/kinds';
import type { Garden } from '@/entities/garden/model/types';
import { color, type } from '@/shared/config';
import {
  AppText,
  pulledPast,
  SwipeGrip,
  Tap,
  useSwipeClose,
} from '@/shared/ui';
import { SeedIcon } from './icons';

const HEIGHT = 318;
const MOVE = 420;

/** 큰 글자에서는 이름이 들어가게 칸을 줄이고 판을 키운다. 마당이 보일 자리는 늘 남긴다. */
export const shopHeight = (window: { height: number; fontScale: number }) =>
  Math.round(
    Math.min(
      window.height * 0.48,
      HEIGHT * Math.min(1.25, Math.max(1, window.fontScale)),
    ),
  );

/** 홈 아래에서 올라오는 상점. 고르면 위의 마당에서 놓을 자리를 누른다. */
export function Shop({
  garden,
  chosen,
  fresh,
  note,
  height,
  bottom,
  onChoose,
  onClose,
}: {
  garden: Garden;
  chosen: string | null;
  /** 이번에 새로 열린 물건 */
  fresh: ReadonlySet<string>;
  /** 지금 할 일이나 놓지 못한 까닭 */
  note: string;
  height: number;
  bottom: number;
  onChoose: (kind: string) => void;
  onClose: () => void;
}) {
  const large = useWindowDimensions().fontScale > 1.35;
  const { houses } = garden;
  const swipe = useSwipeClose(onClose);
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(note);
  }, [note]);

  return (
    <Animated.View
      entering={SlideInDown.duration(MOVE).easing(EASE)}
      exiting={SlideOutDown.duration(280)}
      style={[styles.place, { height }]}
      onAccessibilityEscape={onClose}
    >
      <Animated.View style={[styles.shop, swipe.style]}>
        <GestureDetector gesture={swipe.gesture}>
          <View>
            <SwipeGrip onClose={onClose} />
            <View style={styles.head}>
              <AppText
                maxFontSizeMultiplier={1.5}
                style={styles.title}
                accessibilityRole="header"
              >
                상점
              </AppText>
              <View
                style={styles.seeds}
                accessible
                accessibilityLabel={`씨앗 ${garden.seeds}개`}
              >
                <SeedIcon />
                <AppText maxFontSizeMultiplier={1.5} style={styles.seedText}>
                  씨앗 {garden.seeds}
                </AppText>
              </View>
            </View>
            <AppText
              maxFontSizeMultiplier={1.7}
              lineBreakStrategyIOS="hangul-word"
              style={styles.note}
            >
              {note}
            </AppText>
          </View>
        </GestureDetector>
        <ScrollView
          contentContainerStyle={[styles.goods, { paddingBottom: bottom + 16 }]}
          showsVerticalScrollIndicator={false}
          alwaysBounceVertical
          onScrollEndDrag={(e) => {
            if (pulledPast(e.nativeEvent.contentOffset.y)) onClose();
          }}
        >
          {houses.length ? (
            <Good
              kind={HOUSE}
              count={houses.length}
              gift
              large={large}
              selected={chosen === HOUSE}
              onPress={onChoose}
            />
          ) : null}
          {garden.shop.map((item) => (
            <Good
              key={item.kind}
              kind={item.kind}
              lockedUntil={item.unlocked ? undefined : item.unlockAt}
              isNew={fresh.has(item.kind)}
              large={large}
              selected={chosen === item.kind}
              onPress={onChoose}
            />
          ))}
        </ScrollView>
      </Animated.View>
    </Animated.View>
  );
}

function Good({
  kind,
  count = 1,
  gift,
  lockedUntil,
  isNew,
  large,
  selected,
  onPress,
}: {
  kind: string;
  count?: number;
  gift?: boolean;
  /** 읽은 날이 이만큼 쌓여야 열린다 */
  lockedUntil?: number;
  isNew?: boolean;
  large: boolean;
  selected: boolean;
  onPress: (kind: string) => void;
}) {
  const known = kindOf(kind);
  /** 이 앱이 모르는 새 물건 */
  if (!known) return null;
  const locked = lockedUntil !== undefined;
  const name = count > 1 ? `${known.name} ${count}` : known.name;
  return (
    <View style={large ? styles.third : styles.quarter}>
      <Tap
        style={[
          styles.good,
          gift && styles.gift,
          locked && styles.locked,
          selected && styles.selected,
        ]}
        onPress={() => onPress(kind)}
        accessibilityRole="button"
        accessibilityLabel={
          locked
            ? `${name}, 읽은 날이 ${lockedUntil}일 쌓이면 열려요`
            : isNew
              ? `${name}, 새로 열렸어요`
              : name
        }
        accessibilityState={{ selected }}
      >
        <Image
          source={known.art}
          style={[styles.art, locked && styles.artLocked]}
        />
        <AppText
          numberOfLines={1}
          maxFontSizeMultiplier={1.6}
          style={[styles.name, locked && styles.nameLocked]}
        >
          {name}
        </AppText>
        {locked ? (
          <View style={styles.until}>
            <AppText maxFontSizeMultiplier={1.5} style={styles.untilText}>
              {lockedUntil}일
            </AppText>
          </View>
        ) : isNew ? (
          <View style={styles.dot} />
        ) : null}
      </Tap>
    </View>
  );
}

const EASE = Easing.bezier(0.3, 0.8, 0.3, 1);

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  shop: {
    flex: 1,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    backgroundColor: color.surface.base,
    boxShadow: '0px -8px 30px rgba(60,80,40,0.14)',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 34,
    marginBottom: 6,
    paddingHorizontal: 22,
  },
  title: { ...type.heading2, fontWeight: '700' },
  seeds: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingLeft: 8,
    paddingRight: 11,
    borderRadius: 14,
    backgroundColor: color.again.bg,
  },
  seedText: { ...type.label1, fontWeight: '700', color: '#6E4700' },
  note: {
    ...type.label1,
    paddingHorizontal: 22,
    paddingBottom: 10,
    color: color.text.secondary,
  },
  goods: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12 },
  quarter: { width: '25%', padding: 4 },
  third: { width: '33.33%', padding: 4 },
  good: {
    minHeight: 104,
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 8,
    paddingHorizontal: 4,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EAE3D5',
    backgroundColor: color.surface.card,
  },
  gift: { backgroundColor: '#FFF8E6', borderColor: '#EBD193' },
  locked: { backgroundColor: '#F5F1E8' },
  selected: {
    borderColor: color.primary,
    backgroundColor: '#F1F4FB',
    boxShadow: `inset 0px 0px 0px 1.5px ${color.primary}`,
  },
  art: { width: 70, height: 70 },
  artLocked: { opacity: 0.28 },
  name: { ...type.label2, fontWeight: '600' },
  nameLocked: { color: color.text.secondary },
  until: {
    position: 'absolute',
    top: 28,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: color.surface.base,
  },
  untilText: { ...type.caption1, fontWeight: '700', color: color.text.body },
  dot: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#EE9D88',
  },
});
