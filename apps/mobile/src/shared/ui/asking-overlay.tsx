import { useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { color, type } from '../config';
import { SproutIsle } from './sprout';
import { AppText } from './text';

/** 기다리는 동안 돌아가며 보이는 말 — 지금 무슨 일이 일어나는지 */
const LINES = [
  '문장을 읽고 있어요',
  '고른 표현의 뜻을 찾고 있어요',
  '이 문장에 맞는 뜻으로 고르고 있어요',
  '서랍에 담을 준비를 하고 있어요',
];

/**
 * 묻는 동안 화면 전체를 덮는 기다림. 모델의 답은 몇 초가 걸린다 — 버튼 안에서
 * 스피너만 돌면 눌렸는지, 멈췄는지 알 수 없고, 그 사이 다른 것을 또 누르게 된다.
 *
 * 풀섬에 앉은 새싹 아래에서 점 셋이 차례로 밝아진다. '동작 줄이기'를 켰으면 점은 그대로
 * 있고 말만 바뀐다.
 *
 * 닫는 길은 없다 — 묻는 중에 나가도 서버는 답을 받아 담는다. 끝나면 부르는 쪽이
 * 그 문장이 사는 곳으로 옮긴다.
 *
 * 네이티브 `Modal`로 띄우지 않는다. 바로 실패해서 걷히는 중에 실패 창이 뜨면 보이지 않는
 * 모달이 남아 화면이 아무 누름도 받지 않았다. 부르는 화면의 맨 마지막 자식으로 둔다.
 */
export function AskingOverlay({
  visible,
  sentences = 1,
}: {
  visible: boolean;
  /** 몇 문장을 묻는지 — 여럿이면 그렇다고 말한다 */
  sentences?: number;
}) {
  const navigation = useNavigation();
  useEffect(() => {
    if (!visible) return;
    Keyboard.dismiss();
    navigation.setOptions({ gestureEnabled: false });
    return () => navigation.setOptions({ gestureEnabled: true });
  }, [visible, navigation]);

  return visible ? <Waiting sentences={sentences} /> : null;
}

function Waiting({ sentences }: { sentences: number }) {
  const reduce = useReducedMotion();
  const beat = useSharedValue(0);
  const [line, setLine] = useState(0);

  useEffect(() => {
    if (reduce) return;
    beat.value = withRepeat(
      withTiming(3, { duration: 1500, easing: Easing.linear }),
      -1,
    );
    return () => cancelAnimation(beat);
  }, [reduce, beat]);

  useEffect(() => {
    const timer = setInterval(
      () => setLine((n) => (n + 1) % LINES.length),
      1900,
    );
    return () => clearInterval(timer);
  }, []);

  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(160)}
      style={styles.screen}
      accessible
      accessibilityViewIsModal
      accessibilityRole="progressbar"
      accessibilityLabel={
        sentences > 1
          ? `${sentences}문장을 묻는 중이에요`
          : '문장을 묻는 중이에요'
      }
    >
      <SproutIsle mood="awake" width={230} />
      <View style={styles.lineBox}>
        <Animated.View
          key={line}
          entering={FadeIn.duration(260)}
          exiting={FadeOut.duration(200)}
          style={styles.lineInner}
        >
          <AppText style={styles.line}>{LINES[line]}</AppText>
        </Animated.View>
      </View>
      <View style={styles.dots}>
        {[0, 1, 2].map((i) => (
          <Dot key={i} index={i} beat={beat} />
        ))}
      </View>
    </Animated.View>
  );
}

function Dot({ index, beat }: { index: number; beat: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    /** 제 차례에서 얼마나 떨어졌는지 — 셋이 한 바퀴다 */
    const away = Math.abs(((beat.value - index + 4.5) % 3) - 1.5);
    return { opacity: 0.3 + 0.7 * Math.max(0, 1 - away) };
  });
  return <Animated.View style={[styles.dot, style]} />;
}

const styles = StyleSheet.create({
  screen: {
    ...StyleSheet.absoluteFill,
    zIndex: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    paddingHorizontal: 32,
    backgroundColor: color.surface.base,
  },
  /** 말이 바뀔 때 높이가 흔들리지 않게 자리를 잡아 둔다 */
  lineBox: { minHeight: 34, alignSelf: 'stretch', alignItems: 'center' },
  lineInner: { position: 'absolute' },
  line: { ...type.heading2, textAlign: 'center', color: color.text.primary },
  dots: { flexDirection: 'row', gap: 9 },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: color.read.fill,
  },
});
