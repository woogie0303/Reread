import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { color } from '@/shared/config';
import { AppText, type SproutMood } from '@/shared/ui';
import type { Piece, Spot } from '../lib/land';
import { ART, SPROUT_SHADOW } from './art';

export type Mood = SproutMood;
const MOODS: Mood[] = ['awake', 'happy', 'sleep'];

/** 마당에 사는 새싹. 숨 쉬듯 조금 부풀고, `hops`가 늘 때마다 제자리에서 한 번 뛴다. */
export function Sprout({
  piece,
  spot,
  mood,
  hops,
}: {
  piece: Piece;
  spot: Spot;
  mood: Mood;
  hops: number;
}) {
  const reduce = useReducedMotion();
  const breath = useSharedValue(0.5);
  const hop = useSharedValue(0);

  useEffect(() => {
    if (reduce) return;
    breath.set(
      withRepeat(
        withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      ),
    );
  }, [breath, reduce]);

  useEffect(() => {
    if (reduce || hops === 0) return;
    hop.set(
      withSequence(
        withTiming(1, { duration: 170, easing: Easing.out(Easing.sin) }),
        withTiming(0, { duration: 170, easing: Easing.in(Easing.sin) }),
      ),
    );
  }, [hop, hops, reduce]);

  const body = useAnimatedStyle(() => {
    const swell = (breath.get() - 0.5) * 0.024;
    return {
      transform: [
        { translateY: -hop.get() * 0.26 * spot.size },
        { scaleX: 1 + swell },
        { scaleY: 1 - swell },
      ],
    };
  });
  const shade = useAnimatedStyle(() => ({ opacity: 1 - hop.get() * 0.25 }));

  const box = {
    left: piece.left,
    top: piece.top,
    width: piece.width,
    height: piece.height,
  };
  return (
    <>
      <Animated.View style={[styles.piece, box, shade]}>
        <Image source={SPROUT_SHADOW} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View
        style={[
          styles.piece,
          box,
          { transformOrigin: [piece.width / 2, piece.y - piece.top, 0] },
          body,
        ]}
      >
        {/* 셋 다 받아 두고 하나만 보인다 — 바꿀 때마다 새로 읽으면 잠깐 사라진다 */}
        {MOODS.map((one) => (
          <Image
            key={one}
            source={ART[`sprout-${one}`]}
            style={[StyleSheet.absoluteFill, { opacity: one === mood ? 1 : 0 }]}
          />
        ))}
      </Animated.View>
    </>
  );
}

/** 자는 새싹의 숨소리. 다른 물건에 가리지 않게 맨 위에, 늘 비어 있는 돌길 쪽에 띄운다. */
export function Snore({ spot }: { spot: Spot }) {
  return Z.map(([dx, dy, size]) => (
    <AppText
      key={size}
      allowFontScaling={false}
      style={[
        styles.z,
        {
          left: spot.x + dx * spot.size,
          top: spot.y + dy * spot.size,
          fontSize: Math.max(11, size * spot.size),
        },
      ]}
    >
      z
    </AppText>
  ));
}

/** 새싹의 키를 1로 본 자리와 크기 */
const Z = [
  [-0.22, -1.4, 0.3],
  [0.04, -1.74, 0.4],
] as const;

const styles = StyleSheet.create({
  piece: { position: 'absolute' },
  z: {
    position: 'absolute',
    fontWeight: '800',
    color: color.primaryText,
    textShadowColor: '#FFFDF6',
    textShadowRadius: 3,
  },
});
