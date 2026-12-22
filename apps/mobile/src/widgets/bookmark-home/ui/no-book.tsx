import { StyleSheet, View } from 'react-native';

import { useGetBooks } from '@/entities/book/api/book.api';
import { color, type } from '@/shared/config';
import { ActionButton, AppText, Mark } from '@/shared/ui';

/** 읽는 책이 없는 홈. 다 읽거나 그만 읽은 책이 있으면 처음 온 독자가 아니라 다음 책을 고르는 중이다. */
export function NoBook({
  onAdd,
  onShelf,
}: {
  onAdd: () => void;
  onShelf: () => void;
}) {
  const { data: books } = useGetBooks();
  const returning = Boolean(books?.length);

  return (
    <View style={styles.wrap}>
      <Mark name="reading" size={95} />
      <AppText lineBreakStrategyIOS="hangul-word" style={styles.title}>
        {returning ? '다음엔 어떤 책을 펼까요?' : '어떤 책을 읽고 있어요?'}
      </AppText>
      <View style={styles.actions}>
        <ActionButton label="책 추가하기" onPress={onAdd} />
        {returning ? (
          <ActionButton label="책장 보기" variant="subtle" onPress={onShelf} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  title: {
    ...type.heading2,
    fontWeight: '700',
    marginTop: 14,
    textAlign: 'center',
    color: color.text.primary,
  },
  actions: { alignSelf: 'stretch', gap: 8, marginTop: 16 },
});
