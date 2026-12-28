import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { color } from '../config';
import { Tap } from './pressable-row';

/** 이만큼 내리거나 이보다 빠르게 쓸면 닫힌다 */
const FAR = 72;
const FAST = 700;

/**
 * 아래로 쓸어내려 닫기. `gesture`는 쓸 자리에, `style`은 함께 내려갈 판에 단다. 닫히며 사라지는
 * 움직임(`exiting`)은 다른 겹에 둔다 — 같은 겹에 두면 내린 자리를 잊고 튄다.
 */
export function useSwipeClose(onClose: () => void) {
  const down = useSharedValue(0);
  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY(12)
        .failOffsetY(-12)
        .failOffsetX([-24, 24])
        .onUpdate((e) => down.set(Math.max(0, e.translationY)))
        .onEnd((e) => {
          if (e.translationY > FAR || e.velocityY > FAST) scheduleOnRN(onClose);
          else down.set(withTiming(0, { duration: 180 }));
        }),
    [down, onClose],
  );
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: down.get() }],
  }));
  return { gesture, style };
}

/** 목록을 맨 위에서 더 끌어내렸다 놓으면 닫힌다. 스크롤하던 중에는 닫히지 않는다. */
export const pulledPast = (y: number) => y < -FAR * 0.75;

/**
 * 판 위의 작은 손잡이. 쓸어내릴 수 있다는 것을 보이고, 화면을 읽어 주는 기능에는 '닫기' 단추다 —
 * 바깥을 누르는 길은 거기서 찾을 수 없다.
 */
export function SwipeGrip({ onClose }: { onClose: () => void }) {
  return (
    <Tap
      style={styles.area}
      hitSlop={{ top: 6, bottom: 6 }}
      onPress={onClose}
      accessibilityRole="button"
      accessibilityLabel="닫기"
    >
      <View style={styles.grip} />
    </Tap>
  );
}

/** 손잡이를 세울 자리가 없는 작은 판에서, 읽어 주는 기능에만 있는 '닫기' */
export function SpokenClose({ onClose }: { onClose: () => void }) {
  return (
    <View
      style={styles.spoken}
      accessible
      accessibilityRole="button"
      accessibilityLabel="닫기"
      onAccessibilityTap={onClose}
    />
  );
}

const styles = StyleSheet.create({
  area: { alignSelf: 'center', paddingHorizontal: 40, paddingVertical: 8 },
  grip: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: color.surface.edge,
  },
  spoken: { position: 'absolute', top: 0, left: 0, right: 0, height: 14 },
});
