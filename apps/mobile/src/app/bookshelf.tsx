import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';

import { useGetBooks } from '@/entities/book/api/book.api';
import type { Book } from '@/entities/book/model/types';
import { BookCover } from '@/entities/book/ui/book-cover';
import { color, gutter, ledge } from '@/shared/config';
import {
  EmptyState,
  LoadFailed,
  LoneSprout,
  ScreenHeader,
  SectionSwitch,
  Tap,
  type SectionOption,
} from '@/shared/ui';

type Shelf = 'finished' | 'stopped';

const PER_SHELF = 3;
const GAP = 22;
const SHELF_INSET = 18;

/**
 * 읽는 중이 아닌 책들 — 마이 탭의 '다 읽은 책'을 누르면 온다. 홈에는 읽는 중인 책만
 * 서서, 이 화면이 없으면 다 읽은 책과 그만 읽은 책에 다시 닿을 길이 없다.
 */
export default function BookshelfScreen() {
  const router = useRouter();
  const [shelf, setShelf] = useState<Shelf>('finished');
  const { data, isPending, error, refetch } = useGetBooks();
  const books = (data ?? [])
    .filter((book) => book.status === shelf)
    /** ISO 시각은 글자 순서가 곧 시간 순서다 */
    .sort((a, b) => (b.endedAt ?? '').localeCompare(a.endedAt ?? ''));
  const countOf = (status: Shelf) =>
    data?.filter((book) => book.status === status).length;
  const shelves: SectionOption<Shelf>[] = [
    { value: 'finished', title: '다 읽은 책', count: countOf('finished') },
    { value: 'stopped', title: '그만 읽은 책', count: countOf('stopped') },
  ];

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
        <SectionSwitch options={shelves} value={shelf} onChange={setShelf} />

        {isPending ? (
          <ActivityIndicator color={color.text.assistive} />
        ) : !data ? (
          <LoadFailed error={error} onRetry={refetch} />
        ) : books.length ? (
          <Shelves
            books={books}
            onOpen={(id) =>
              router.push({ pathname: '/book/[id]', params: { id } })
            }
          />
        ) : (
          <EmptyState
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

function Shelves({
  books,
  onOpen,
}: {
  books: Book[];
  onOpen: (id: string) => void;
}) {
  const { width: screen } = useWindowDimensions();
  const width = Math.floor(
    (screen - (gutter + SHELF_INSET) * 2 - GAP * (PER_SHELF - 1)) / PER_SHELF,
  );
  const rows: Book[][] = [];
  for (let i = 0; i < books.length; i += PER_SHELF)
    rows.push(books.slice(i, i + PER_SHELF));

  return (
    <View style={styles.shelves}>
      {rows.map((row, r) => (
        <View key={row[0].id}>
          <View style={styles.row}>
            {row.map((book) => (
              <Tap
                key={book.id}
                onPress={() => onOpen(book.id)}
                accessibilityRole="button"
                accessibilityLabel={`${book.title}, ${book.author}`}
              >
                <BookCover
                  book={book}
                  width={width}
                  height={width * 1.5}
                  radius={6}
                />
              </Tap>
            ))}
            {/* 마지막 선반의 빈자리에는 새싹이 앉는다 */}
            {r === rows.length - 1 && row.length < PER_SHELF ? (
              <View style={{ width, alignItems: 'center' }}>
                <LoneSprout mood="awake" size={Math.min(78, width)} />
              </View>
            ) : null}
          </View>
          <View style={styles.board} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.base },
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: gutter,
    paddingTop: 4,
    paddingBottom: 60,
    gap: 28,
  },
  shelves: { gap: 36 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: GAP,
    paddingHorizontal: SHELF_INSET,
  },
  board: {
    height: 18,
    marginHorizontal: -6,
    borderRadius: 7,
    backgroundColor: color.wood.fill,
    ...ledge(color.wood.edge, 6),
  },
});
