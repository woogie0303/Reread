import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { color, ledge, type } from '@/shared/config';
import { Tap } from './pressable-row';
import { AppText } from './text';

type Variant = 'primary' | 'subtle';

/**
 * 화면 아래에 놓이는 한 줄짜리 행동. 포인트 색은 화면당 하나뿐이다.
 *
 * 아직 누를 수 없는 것은 `disabled`로 말한다 — 색을 subtle로 바꿔 말하지
 * 않는다. 그렇게 하면 '아직 안 됨'이 '이것도 누를 수 있는 다른 선택'처럼
 * 보여서, 화면에 진짜 버튼이 둘 있는 것이 된다.
 *
 * `iconOnly`는 그림 하나만 보인다 — 옆의 큰 버튼이 말을 하고 이 버튼은 짧게 서야 할
 * 때. 글자(`label`)는 스크린리더가 읽는다. 폭은 부르는 쪽이 정한다.
 *
 * `loading`은 누름까지 함께 막는다. 글자만 '저장하는 중…'으로 바꿔두면
 * 두 번 눌리고, 그때마다 서버에 두 번 쓴다.
 */
export function ActionButton({
  label,
  aside,
  icon,
  iconOnly,
  variant = 'primary',
  disabled,
  loading,
  onPress,
  style,
}: {
  label: string;
  /** 라벨 뒤에 붙는 곁말 — "4개" 같은 수 */
  aside?: string;
  /** 라벨 앞의 그림. `iconOnly`면 그림만 보인다 */
  icon?: ReactNode;
  iconOnly?: boolean;
  variant?: Variant;
  /** 지금은 누를 수 없다 — 왜인지는 라벨이나 곁의 글이 말한다 */
  disabled?: boolean;
  /** 눌러서 무언가 도는 중 — 누름도 함께 막힌다 */
  loading?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const v = VARIANTS[variant];
  const off = Boolean(disabled || loading);

  return (
    <Tap
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={aside ? `${label} ${aside}` : label}
      accessibilityState={{ disabled: off, busy: Boolean(loading) }}
      style={[styles.base, v.container, off ? v.off : null, style]}
    >
      <View style={styles.inner}>
        {loading ? (
          <ActivityIndicator size="small" color={v.label.color} />
        ) : (
          icon
        )}
        {iconOnly && (icon || loading) ? null : (
          <AppText maxFontSizeMultiplier={1.5} style={[styles.label, v.label]}>
            {label}
          </AppText>
        )}
        {aside && !iconOnly ? (
          <AppText maxFontSizeMultiplier={1.5} style={[styles.aside, v.aside]}>
            {aside}
          </AppText>
        ) : null}
      </View>
    </Tap>
  );
}

const VARIANTS = {
  primary: {
    container: {
      backgroundColor: color.primary,
      height: 52,
      ...ledge(color.primaryStrong),
    },
    /** 두께까지 함께 거둔다 — 누를 수 없는 것은 솟아 있지 않다 */
    off: { backgroundColor: color.primaryOff, boxShadow: 'none' },
    label: { color: color.text.onInk, fontSize: 16 },
    aside: { color: color.text.onInkMuted },
  },
  subtle: {
    container: {
      backgroundColor: color.surface.card,
      height: 48,
      borderWidth: 1,
      borderColor: color.primaryLine,
      ...ledge(color.primaryEdge),
    },
    off: { opacity: 0.42, boxShadow: 'none' },
    label: { color: color.primaryText, fontSize: 15 },
    aside: { color: color.text.meta },
  },
} as const;

const styles = StyleSheet.create({
  base: {
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontWeight: '700' },
  aside: { ...type.label2, fontWeight: '500' },
});
