import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { cardSurface, color } from '@/shared/config';

/**
 * 흰 카드. 떠 있지 않고 놓여 있다 — 아래에 책 한 권만큼의
 * 두께가 보인다.
 */
export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** 회색 바탕 위에 얹는 조용한 블록 — 부연 설명, 곁들이는 정보. */
export function AltPanel({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.alt, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: cardSurface,
  alt: {
    backgroundColor: color.surface.alt,
    borderRadius: 18,
  },
});
