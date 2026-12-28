import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  useCurrentBook,
  useGetBook,
  usePostBookStatus,
} from '@/entities/book/api/book.api';
import { BookCover } from '@/entities/book/ui/book-cover';
import {
  useGetReadingWeek,
  usePatchProgress,
  usePostReadingDay,
} from '@/entities/reading/api/reading.api';
import { color, gutter, type } from '@/shared/config';
import { alertFailure } from '@/shared/lib/alert-failure';
import { dayKey } from '@/shared/lib/date';
import { useSubmitLock } from '@/shared/lib/use-submit-lock';
import {
  ActionButton,
  AppText,
  BookmarkIcon,
  LoadFailed,
  ProgressBar,
  Quote,
  ScreenHeader,
  showToast,
} from '@/shared/ui';

/**
 * 읽은 데까지 표시 옮기기. 숫자 하나와 버튼 하나다.
 *
 * 칸은 비어 있고 지난번 쪽은 책 이름 아래에 있다. 숫자를 적으면 거기까지 읽은 것이고, 비워
 * 두거나 지난번과 같은 쪽이면 쪽수 없이 오늘을 읽은 날로 남긴다. 잘못 남긴 날의 취소는
 * 읽기 기록의 '주'에 있다 — 큰 버튼 하나가 기록과 취소를 오가면 잘못 누른다.
 */
export default function ProgressScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { bookId } = useLocalSearchParams<{ bookId?: string }>();
  const { data: book, error, refetch } = useGetBook(bookId);
  const { data: reading } = useCurrentBook();
  const { data: week } = useGetReadingWeek();
  const update = usePatchProgress(bookId ?? '');
  const status = usePostBookStatus(bookId ?? '');
  const mark = usePostReadingDay();
  /** 하나만 보낸다. 성공하면 화면을 떠나므로 실패했을 때만 푼다. */
  const lock = useSubmitLock();
  const last =
    (reading?.book.id === bookId ? reading?.progress.currentPage : undefined) ??
    book?.currentPage ??
    0;
  const [page, setPage] = useState('');

  const typed = Number(page);
  const total = book?.pages ?? 0;
  /** 적긴 적었는데 이 책에 없는 쪽수 — 빈칸과 달리 이건 이유를 말해줘야 한다 */
  const tooFar = total > 0 && typed > total;
  const moved = typed > 0 && typed !== last;
  const readToday = Boolean(
    week?.bars.find((day) => day.day === dayKey())?.read,
  );
  const busy = update.isPending || mark.isPending;

  const fail = (error: unknown) => {
    lock.release();
    /** 적은 쪽은 칸에 그대로 남아 있어서 다시 누르면 된다 */
    alertFailure('저장하지 못했어요', error);
  };

  /** 마지막 쪽을 적었다고 다 읽음으로 바꾸지 않는다 — 부록이 남았을 수도 있다 */
  const askFinished = () =>
    Alert.alert('다 읽었나요?', undefined, [
      { text: '아직이에요', style: 'cancel', onPress: () => router.back() },
      {
        text: '다 읽었어요',
        onPress: async () => {
          try {
            await status.mutateAsync('finish');
            showToast('다 읽은 책으로 옮겼어요');
          } catch (error) {
            alertFailure('바꾸지 못했어요', error);
          }
          router.back();
        },
      },
    ]);

  const save = async () => {
    if (!bookId || !lock.take()) return;
    try {
      if (moved) {
        await update.mutateAsync(typed);
      } else {
        await mark.mutateAsync({ day: dayKey(), bookId });
        showToast('오늘을 읽은 날로 남겼어요');
      }
    } catch (error) {
      fail(error);
      return;
    }
    if (moved && total > 0 && typed === total && book?.status !== 'finished') {
      askFinished();
    } else {
      router.back();
    }
  };

  /** 어느 책인지 모르면 적을 수도 없다 — 흐린 버튼만 두지 않고 다시 부를 자리를 준다 */
  if (!book && error)
    return (
      <View style={styles.screen}>
        <ScreenHeader leading="close" onLeadingPress={() => router.back()} />
        <LoadFailed error={error} onRetry={() => void refetch()} />
      </View>
    );

  const at = total ? Math.min(1, (typed || last) / total) : 0;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader leading="close" onLeadingPress={() => router.back()} />

      <View style={styles.body}>
        {book ? (
          <View style={styles.book}>
            <BookCover book={book} width={56} height={82} radius={6} />
            <View style={styles.text}>
              <Quote
                numberOfLines={2}
                maxFontSizeMultiplier={1.6}
                style={styles.title}
              >
                {book.title}
              </Quote>
              {last > 0 ? (
                <AppText maxFontSizeMultiplier={1.6} style={styles.last}>
                  지난번 p.{last}
                </AppText>
              ) : null}
            </View>
          </View>
        ) : null}

        <View style={styles.middle}>
          <View style={styles.field}>
            <TextInput
              value={page}
              onChangeText={(next) => setPage(next.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
              autoFocus
              maxLength={5}
              maxFontSizeMultiplier={1.2}
              selectionColor={color.primary}
              accessibilityLabel="읽은 쪽"
              style={[styles.input, tooFar && styles.warn]}
            />
            <AppText maxFontSizeMultiplier={1.4} style={styles.unit}>
              {total ? `/ ${total}쪽` : '쪽'}
            </AppText>
          </View>
          {/* 쪽수를 모르는 책은 비율이 없다 — 빈 막대는 '하나도 안 읽었다'로 읽힌다 */}
          {total ? (
            <View>
              <ProgressBar value={at} height={16} />
              <View
                style={[styles.bookmark, { left: `${at * 100}%` }]}
                pointerEvents="none"
              >
                <BookmarkIcon size={22} color={color.again.edge} />
              </View>
            </View>
          ) : null}
          {/* 버튼이 흐려진 이유는 버튼이 아니라 여기가 말한다 */}
          {tooFar ? (
            <AppText style={styles.hint}>이 책은 {total}쪽까지예요.</AppText>
          ) : null}
        </View>
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <ActionButton
          label={
            moved
              ? '여기까지 읽었어요'
              : readToday
                ? '오늘은 남겼어요'
                : '오늘 조금 읽었어요'
          }
          disabled={!book || tooFar || (!moved && readToday)}
          loading={busy}
          onPress={save}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.base },
  body: { flex: 1, paddingHorizontal: gutter, paddingTop: 4 },
  book: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  text: { flex: 1, gap: 4 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  last: { ...type.label2, color: color.text.meta },
  middle: { flex: 1, justifyContent: 'center', gap: 24, paddingBottom: 12 },
  field: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 8,
  },
  input: {
    minWidth: 24,
    padding: 0,
    fontSize: 72,
    fontWeight: '700',
    letterSpacing: -1.5,
    textAlign: 'right',
    color: color.text.primary,
  },
  warn: { color: color.status.cautionary },
  unit: { ...type.heading2, fontWeight: '500', color: color.text.meta },
  /** 막대 끝에 걸린 책갈피 — 위로 조금 솟는다 */
  bookmark: { position: 'absolute', top: -13, marginLeft: -11 },
  hint: {
    ...type.label2,
    color: color.status.cautionary,
    textAlign: 'center',
  },
  footer: { paddingHorizontal: gutter, paddingTop: 12 },
});
