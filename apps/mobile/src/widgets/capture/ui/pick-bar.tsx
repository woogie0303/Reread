import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutDown,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { color, type } from '@/shared/config';
import { limitMessage, type Limit } from '@/shared/ocr/selection';
import { ActionButton, AppText, UndoIcon } from '@/shared/ui';

/**
 * 사진 아래에 서는 줄 — 마지막에 고른 것을 되돌리는 버튼과, 고른 표현이 든 문장들을 시트로
 * 올리는 버튼. 한 번에 물을 수 있는 만큼에 닿은 채 또 고르면 옆으로 짧게 흔들리고 한 줄이
 * 그 이유를 말한다(`limit`이 바뀔 때마다).
 */
export function PickBar({
  picks,
  limit,
  onUndo,
  onPress,
}: {
  picks: number;
  /** 상한에 막힌 이유와 시각 — 바뀔 때마다 흔든다 */
  limit: { reason: Limit; at: number } | null;
  onUndo: () => void;
  onPress: () => void;
}) {
  const shake = useSharedValue(0);
  /** 막힌 이유를 보여준 뒤 거둔 시각 — 이것과 `limitAt`이 같으면 한 줄을 내린다 */
  const [shownFor, setShownFor] = useState(0);

  const limitAt = limit?.at ?? 0;
  const noting = limitAt > 0 && shownFor !== limitAt;
  useEffect(() => {
    if (!limitAt) return;
    const done = setTimeout(() => setShownFor(limitAt), 2400);
    shake.value = withSequence(
      withTiming(-6, { duration: 50 }),
      withTiming(6, { duration: 70 }),
      withTiming(-3, { duration: 60 }),
      withTiming(0, { duration: 50 }),
    );
    return () => clearTimeout(done);
  }, [limitAt, shake]);

  const reason = limit?.reason;
  useEffect(() => {
    if (limitAt && reason)
      AccessibilityInfo.announceForAccessibility(limitMessage(reason));
  }, [limitAt, reason]);

  const moving = useAnimatedStyle(() => ({
    transform: [{ translateX: shake.value }],
  }));

  return (
    <Animated.View
      entering={FadeInDown.duration(220)}
      exiting={FadeOutDown.duration(160)}
    >
      {noting && limit ? (
        <Animated.View
          key={limitAt}
          entering={FadeIn.duration(140)}
          exiting={FadeOut.duration(200)}
          style={styles.noteRail}
          pointerEvents="none"
        >
          <View style={styles.note}>
            <AppText style={styles.noteText}>
              {limitMessage(limit.reason)}
            </AppText>
          </View>
        </Animated.View>
      ) : null}

      <Animated.View style={[styles.row, moving]}>
        <ActionButton
          variant="subtle"
          label="마지막에 고른 표현 되돌리기"
          icon={<UndoIcon size={21} color={color.primaryText} />}
          iconOnly
          onPress={onUndo}
          style={styles.undo}
        />
        <ActionButton
          label={`표현 ${picks}개 물어보기`}
          onPress={onPress}
          style={styles.main}
        />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  undo: { width: 56, height: 52 },
  main: { flex: 1 },
  /** 줄 위에 얹힌다 — 흐름에 넣으면 나타날 때 버튼이 밀린다 */
  noteRail: {
    position: 'absolute',
    bottom: 66,
    left: 0,
    right: 0,
    zIndex: 1,
    alignItems: 'center',
  },
  note: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: color.surface.card,
  },
  noteText: { ...type.label2, fontWeight: '600', color: color.text.primary },
});
