import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  useGetBook,
  useCurrentBook,
  useDeleteBook,
  usePostBookStatus,
  useUpdateBook,
  type BookStatusAction,
} from '@/entities/book/api/book.api';
import { isUnreachable, Unauthenticated } from '@/shared/api/client';
import { color, gutter, type } from '@/shared/config';
import { alertFailure } from '@/shared/lib/alert-failure';
import { useSubmitLock } from '@/shared/lib/use-submit-lock';
import {
  AppText,
  DisclosureRow,
  LoadFailed,
  MoreIcon,
  OptionSheet,
  ScreenHeader,
  StarIcon,
  Tap,
  TrashIcon,
  showToast,
} from '@/shared/ui';
import { useFeatures } from '@/shared/features/features';
import { useOpenScan } from '@/widgets/capture/lib/use-open-scan';
import { BookDetail } from '@/widgets/book-detail/ui/book-detail';
import type { BookTab } from '@/widgets/book-detail/ui/book-tabs';
import { BookActions } from '@/widgets/book-hero/ui/book-hero';

/** 책 한 권의 기록 — 홈이나 서랍의 출처 표시에서 들어온다. */
export default function BookScreen() {
  /** tab — 방금 담은 곳을 펴서 보여줄 때 넘어온다(예: 촬영에서 '마음에 든 문장') */
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: BookTab }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const openScan = useOpenScan();
  const { data: book, isPending, error, refetch } = useGetBook(id);
  const { data: reading } = useCurrentBook();
  const { bookmarkHome } = useFeatures();
  const remove = useDeleteBook();
  const update = useUpdateBook(id);
  const status = usePostBookStatus(id);
  const lock = useSubmitLock();

  const [menuOpen, setMenuOpen] = useState(false);
  /**
   * 고정하지 않으면 홈 맨 위는 읽을 때마다 바뀐다. 그래서 맨 위에 서 있어도 고정한 것은
   * 아니고, 별은 서버의 `pinned`만 따른다. 누르는 즉시 바뀐 것처럼 보인다.
   *
   * 책갈피 홈이 꺼져 있으면 예전대로 홈 맨 위에 선 책을 고정한 책으로 본다.
   */
  const pinned = bookmarkHome
    ? ((update.isPending ? update.variables?.pinned : undefined) ??
      book?.pinned ??
      false)
    : (update.isPending && update.variables?.pinned) || reading?.book.id === id;
  /** 예전 홈의 핀은 뽑지 못하고 다른 책으로 옮기기만 한다 */
  const stuck = pinned && !bookmarkHome;

  /**
   * 별 — 누르면 이 책을 홈 맨 위에 고정한다(다른 책의 고정은 풀린다). 다시 누르면 풀리고,
   * 그때부터 홈 맨 위에는 가장 최근에 읽은 책이 선다.
   * 한동안 ⋮ 안에 '홈 고정 풀기'로 있었는데, 지금 고정됐는지가 메뉴를 열어야 보였다.
   */
  const togglePin = () => {
    if (!book || stuck || update.isPending) return;
    update.mutate(
      { pinned: !pinned },
      {
        onError: (error) => alertFailure('바꾸지 못했어요', error),
      },
    );
  };

  /**
   * ⋮에서 고른 일은 시트가 내려간 뒤에 한다. 시트가 내려가는 중에 확인 창이나
   * 다음 화면을 띄우면 iOS가 겹친 창을 받아주지 않아 그냥 사라진다.
   */
  const afterSheet = (run: () => void) => {
    setMenuOpen(false);
    setTimeout(run, 280);
  };

  const changeStatus = async (action: BookStatusAction) => {
    if (!lock.take()) return;
    try {
      await status.mutateAsync(action);
      showToast(STATUS_DONE[action]);
    } catch (error) {
      alertFailure('바꾸지 못했어요', error);
    } finally {
      lock.release();
    }
  };

  /** 진도가 0으로 돌아가고 되돌리는 길이 없어서 한 번 묻는다 */
  const confirmReread = () =>
    Alert.alert(
      '처음부터 다시 읽을까요?',
      '읽은 쪽이 0쪽으로 돌아가요. 담은 문장과 읽은 날은 남아요.',
      [
        { text: '그대로 둘게요', style: 'cancel' },
        { text: '다시 읽기', onPress: () => changeStatus('reread') },
      ],
    );

  /**
   * 되돌릴 수 없고 딸린 것이 많아서 한 번 묻는다 — 무엇이 함께 사라지는지
   * 이름을 대서 말한다. 붉은 버튼은 확인 창에서만 쓴다(문장 지우기와 같다).
   */
  const confirmDelete = () => {
    if (!book || remove.isPending) return;
    Alert.alert(
      '이 책을 지울까요?',
      `「${book.title}」에서 담은 문장, 이 책에서만 만난 표현, 읽은 쪽수가 함께 사라져요. 읽은 날은 남아요.`,
      [
        { text: '그대로 둘게요', style: 'cancel' },
        {
          text: '지우기',
          style: 'destructive',
          onPress: async () => {
            try {
              await remove.mutateAsync(book.id);
              router.back();
            } catch (error) {
              alertFailure('지우지 못했어요', error);
            }
          },
        },
      ],
    );
  };
  /** 지금 읽는 책이면 읽기 기록 쪽 값이 가장 새롭다 */
  const page =
    (reading?.book.id === id ? reading?.progress.currentPage : undefined) ??
    book?.currentPage ??
    0;

  return (
    <View style={styles.screen}>
      <ScreenHeader
        leading="back"
        onLeadingPress={() => router.back()}
        title="책"
        trailing={
          book ? (
            <View style={styles.actions}>
              {/* 홈에는 읽는 중인 책만 선다 — 나머지 책은 고정해도 갈 자리가 없다 */}
              {book.status === 'reading' ? (
                <Tap
                  hitSlop={8}
                  onPress={togglePin}
                  disabled={stuck}
                  accessibilityRole="button"
                  accessibilityState={{ selected: pinned, disabled: stuck }}
                  accessibilityLabel={
                    stuck
                      ? '홈 맨 위에 고정된 책'
                      : pinned
                        ? '홈 고정 풀기'
                        : '홈에 고정하기'
                  }
                >
                  <StarIcon
                    size={22}
                    filled={pinned}
                    color={pinned ? color.primary : color.text.primary}
                  />
                </Tap>
              ) : null}
              <Tap
                hitSlop={8}
                onPress={() => setMenuOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="이 책 더 보기"
              >
                <MoreIcon size={22} color={color.text.primary} />
              </Tap>
            </View>
          ) : undefined
        }
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        style={styles.scroll}
      >
        {/* 토큰이 죽은 것은 책이 없는 것이 아니다 — 세션이 다시 들어가는 동안 기다린다 */}
        {isPending || (!book && error instanceof Unauthenticated) ? (
          <ActivityIndicator
            style={styles.spinner}
            color={color.text.assistive}
          />
        ) : book ? (
          <BookDetail
            book={book}
            initialTab={tab}
            /*
              진도는 지금 읽는 책만의 것이 아니다 — 어느 책이든 막대가 서고,
              누르면 기록한다. 아직 안 편 책은 빈 막대가 기록할 자리다.
            */
            progress={{
              bookId: book.id,
              currentPage: page,
              totalPages: book.pages ?? 0,
            }}
            onOpenSentence={(sentenceId, liked) =>
              /* 서랍과 같다 — 어느 갈래에서 열었는지가 문장 화면의 지우기 모양을 정한다 */
              router.push({
                pathname: '/sentence/[id]',
                params: liked
                  ? { id: sentenceId, from: 'liked' }
                  : { id: sentenceId },
              })
            }
            /* 다 읽은 책의 쪽은 옮길 일이 없다 — 다시 읽기는 ⋮에 있다 */
            onPressProgress={
              book.status === 'finished'
                ? undefined
                : () =>
                    router.push({
                      pathname: '/progress',
                      params: { bookId: book.id },
                    })
            }
          />
        ) : isUnreachable(error) ? (
          <LoadFailed error={error} onRetry={refetch} />
        ) : (
          <AppText style={styles.missing}>그 책을 찾지 못했어요.</AppText>
        )}
      </ScrollView>

      {/*
        주된 행동은 엄지가 닿는 아래에 고정한다 — 담은 표현을 훑어 내려간 뒤에도 다시
        올라가지 않고 찍는다. 지금 읽는 책이 아니어도 찍고 물을 수 있어야 한다 — 두 권을
        번갈아 읽기도 하고, 예전 책을 다시 펴기도 한다. 어느 책에 담을지는 bookId가 정한다.
      */}
      {book ? (
        <View style={[styles.bar, { paddingBottom: insets.bottom + 12 }]}>
          <BookActions
            stretch
            onCapture={() => openScan(book.id)}
            onAsk={() =>
              router.push({ pathname: '/ask', params: { bookId: book.id } })
            }
          />
        </View>
      ) : null}

      {/* ⋮ — 책 추가와 같은 시트. 자주 쓰지 않는 일이라 머리에 아이콘 하나로 접어 둔다. */}
      <OptionSheet visible={menuOpen} onClose={() => setMenuOpen(false)}>
        {book?.status === 'finished' ? (
          <>
            <DisclosureRow
              icon="bookmark"
              title="처음부터 다시 읽기"
              onPress={() => afterSheet(confirmReread)}
            />
            <DisclosureRow
              icon="clock"
              title="다 읽음 취소하기"
              onPress={() => afterSheet(() => changeStatus('resume'))}
            />
          </>
        ) : (
          <>
            <DisclosureRow
              icon="check"
              title="다 읽었어요"
              onPress={() => afterSheet(() => changeStatus('finish'))}
            />
            {book?.status === 'stopped' ? (
              <DisclosureRow
                icon="bookmark"
                title="이어 읽기"
                onPress={() => afterSheet(() => changeStatus('resume'))}
              />
            ) : (
              <DisclosureRow
                icon="close"
                title="그만 읽기"
                onPress={() => afterSheet(() => changeStatus('stop'))}
              />
            )}
          </>
        )}
        <DisclosureRow
          icon="write"
          title="책 수정하기"
          onPress={() =>
            afterSheet(() =>
              router.push({ pathname: '/book-edit', params: { id } }),
            )
          }
        />
        <DisclosureRow
          icon={<TrashIcon size={19} color={color.text.primary} />}
          title="책 삭제하기"
          onPress={() => afterSheet(confirmDelete)}
        />
      </OptionSheet>
    </View>
  );
}

const STATUS_DONE: Record<BookStatusAction, string> = {
  finish: '다 읽은 책으로 옮겼어요',
  stop: '그만 읽은 책으로 옮겼어요',
  resume: '읽는 중으로 바꿨어요',
  reread: '처음부터 다시 읽어요',
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.base },
  scroll: { flex: 1 },
  content: { paddingHorizontal: gutter, paddingBottom: 32 },
  bar: {
    paddingHorizontal: gutter,
    paddingTop: 12,
    backgroundColor: color.surface.base,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border.hairline,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  spinner: { paddingTop: 40 },
  missing: {
    ...type.label1,
    color: color.text.secondary,
    paddingTop: 40,
    textAlign: 'center',
  },
});
