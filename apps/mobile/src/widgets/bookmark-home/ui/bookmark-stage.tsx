import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import type { Book } from '@/entities/book/model/types';
import { color } from '@/shared/config';
import { AppText, Mark, Quote } from '@/shared/ui';

/** 표지 크기. 그림(287px)이 3배 화면에서 또렷한 가장 큰 크기가 95pt라 캐릭터는 더 키우지 않는다. */
const COVER = { width: 124, height: 184 };
const STRAP = { width: 36, height: 22 };
const MARK = 95;
/** 그림마다 발밑에 남은 빈칸(`MARK` 크기에서 잰 값). 이만큼 내려야 바닥 선에 앉는다. */
const FOOT = { reading: 3, 'no-history': 1, reunion: 6.5 } as const;
/** 책갈피가 옮겨 갈 때 책에서 빠져나오는 거리 */
const OUT = 16;

/** 캐릭터 그림과 같은 펜 선 — 잉크와 짙은 포인트 색을 섞은 값이다 */
const PEN = '#43241A';
const SIDE = 'M0 4C10 3 20 4 34 7L28 12.5 32 19C20 16 10 15 0 16Z';
const SIDE_SHADE = 'M0 12C10 11 20 12 29.5 14.5L32 19C20 16 10 15 0 16Z';
const TOP = 'M4 36C3 24 4 14 5 2L11 7.5 18 2C17 14 17 24 17 36Z';
const TOP_SHADE = 'M13 36C13 24 13 14 14 5L18 2C17 14 17 24 17 36Z';

/** 옆면의 위 끝이 첫 쪽, 아래 끝이 마지막 쪽이다 */
function heightOf(page: number, total: number): number {
  const ratio = Math.min(1, Math.max(0, page / total));
  return 4 + ratio * (COVER.height - STRAP.height - 8);
}

/**
 * 표지와 책갈피와 캐릭터가 한 바닥에 선다. **책갈피의 높이가 진도다** — 그래서 진도 막대를
 * 따로 두지 않는다. 전체 쪽수를 모르면 위에 꽂는다. 옆에 꽂으면 진도를 아는 것처럼 보인다.
 *
 * 화면을 읽어주는 기능에는 그림이다. 같은 말을 아래의 글이 한다.
 */
export function BookmarkStage({
  book,
  page,
  from,
  play = false,
  mark,
  scale = 1,
  narrow = false,
}: {
  book: Book;
  page: number;
  /** 방금 여기서 옮겨 왔다 — `play`가 켜지면 뺐다가 새 자리에 꽂는다 */
  from?: number;
  play?: boolean;
  mark: keyof typeof FOOT;
  scale?: number;
  /** 화면이 좁아 표지와 캐릭터를 붙여 세운다 */
  narrow?: boolean;
}) {
  return (
    <View
      style={[styles.stage, book.pages ? null : styles.stageTall]}
      accessibilityElementsHidden
    >
      <View
        style={{
          width: (COVER.width + 7) * scale,
          height: COVER.height * scale,
          marginRight: 32 * scale,
        }}
      >
        <View style={[styles.scaled, { transform: [{ scale }] }]}>
          <View style={styles.edge} />
          {book.pages ? (
            <SideStrap page={page} total={book.pages} from={from} play={play} />
          ) : (
            <View style={styles.top}>
              <Svg width={22} height={36} viewBox="0 0 22 36">
                <Path d={TOP} fill={color.primary} />
                <Path d={TOP_SHADE} fill={color.primaryStrong} />
                <Path
                  d={TOP}
                  fill="none"
                  stroke={PEN}
                  strokeWidth={2}
                  strokeLinejoin="round"
                />
              </Svg>
            </View>
          )}
          <Cover book={book} />
        </View>
      </View>
      <View
        style={{
          marginLeft: narrow ? 12 : 28 * scale,
          marginBottom: -FOOT[mark] * scale,
        }}
      >
        <Mark name={mark} size={MARK * scale} />
      </View>
    </View>
  );
}

function SideStrap({
  page,
  total,
  from,
  play,
}: {
  page: number;
  total: number;
  from?: number;
  play: boolean;
}) {
  const reduce = useReducedMotion();
  const target = heightOf(page, total);
  const start = from === undefined ? target : heightOf(from, total);
  const moves = !reduce && start !== target;

  const y = useSharedValue(moves ? start : target);
  const x = useSharedValue(0);

  /**
   * 열두 쪽을 읽으면 6pt쯤 내려간다. 그냥 옮기면 안 보여서 뺐다가 꽂는다. 화면이 돌아온
   * 뒤에 움직여야 하므로 `play`가 켜질 때까지 옛 자리에 둔다.
   */
  useEffect(() => {
    if (!moves) {
      x.set(0);
      y.set(target);
      return;
    }
    if (!play) {
      y.set(start);
      return;
    }
    const ease = { duration: 260, easing: Easing.out(Easing.cubic) };
    x.set(
      withDelay(
        450,
        withSequence(
          withTiming(OUT, ease),
          withDelay(280, withTiming(0, ease)),
        ),
      ),
    );
    y.set(withDelay(710, withTiming(target, ease)));
  }, [moves, play, start, target, x, y]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() }],
  }));

  return (
    <Animated.View style={[styles.side, style]}>
      <Svg width={STRAP.width} height={STRAP.height} viewBox="0 0 36 22">
        <Path d={SIDE} fill={color.primary} />
        <Path d={SIDE_SHADE} fill={color.primaryStrong} />
        <Path
          d={SIDE}
          fill="none"
          stroke={PEN}
          strokeWidth={2}
          strokeLinejoin="round"
        />
      </Svg>
    </Animated.View>
  );
}

/**
 * 이 자리의 표지. 표지가 없으면 제목을 적은 종이 표지를 쓴다 — 다른 데처럼 캐릭터로 채우면
 * 바로 옆의 캐릭터와 둘이 된다. 제목은 이미지 아래에 늘 있어서, 표지를 못 받아와도 보인다.
 */
function Cover({ book }: { book: Book }) {
  /** 표지에 적힌 영어 제목도 책에서 온 영어다 */
  const Title = /[가-힣]/.test(book.title) ? AppText : Quote;
  return (
    <View style={styles.cover}>
      <Title
        numberOfLines={5}
        maxFontSizeMultiplier={1}
        style={styles.coverTitle}
      >
        {book.title}
      </Title>
      {book.cover ? (
        <Image
          source={{ uri: book.cover }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={200}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderBottomWidth: 1,
    borderBottomColor: color.border.strong,
  },
  /** 위에 꽂은 책갈피가 저자 이름에 닿지 않게 */
  stageTall: { marginTop: 16 },
  scaled: {
    width: COVER.width + 7,
    height: COVER.height,
    transformOrigin: 'left top',
  },
  cover: {
    ...COVER,
    paddingHorizontal: 14,
    paddingVertical: 18,
    borderRadius: 3,
    borderTopLeftRadius: 8,
    borderBottomLeftRadius: 8,
    overflow: 'hidden',
    backgroundColor: color.surface.alt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.border.strong,
  },
  coverTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    color: color.text.primary,
  },
  /** 표지 뒤로 보이는 책의 옆면 */
  edge: {
    position: 'absolute',
    left: COVER.width - 3,
    top: 3,
    width: 10,
    height: COVER.height - 5,
    borderRadius: 3,
    backgroundColor: color.surface.alt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.border.strong,
  },
  side: { position: 'absolute', left: COVER.width, top: 0 },
  top: { position: 'absolute', left: 90, top: -20 },
});
