import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { useGetBooks } from '@/entities/book/api/book.api';
import { CoverThumb } from '@/entities/book/ui/cover-thumb';
import { color, gutter, type } from '@/shared/config';
import { savedLabel } from '@/shared/lib/date';
import {
  AppText,
  EmptyState,
  LoadFailed,
  Quote,
  ScreenHeader,
  SectionSwitch,
  Tap,
  type SectionOption,
} from '@/shared/ui';

type Shelf = 'finished' | 'stopped';

const SHELVES: SectionOption<Shelf>[] = [
  { value: 'finished', icon: 'check', title: '다 읽은 책' },
  { value: 'stopped', icon: 'clock', title: '그만 읽은 책' },
];

/**
 * 읽는 중이 아닌 책들 — 마이 탭의 '다 읽은 책'을 누르면 온다. 홈에는 읽는 중인 책만
 * 서서, 이 화면이 없으면 다 읽은 책과 그만 읽은 책에 다시 닿을 길이 없다.
 */
export default function BookshelfScreen() {
  const router = useRouter();
  const [shelf, setShelf] = useState<Shelf>('finished');
  const { data, isPending, error, refetch } = useGetBooks();
  /** ISO 시각은 글자 순서가 곧 시간 순서다 */
  const books = (data ?? [])
    .filter((book) => book.status === shelf)
    .sort((a, b) => (b.endedAt ?? '').localeCompare(a.endedAt ?? ''));

  return (
    <View style={styles.screen}>
      <ScreenHeader
        leading="back"
        onLeadingPress={() => router.back()}
        title="책장"
      />
      <ScrollView
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <SectionSwitch options={SHELVES} value={shelf} onChange={setShelf} />

        {isPending ? (
          <ActivityIndicator color={color.text.assistive} />
        ) : !data ? (
          <LoadFailed error={error} onRetry={refetch} />
        ) : books.length ? (
          books.map((book) => (
            <Tap
              key={book.id}
              style={styles.row}
              onPress={() =>
                router.push({ pathname: '/book/[id]', params: { id: book.id } })
              }
              accessibilityRole="button"
              accessibilityLabel={`${book.title}, ${book.author}`}
            >
              <CoverThumb book={book} />
              <View style={styles.text}>
                <Quote numberOfLines={2} style={styles.title}>
                  {book.title}
                </Quote>
                <AppText numberOfLines={1} style={styles.author}>
                  {book.author}
                </AppText>
              </View>
              {book.endedAt ? (
                <AppText style={styles.when}>
                  {savedLabel(book.endedAt)}
                </AppText>
              ) : null}
            </Tap>
          ))
        ) : (
          <EmptyState
            mark="empty"
            title={
              shelf === 'finished'
                ? '아직 다 읽은 책이 없어요'
                : '그만 읽은 책이 없어요'
            }
          />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.base },
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: gutter,
    paddingTop: 8,
    paddingBottom: 40,
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.border.subtle,
  },
  text: { flex: 1, minWidth: 0, gap: 3 },
  title: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    color: color.text.primary,
  },
  author: { ...type.caption1, color: color.text.secondary },
  when: { ...type.caption2, color: color.text.meta },
});
