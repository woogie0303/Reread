import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import {
  ActivityIndicator,
  AppState,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useGetReadingBooks } from '@/entities/book/api/book.api';
import { useTodayItem } from '@/entities/lexical-item/api/item.api';
import { useGetReadingWeek } from '@/entities/reading/api/reading.api';
import { color, gutter } from '@/shared/config';
import { featuresKey, useFeatures } from '@/shared/features/features';
import { dayKey } from '@/shared/lib/date';
import { ActionButton, EmptyState, LoadFailed } from '@/shared/ui';
import { useOpenScan } from '@/widgets/capture/lib/use-open-scan';
import { BookHero } from '@/widgets/book-hero/ui/book-hero';
import { BookmarkHome } from '@/widgets/bookmark-home/ui/bookmark-home';
import { NoBook } from '@/widgets/bookmark-home/ui/no-book';
import { ReadingShelf } from '@/widgets/reading-shelf/ui/reading-shelf';
import { ReadingWeekChart } from '@/widgets/reading-week/ui/reading-week';
import { TodayItem, TodayItemEmpty } from '@/widgets/today-item/ui/today-item';

/**
 * 01 홈 — 읽고 있는 책 · 이번 주 · 오늘의 표현.
 *
 * 스크롤이 있다. 한때 없었는데, 판 넷의 높이를 다 더하면 작은 기기(iPhone SE)
 * 화면보다 길어서 오늘의 표현이 잘린 채로 닿을 수 없었다 — 화면에 맞춰 판을
 * 줄이는 대신 넘치면 흐르게 둔다.
 *
 * 왼쪽 선은 하나뿐이다. 판마다 제 여백을 갖고 있던 탓에 글이 32·20·32·26에서
 * 제각각 시작했는데, 그게 홈이 어수선해 보이던 진짜 이유였다. 이제 여백은
 * 화면이 한 번만 주고(20), 판들은 그 선 위에 그대로 선다. 책 화면(`book/[id]`)이
 * 같은 `BookHero`를 같은 방식으로 세우는 것과도 이걸로 맞는다.
 *
 * 읽고 있는 책이 여럿이면 맨 위에 한 권이 크게 서고 나머지는 그 아래 줄에 선다.
 * 맨 위는 고정한 책이고, 없으면 가장 최근에 읽은 책이다(`useGetReadingBooks`).
 *
 * 맨 위 판은 둘 중 하나다. 서버가 책갈피 홈을 켰으면 `BookmarkHome`, 꺼졌거나 그 값을 못
 * 받았으면 예전의 `BookHero`다. 값을 기다리는 동안은 둘 다 그리지 않는다 — 먼저 그린 판이
 * 눈앞에서 바뀌면 홈이 깜박인다.
 *
 * 오늘의 표현은 작은 카드 그대로 둔다. 문장까지 넣어 키워 봤지만 홈에서는
 * 그만큼이 도로 빈자리가 됐다 — 문장을 읽는 자리는 눌러서 들어가는 항목
 * 상세이고, 홈이 할 일은 오늘 이걸 다시 볼 이유 한 줄을 대는 것까지다.
 */
export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const openScan = useOpenScan();
  const { data: shelf, isPending, error, refetch } = useGetReadingBooks();
  /** 맨 위에 크게 서는 한 권과, 그 아래 줄에 서는 나머지 */
  const reading = shelf?.[0];
  const others = (shelf?.slice(1) ?? []).map((row) => row.book);
  const { data: week, refetch: refetchWeek } = useGetReadingWeek();
  const { bookmarkHome, isWaiting } = useFeatures();
  const client = useQueryClient();
  const { today } = useTodayItem();
  const book = reading?.book;

  /**
   * 켜 둔 채 날이 바뀌면 '오늘'이 어제에 머문다. 끄고 켜는 값도 다시 묻는다 — 앱을 끄지
   * 않는 독자에게도 서버에서 끈 것이 닿아야 한다.
   */
  const lastDay = week?.bars[week.bars.length - 1]?.day;
  useEffect(() => {
    const app = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      if (lastDay && lastDay !== dayKey()) void refetchWeek();
      void client.refetchQueries({ queryKey: featuresKey, stale: true });
    });
    return () => app.remove();
  }, [client, lastDay, refetchWeek]);

  /** 책을 못 받았으면 끄고 켜는 값도 못 받았기 쉽다 — 책만 다시 받으면 예전 홈에 머문다 */
  const retry = () => {
    void client.refetchQueries({ queryKey: featuresKey, stale: true });
    void refetch();
  };

  /** 읽는 책이 없어도 선다 — 읽기 기록(달력)으로 가는 문이 홈의 이 판 하나다 */
  const weekPanel = week ? (
    <ReadingWeekChart week={week} onPress={() => router.push('/genres')} />
  ) : null;

  const openBook = (id: string) =>
    router.push({ pathname: '/book/[id]', params: { id } });

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + gutter, flexGrow: 1 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {isPending || isWaiting ? (
        <ActivityIndicator
          style={styles.spinner}
          color={color.text.assistive}
        />
      ) : book && reading ? (
        <>
          {bookmarkHome ? (
            <BookmarkHome book={book} raw={reading.progress} />
          ) : (
            <BookHero
              book={book}
              inset={0}
              progress={{
                bookId: book.id,
                currentPage: reading.progress.currentPage,
                totalPages: reading.progress.pages ?? 0,
              }}
              onPressBook={() => openBook(book.id)}
              onPressProgress={() =>
                router.push({
                  pathname: '/progress',
                  params: { bookId: book.id },
                })
              }
              onAsk={() => router.push('/ask')}
              onCapture={() => openScan()}
            />
          )}
          <ReadingShelf
            books={others}
            onPressBook={openBook}
            onAdd={() => router.push('/book-pick')}
          />
          {weekPanel}
          {/* 담아둔 것이 없어도 자리는 남긴다 — 비면 화면이 덜 만들어진 것처럼 보인다 */}
          {today ? (
            <TodayItem
              item={today}
              onPress={() =>
                router.push({
                  pathname: '/item/[id]',
                  params: { id: today.id },
                })
              }
            />
          ) : (
            <TodayItemEmpty />
          )}
        </>
      ) : !shelf ? (
        <View style={styles.blank}>
          <LoadFailed error={error} onRetry={retry} />
        </View>
      ) : (
        /* 책이 한 권도 없으면 선반만 덩그러니 두지 않는다 — 여기서 할 일은 하나다 */
        <>
          {bookmarkHome ? (
            <NoBook
              onAdd={() => router.push('/book-pick')}
              onShelf={() => router.push('/bookshelf')}
            />
          ) : (
            <View style={styles.blank}>
              <EmptyState
                mark="empty"
                title="아직 읽고 있는 책이 없어요"
                body="읽던 원서를 한 권 등록하면, 막힌 문장을 여기서 바로 물어볼 수 있어요."
              />
              <ActionButton
                label="책 추가하기"
                onPress={() => router.push('/book-pick')}
                style={{ alignSelf: 'stretch' }}
              />
            </View>
          )}
          {weekPanel}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: color.surface.base,
  },
  /**
   * 여백은 여기서 한 번만 준다. 판들은 이 선 위에 그대로 선다.
   *
   * 네 방향과 판 사이 간격이 모두 `gutter` 하나다 — 위는 안전영역 뒤에 그만큼,
   * 아래는 탭 바 앞에 그만큼. 한동안 위는 6, 아래는 24, 사이는 22였는데 셋 다
   * 다른 값이라 화면이 위로 쏠려 보였다.
   *
   * 여백은 `contentContainerStyle`에 준다. ScrollView 바깥 `style`에 주면
   * 스크롤 영역 자체가 줄어서, 내용이 그 위로 흘러 올라가지 못한다.
   */
  content: {
    paddingHorizontal: gutter,
    paddingBottom: gutter,
    gap: gutter,
  },
  spinner: { paddingVertical: 60 },
  blank: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 8 },
});
