import { StyleSheet, View } from 'react-native';

import { color, type } from '@/shared/config';
import { AppText } from './text';

type Tone = 'neutral' | 'primary' | 'positive';

const TONES: Record<Tone, { bg: string; fg: string }> = {
  neutral: { bg: color.fill.default, fg: color.text.secondary },
  primary: { bg: color.primaryBg, fg: color.primaryText },
  positive: { bg: color.read.bg, fg: color.read.text },
};

/** 사실 하나를 담는 작은 라벨 — 303p, 소설, 난이도 중, 구어체. */
export function Chip({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: Tone;
}) {
  const t = TONES[tone];
  return (
    <View style={[styles.chip, { backgroundColor: t.bg }]}>
      <AppText style={[type.caption2, styles.label, { color: t.fg }]}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  label: { fontWeight: '600' },
});
