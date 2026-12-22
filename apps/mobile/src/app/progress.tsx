import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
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
import {
  useDeleteReadingDay,
  useGetReadingWeek,
  usePatchProgress,
  usePostReadingDay,
} from '@/entities/reading/api/reading.api';
import { color, gutter, type } from '@/shared/config';
import { alertFailure } from '@/shared/lib/alert-failure';
import { dayKey } from '@/shared/lib/date';
import { useFeatures } from '@/shared/features/features';
import { useSubmitLock } from '@/shared/lib/use-submit-lock';
import {
  ActionButton,
  AppText,
  ProgressBar,
  Quote,
  ScreenHeader,
  showToast,
} from '@/shared/ui';

/**
 * 읽은 데까지 표시 옮기기.
 *
 * 이 화면이 이번 주 막대를 채운다. 읽은 양을 따로 적게 하지 않고 진도만
 * 옮기게 하는 이유는, 읽고 나서 한 번 더 적게 만들면 아무도 적지 않기 때문이다.
 *
 * 쪽을 모르거나 적기 싫은 날에는 '오늘 조금 읽었어요'만 누른다 — 쪽수 없이도 읽은
 * 날이 남는다.
 */
export default function ProgressScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  /** from — 홈에서 왔으면 책갈피가 움직여 저장된 것을 보인다. 다른 화면에서는 알림이 말한다. */
  const { bookId, from } = useLocalSearchParams<{
    bookId?: string;
    from?: 'home';
  }>();
  const { bookmarkHome } = useFeatures();
  const { data: book } = useGetBook(bookId);
  const { data: reading } = useCurrentBook();
  const { data: week } = useGetReadingWeek();
  const update = usePatchProgress(bookId ?? '');
  const status = usePostBookStatus(bookId ?? '');
  const mark = usePostReadingDay();
  const unmark = useDeleteReadingDay();
  /** 셋 중 하나만 보낸다. 성공하면 화면을 떠나므로 실패했을 때만 푼다. */
  const lock = useSubmitLock();
  /**
   * 지난번에 적은 쪽이 먼저 들어가 있다 — 대개 거기서 조금 더 읽었으니 끝자리만
   * 고치면 된다. 손대기 전까지는 책이 불러와지는 대로 그 값을 따른다.
   */
  const last =
    (reading?.book.id === bookId ? reading?.progress.currentPage : undefined) ??
    book?.currentPage ??
    0;
  const [edited, setPage] = useState<string>();
  const page = edited ?? (last > 0 ? String(last) : '');

  /**
   * 적혀 있던 쪽을 통째로 골라 둔다 — 새 숫자를 치면 바로 바뀐다. `selectTextOnFocus`만으로는
   * 열리면서 잡힌 포커스에서 골라지지 않아, 200 뒤에 215가 이어 붙었다.
   */
  const input = useRef<TextInput>(null);
  const selectAll = () =>
    requestAnimationFrame(() => input.current?.setSelection(0, page.length));
  useEffect(() => {
    if (edited !== undefined || !last) return;
    const timer = setTimeout(
      () => input.current?.setSelection(0, String(last).length),
      50,
    );
    return () => clearTimeout(timer);
  }, [last, edited]);

  const typed = Number(page);
  const total = book?.pages ?? 0;
  /** 지난번과 같은 쪽은 저장해도 남는 것이 없다 — 그날은 '오늘 조금 읽었어요'로 남긴다 */
  const valid =
    Number.isInteger(typed) &&
    typed > 0 &&
    typed !== last &&
    (total === 0 || typed <= total);
  /** 적긴 적었는데 이 책에 없는 쪽수 — 빈칸과 달리 이건 이유를 말해줘야 한다 */
  const tooFar = total > 0 && Number.isFinite(typed) && typed > total;

  const today = week?.bars.find((day) => day.day === dayKey());
  /** 버튼으로만 남긴 날이면 무를 수 있다. 쪽수나 문장으로 이미 남은 날에는 물을 것이 없다. */
  const undoable =
    Boolean(today?.read) &&
    Boolean(today?.sources.every((source) => source === 'button'));
  const busy = update.isPending || mark.isPending || unmark.isPending;

  const fail = (title: string, error: unknown) => {
    lock.release();
    alertFailure(title, error);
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
    if (!valid || !bookId || !lock.take()) return;
    try {
      await update.mutateAsync(typed);
    } catch (error) {
      /** 적은 쪽은 칸에 그대로 남아 있어서 다시 누르면 된다 */
      fail('저장하지 못했어요', error);
      return;
    }
    if (total > 0 && typed === total && book?.status !== 'finished') {
      askFinished();
    } else {
      if (bookmarkHome && from !== 'home') {
        showToast(`${typed}쪽에 꽂아 뒀어요`);
      }
      router.back();
    }
  };

  const toggleToday = async () => {
    if (!bookId || !lock.take()) return;
    try {
      if (undoable) {
        await unmark.mutateAsync(dayKey());
        showToast('오늘 기록을 취소했어요');
      } else {
        await mark.mutateAsync({ day: dayKey(), bookId });
        showToast('오늘을 읽은 날로 남겼어요');
      }
      router.back();
    } catch (error) {
      fail(undoable ? '취소하지 못했어요' : '저장하지 못했어요', error);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader
        leading="close"
        onLeadingPress={() => router.back()}
        title="읽은 데까지"
      />

      <View style={styles.body}>
        {book ? (
          <View style={styles.head}>
            <Quote numberOfLines={1} style={styles.title}>
              {book.title}
            </Quote>
            {/* 쪽수를 모르는 책은 비율이 없다 — 빈 막대는 '하나도 안 읽었다'로 읽힌다 */}
            {total ? (
              <ProgressBar value={Math.min(1, (typed || 0) / total)} />
            ) : null}
          </View>
        ) : null}

        <View style={styles.field}>
          <TextInput
            ref={input}
            value={page}
            onFocus={selectAll}
            onChangeText={setPage}
            keyboardType="number-pad"
            autoFocus
            placeholder="0"
            placeholderTextColor={color.text.assistive}
            style={styles.input}
          />
          <AppText style={styles.unit}>
            {total ? `/ ${total} 쪽` : '쪽'}
          </AppText>
        </View>

        {/* 버튼이 흐려진 이유는 버튼이 아니라 여기가 말한다 */}
        <AppText style={[styles.hint, tooFar ? styles.hintWarn : null]}>
          {tooFar && `이 책은 ${total}쪽까지예요. 그 안의 쪽수를 적어주세요.`}
        </AppText>
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <ActionButton
          label="여기까지 읽었어요"
          disabled={!valid || busy}
          loading={update.isPending}
          onPress={save}
        />
        {!today?.read || undoable ? (
          <ActionButton
            label={undoable ? '오늘 읽은 날 취소하기' : '오늘 조금 읽었어요'}
            variant="subtle"
            disabled={busy}
            loading={mark.isPending || unmark.isPending}
            onPress={toggleToday}
          />
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.base },
  body: { flex: 1, paddingHorizontal: gutter, paddingTop: 12, gap: 24 },
  head: { gap: 10 },
  title: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    color: color.text.primary,
  },
  field: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  input: {
    ...type.title2,
    fontSize: 44,
    lineHeight: 52,
    color: color.text.primary,
    minWidth: 100,
  },
  unit: { ...type.body1, color: color.text.meta },
  hint: { ...type.label2, color: color.text.secondary, lineHeight: 21 },
  hintWarn: { color: color.status.cautionary },
  footer: { paddingHorizontal: gutter, paddingTop: 12, gap: 8 },
});
