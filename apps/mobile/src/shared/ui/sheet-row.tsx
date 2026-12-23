import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { color, type } from '../config';
import { Icon, type FilledIconName } from './icon';
import { Tap } from './pressable-row';
import { AppText } from './text';

const TONES = {
  primary: { bg: color.primaryTint, fg: color.primaryText },
  read: { bg: color.read.bg, fg: color.read.text },
  heart: { bg: color.heartBg, fg: color.heart },
} as const;

export type SheetTone = keyof typeof TONES;

/** 시트에서 고르는 줄 하나. 색은 그 일의 뜻이다 — 읽은 것은 초록, 지우는 것은 산호. */
export function SheetRow({
  icon,
  title,
  tone = 'primary',
  onPress,
}: {
  /** 선으로 그린 아이콘은 색을 받아 직접 그린다 */
  icon: FilledIconName | ((tint: string) => ReactElement);
  title: string;
  tone?: SheetTone;
  onPress: () => void;
}) {
  const { bg, fg } = TONES[tone];
  return (
    <Tap
      style={styles.row}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <View style={[styles.tile, { backgroundColor: bg }]}>
        {typeof icon === 'string' ? (
          <Icon name={icon} size={18} color={fg} />
        ) : (
          icon(fg)
        )}
      </View>
      <AppText style={styles.title}>{title}</AppText>
    </Tap>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  tile: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...type.body2,
    flex: 1,
    fontWeight: '600',
    color: color.text.primary,
  },
});
