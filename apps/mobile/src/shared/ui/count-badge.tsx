import { StyleSheet, View } from 'react-native';

import { color, type } from '@/shared/config';
import { BookmarkIcon } from './icon';
import { AppText } from './text';

/**
 * "2번 만남" — 이 배지가 붙은 표현만이 북모리가 못 하는 일이다(재회).
 * 그래서 제 색(꿀색)이 따로 있고, 한 번만 만난 표현에는 아예 붙지 않는다.
 * 문장 카드와 문장 화면의 담은 표현이 쓴다.
 */
export function CountBadge({ label }: { label: string }) {
  return (
    <View style={styles.badge}>
      <BookmarkIcon size={11} color={color.again.text} />
      <AppText style={styles.label}>{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 13,
    backgroundColor: color.again.bg,
  },
  label: { ...type.caption2, fontWeight: '700', color: color.again.text },
});
