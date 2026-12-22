import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';

import { useGetBooks } from '@/entities/book/api/book.api';
import type { Book } from '@/entities/book/model/types';
import { useGetReadingWeek } from '@/entities/reading/api/reading.api';
import { isOpened, isResting } from '@/entities/reading/lib/rest';
import {
  setJustSaved,
  useJustSaved,
} from '@/entities/reading/model/just-saved';
import { useGetLatestSentence } from '@/entities/sentence/api/sentence.api';
import type { ApiBook } from '@/shared/api/types';
import { dayKey } from '@/shared/lib/date';
import { useOpenScan } from '@/widgets/capture/lib/use-open-scan';
import { BookmarkHero } from './bookmark-hero';
import { FillDays } from './fill-days';

/** 책갈피 홈의 맨 위 — 덮은 자리와, 기록이 빠진 날을 채우는 칸 */
export function BookmarkHome({ book, raw }: { book: Book; raw: ApiBook }) {
  const router = useRouter();
  const openScan = useOpenScan();
  const { data: week, isError: weekFailed } = useGetReadingWeek();
  const { data: books } = useGetBooks();
  const { data: sentence } = useGetLatestSentence(book.id);
  const [focused, setFocused] = useState(false);

  /** 방금 남긴 기록은 홈을 떠나거나 앱을 내리면 지난 일이 된다 */
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      const app = AppState.addEventListener('change', (next) => {
        if (next === 'background') setJustSaved(null);
      });
      return () => {
        app.remove();
        setFocused(false);
        setJustSaved(null);
      };
    }, []),
  );

  const today = dayKey();
  const just = useJustSaved();
  const saved =
    just?.bookId === book.id && just.day === today ? just : undefined;

  const readToday =
    Boolean(raw.lastReadAt) &&
    dayKey(new Date(raw.lastReadAt!)) === today &&
    Boolean(week?.bars.some((bar) => bar.day === today && bar.read));

  const since = books
    ?.flatMap((row) => (row.addedAt ? [dayKey(new Date(row.addedAt))] : []))
    .sort()[0];

  return (
    <>
      <BookmarkHero
        /** 책이 바뀌면 책갈피도 새 책의 자리에서 시작한다 */
        key={book.id}
        book={book}
        page={saved?.to ?? raw.currentPage}
        opened={isOpened(raw)}
        readToday={readToday}
        resting={isResting(raw, week)}
        saved={saved}
        play={focused}
        sentence={sentence?.text}
        onPressBook={() =>
          router.push({ pathname: '/book/[id]', params: { id: book.id } })
        }
        onPressSentence={() =>
          sentence &&
          router.push({
            pathname: '/sentence/[id]',
            params: { id: sentence._id },
          })
        }
        onRecord={() =>
          router.push({
            pathname: '/progress',
            params: { bookId: book.id, from: 'home' },
          })
        }
        onCapture={() => openScan()}
        onAsk={() => router.push('/ask')}
      />
      {/* 못 받은 날을 기록이 없는 날로 묻지 않는다 */}
      {week && !weekFailed ? (
        <FillDays days={week.fillable} since={since} />
      ) : null}
    </>
  );
}
