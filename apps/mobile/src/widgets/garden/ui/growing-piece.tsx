import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import type { Piece } from '../lib/land';
import { ART } from './art';

/** 하나가 생기는 데 걸리는 시간 */
export const GROW_MS = 1100;

const PETALS = ['#FFFDF6', '#F4C766', '#A2B5E6', '#EE9D88'];

/** 방금 생긴 하나. `go`가 되면 땅에서 솟고 꽃가루가 흩어진다. 그 전에는 보이지 않는다. */
export function GrowingPiece({
  piece,
  half,
  go,
}: {
  piece: Piece;
  half: number;
  go: boolean;
}) {
  const at = useSharedValue(0);
  useEffect(() => {
    if (go) at.set(withTiming(1, { duration: GROW_MS, easing: Easing.linear }));
  }, [at, go]);

  const body = useAnimatedStyle(() => {
    const t = Math.min(1, Math.max(0, (at.get() - 0.12) / 0.55)) - 1;
    const k = at.get() < 0.12 ? 0 : Math.max(0, 1 + 2.4 * t ** 3 + 1.4 * t * t);
    return {
      opacity: k < 0.02 ? 0 : 1,
      transform: [
        { scaleX: k * (1 + (1 - Math.min(1, k)) * 0.35) },
        { scaleY: k },
      ],
    };
  });

  return (
    <>
      <Animated.View
        style={[
          styles.piece,
          {
            left: piece.left,
            top: piece.top,
            width: piece.width,
            height: piece.height,
            transformOrigin: [piece.width / 2, piece.y - piece.top, 0],
          },
          body,
        ]}
      >
        <Image source={ART[piece.name]} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <View
        style={[styles.piece, { left: piece.x, top: piece.y - half * 0.45 }]}
      >
        {Array.from({ length: 10 }, (_, k) => (
          <Petal key={k} index={k} half={half} at={at} />
        ))}
      </View>
    </>
  );
}

function Petal({
  index,
  half,
  at,
}: {
  index: number;
  half: number;
  at: SharedValue<number>;
}) {
  const angle = -Math.PI * (0.06 + (0.88 * index) / 9);
  const reach = half * (0.85 + ((index * 7) % 10) / 12) * 1.15;
  const style = useAnimatedStyle(() => {
    const t = Math.min(1, Math.max(0, (at.get() - 0.15) / 0.82));
    const far = reach * (1 - (1 - t) ** 3);
    return {
      opacity: t === 0 ? 0 : Math.min(1, (1 - t) * 2.2),
      transform: [
        { translateX: Math.cos(angle) * far },
        { translateY: Math.sin(angle) * far + t * t * half * 0.5 },
        { rotate: `${angle * 3 + t * 4}rad` },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        styles.petal,
        { backgroundColor: PETALS[index % PETALS.length] },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  piece: { position: 'absolute' },
  petal: {
    position: 'absolute',
    width: 5.4,
    height: 3.6,
    borderRadius: 2.7,
  },
});
