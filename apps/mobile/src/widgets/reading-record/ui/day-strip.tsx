import { Alert, StyleSheet, View } from 'react-native';

import type { Book } from '@/entities/book/model/types';
import { BookCover } from '@/entities/book/ui/book-cover';
import {
  useDeleteReadingDay,
  usePostReadingDay,
} from '@/entities/reading/api/reading.api';
import type { ReadingRecord } from '@/entities/reading/model/types';
import { color, type } from '@/shared/config';
import { alertFailure } from '@/shared/lib/alert-failure';
import { dayLabel, daysApart } from '@/shared/lib/date';
import { useSubmitLock } from '@/shared/lib/use-submit-lock';
import { ActionButton, AppText } from '@/shared/ui';

/** 이보다 앞선 날은 취소하면 다시 남길 수 없다 */
const FILL_DAYS = 7;

/**
 * 그래프에서 고른 하루. 비어 있으면 읽은 날로 남기고, 버튼으로만 남긴 날이면 취소한다.
 * 쪽수나 문장이 함께 있는 날은 취소해도 읽은 날로 남아서 취소가 없다.
 */
export function DayStrip({
  day,
  record,
  finished,
  today,
  editable,
}: {
  day: string;
  record?: ReadingRecord;
  /** 그날 다 읽은 책 */
  finished?: Book[];
  today: string;
  editable: boolean;
}) {
  const mark = usePostReadingDay();
  const unmark = useDeleteReadingDay();
  const lock = useSubmitLock();
  const busy = mark.isPending || unmark.isPending;

  const send = async (run: () => Promise<unknown>, failed: string) => {
    if (!lock.take()) return;
    try {
      await run();
    } catch (error) {
      alertFailure(failed, error);
    } finally {
      lock.release();
    }
  };
  const fill = () => send(() => mark.mutateAsync({ day }), '저장하지 못했어요');
  const undo = () => send(() => unmark.mutateAsync(day), '취소하지 못했어요');
  const askUndo = () => {
    if (daysApart(day, today) <= FILL_DAYS) return undo();
    Alert.alert('이날 기록을 취소할까요?', '다시 남길 수 없어요.', [
      { text: '아니요', style: 'cancel' },
      { text: '취소하기', style: 'destructive', onPress: undo },
    ]);
  };

  const undoable = record?.sources.every(
    (source) => source === 'button' || source === 'backfill',
  );
  return (
    <View style={styles.strip}>
      {finished?.map((book) => (
        <BookCover
          key={book.id}
          book={book}
          width={34}
          height={50}
          radius={4}
        />
      ))}
      <View style={styles.text}>
        <AppText style={styles.day}>{dayLabel(day)}</AppText>
        {finished?.length ? (
          <AppText style={styles.done}>다 읽었어요</AppText>
        ) : null}
      </View>
      {record?.pages ? (
        <AppText style={styles.pages}>
          {record.pages.toLocaleString()}쪽
        </AppText>
      ) : null}
      {editable && !record ? (
        <ActionButton
          label={day === today ? '오늘 조금 읽었어요' : '이날 읽었어요'}
          loading={busy}
          onPress={fill}
          style={styles.button}
        />
      ) : editable && undoable ? (
        <ActionButton
          label="취소하기"
          variant="subtle"
          loading={busy}
          onPress={askUndo}
          style={styles.button}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 16,
    paddingRight: 9,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: color.surface.alt,
  },
  text: { flex: 1, gap: 2 },
  day: { ...type.label1, fontWeight: '600', color: color.text.primary },
  done: { ...type.caption1, fontWeight: '600', color: color.read.text },
  pages: {
    ...type.label1,
    fontWeight: '700',
    color: color.read.text,
    paddingRight: 7,
  },
  button: {
    height: 40,
    borderRadius: 14,
    paddingHorizontal: 14,
    marginBottom: 3,
  },
});
