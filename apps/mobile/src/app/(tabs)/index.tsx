import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  useGetBooks,
  useGetReadingBooks,
  usePinBook,
} from '@/entities/book/api/book.api';
import { useTodayAsk } from '@/entities/lexical-item/api/item.api';
import {
  useGetReadingWeek,
  useGetRecentDays,
} from '@/entities/reading/api/reading.api';
import { color, gutter } from '@/shared/config';
import { useGarden } from '@/shared/features/features';
import { alertFailure } from '@/shared/lib/alert-failure';
import { useToday } from '@/shared/lib/use-today';
import { useSession } from '@/shared/session/session';
import { LoadFailed, useTabBarSpace } from '@/shared/ui';
import { BookHero } from '@/widgets/book-hero/ui/book-hero';
import { useOpenScan } from '@/widgets/capture/lib/use-open-scan';
import { houseDays } from '@/widgets/garden/lib/days';
import { GardenHome } from '@/widgets/garden/ui/garden-home';
import { NoBook } from '@/widgets/garden/ui/no-book';
import { ReadingShelf } from '@/widgets/reading-shelf/ui/reading-shelf';
import { ReadingWeekChart } from '@/widgets/reading-week/ui/reading-week';
import { TodayItem, TodayItemEmpty } from '@/widgets/today-item/ui/today-item';

/**
 * 01 홈 — 맨 위에 읽고 있는 책, 그 아래에 최근에 읽은 날들.
 *
 * 맨 위는 고정한 책이고, 없으면 가장 최근에 읽은 책이다(`useGetReadingBooks`). 다른 책을
 * 고르는 것이 곧 고정이다.
 *
 * 아래는 둘 중 하나다. 서버가 마당을 켰으면 `GardenHome` — 읽은 날마다 하나씩 생긴 마당에서
 * 새싹이 오늘의 문장을 묻고 책장에서 책을 고른다. 꺼졌으면 같은 일을 책 줄, '이번 주',
 * '오늘 다시 볼 문장' 카드가 한다. 어느 쪽인지 알기 전에는 둘 다 그리지 않는다 — 먼저
 * 그린 홈이 눈앞에서 바뀌면 고장으로 보인다.
 */
export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const tabBar = useTabBarSpace();
  const router = useRouter();
  const openScan = useOpenScan();
  const client = useQueryClient();
  const { reader } = useSession();
  const { garden, isWaiting } = useGarden();
  const today = useToday();

  const { data: shelf, isPending, error, refetch } = useGetReadingBooks();
  const { data: week } = useGetReadingWeek();
  const recent = useGetRecentDays({ enabled: garden });
  const { data: books } = useGetBooks();
  const ask = useTodayAsk();
  const pin = usePinBook({
    onError: (reason) => alertFailure('바꾸지 못했어요', reason),
  });

  const reading = shelf?.[0];
  const book = reading?.book;
  const others = (shelf?.slice(1) ?? []).map((row) => row.book);
  const houses = useMemo(
    () => houseDays(recent.data ?? [], books ?? []),
    [recent.data, books],
  );

  /** 켜 둔 채 날이 바뀌면 '오늘'이 어제에 머문다 */
  const shown = useRef(today);
  useEffect(() => {
    if (shown.current === today) return;
    shown.current = today;
    void client.invalidateQueries({ queryKey: ['reading'] });
  }, [client, today]);

  const heroCover = useRef<View>(null);
  const addBook = () => router.push('/book-pick');
  const openRecord = () => router.push('/genres');
  const openItem = (id: string) =>
    router.push({ pathname: '/item/[id]', params: { id } });

  if (isPending || isWaiting || !shelf)
    return (
      <View style={[styles.screen, styles.blank, { paddingBottom: tabBar }]}>
        {isPending || isWaiting ? (
          <ActivityIndicator color={color.text.assistive} />
        ) : (
          <LoadFailed error={error} onRetry={refetch} />
        )}
      </View>
    );

  const hero =
    book && reading ? (
      <BookHero
        book={book}
        inset={0}
        coverRef={heroCover}
        progress={{
          bookId: book.id,
          currentPage: reading.progress.currentPage,
          totalPages: reading.progress.pages ?? 0,
        }}
        onPressBook={() =>
          router.push({ pathname: '/book/[id]', params: { id: book.id } })
        }
        onPressProgress={() =>
          router.push({ pathname: '/progress', params: { bookId: book.id } })
        }
        onAsk={() => router.push('/ask')}
        onCapture={() => openScan()}
      />
    ) : null;

  const shelfRow = (
    <ReadingShelf
      books={others}
      onPressBook={(id) => pin.mutate(id)}
      onAdd={addBook}
    />
  );

  if (garden)
    return (
      <GardenHome
        hero={hero}
        heroId={book?.id}
        heroCover={heroCover}
        others={others}
        days={recent.data}
        houses={houses}
        daysFailed={
          recent.isError ? (
            <>
              <LoadFailed
                compact
                error={recent.error}
                onRetry={recent.refetch}
              />
              {shelfRow}
            </>
          ) : undefined
        }
        reader={reader?.id}
        today={today}
        ask={ask}
        onOpenItem={openItem}
        onOpenRecord={openRecord}
        onAddBook={addBook}
        onPickBook={(id) => pin.mutate(id)}
      />
    );

  /** 읽는 책이 없어도 선다 — 읽기 기록으로 가는 문이 홈의 이 판 하나다 */
  const weekPanel = week ? (
    <ReadingWeekChart week={week} onPress={openRecord} />
  ) : null;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + gutter, paddingBottom: tabBar + gutter },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {hero ? (
        <>
          {hero}
          {shelfRow}
          {weekPanel}
          {ask.ask ? (
            <TodayItem
              item={ask.ask}
              onPress={() => ask.ask && openItem(ask.ask.id)}
            />
          ) : ask.isReady && !ask.hasItems ? (
            <TodayItemEmpty />
          ) : null}
        </>
      ) : (
        <>
          <NoBook onAdd={addBook} />
          {weekPanel}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.base },
  /** 네 방향과 판 사이 간격이 모두 `gutter` 하나다. 판들은 이 선 위에 그대로 선다. */
  content: { flexGrow: 1, paddingHorizontal: gutter, gap: gutter },
  blank: { justifyContent: 'center', paddingHorizontal: gutter },
});
