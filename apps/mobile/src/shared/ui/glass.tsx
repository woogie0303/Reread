import {
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from 'expo-glass-effect';
import { useEffect, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { color } from '@/shared/config';

/** 둘 다 본다 — iOS 26 초기 판 가운데 이름만 있고 부르면 죽는 것이 있다 */
const GLASS = isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

/**
 * 뒤가 비치는 판. iOS 26의 유리를 쓰고, 그 아래에서는 불투명한 종이색 판으로 물러난다 —
 * 흐림 없이 비치기만 하면 뒤의 글과 겹쳐 탭 이름을 읽을 수 없다. 투명도 줄이기를 켠
 * 독자에게도 종이색 판을 준다.
 *
 * 이 판이나 그 위의 상자에 `opacity: 0`을 주면 안 된다 — 유리가 아예 그려지지 않는다.
 */
export function Glass({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const solid = useReduceTransparency();
  if (GLASS && !solid)
    return (
      <GlassView colorScheme="light" style={style}>
        {children}
      </GlassView>
    );
  return <View style={[styles.solid, style]}>{children}</View>;
}

function useReduceTransparency() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceTransparencyEnabled().then(setOn);
    const change = AccessibilityInfo.addEventListener(
      'reduceTransparencyChanged',
      setOn,
    );
    return () => change.remove();
  }, []);
  return on;
}

const styles = StyleSheet.create({
  solid: {
    backgroundColor: color.surface.base,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(120,113,108,0.18)',
    boxShadow: '0px 10px 28px rgba(50,46,32,0.17)',
  },
});
