import { StyleSheet, View } from 'react-native';

import { color, type } from '@/shared/config';
import { ActionButton, AppText, Icon, LoneSprout } from '@/shared/ui';

/** 마당을 껐을 때, 읽는 책이 없는 홈 */
export function NoBook({ onAdd }: { onAdd: () => void }) {
  return (
    <View style={styles.wrap}>
      <LoneSprout size={96} mood="awake" />
      <AppText style={styles.title}>어떤 책을 읽고 있어요?</AppText>
      <ActionButton
        label="책 추가하기"
        icon={<Icon name="plus" size={18} color={color.text.onInk} />}
        onPress={onAdd}
        style={styles.button}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  title: { ...type.heading2, fontWeight: '700', textAlign: 'center' },
  button: { alignSelf: 'stretch' },
});
