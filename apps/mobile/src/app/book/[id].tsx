import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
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
  LoadFailed,
  MoreIcon,
  OptionSheet,
  ScreenHeader,
  SheetRow,
  StarIcon,
  Tap,
  TrashIcon,
  showToast,
} from '@/shared/ui';
import { useOpenScan } from '@/widgets/capture/lib/use-open-scan';
import { BookDetail } from '@/widgets/book-detail/ui/book-detail';
import type { BookTab } from '@/widgets/book-detail/ui/book-tabs';
import { BookActions } from '@/widgets/book-hero/ui/book-hero';

/** 책 한 권의 기록 — 홈이나 서랍의 출처 표시에서 들어온다. */
export default function BookScreen() {
  /** tab — 방금 담은 곳을 펴서 보여줄 때 넘어온다(예: 촬영에서 '마음에 든 문장') */
  const { id, tab, kept, from } = useLocalSearchParams<{
    id: string;
    tab?: BookTab;
    /** 담을 때마다 다른 값 — 이미 열려 있던 화면도 `tab`을 맨 위부터 다시 편다 */
    kept?: string;
    /** 홈 화면 위젯을 눌러 왔다 */
    from?: 'widget';
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const openScan = useOpenScan();
  const { data: book, isPending, error, refetch } = useGetBook(id);
  const { data: reading } = useCurrentBook();
  /**
   * 위젯은 앱을 다시 열 때까지 지운 책을 모른다 — 없는 책 앞에 세우지 않고 돌려보낸다. 보통은
   * 홈이고, 문장을 적던 중이었으면 그 화면이다. 홈까지 걷으면 적던 글이 사라진다.
   */
  const isGone = Boolean(error) && !book && !isUnreachable(error);
  useEffect(() => {
    if (from !== 'widget' || !isGone) return;
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [from, isGone, router]);
  const remove = useDeleteBook();
  const update = useUpdateBook(id);
  const status = usePostBookStatus(id);
  const lock = useSubmitLock();

  const [menuOpen, setMenuOpen] = useState(false);
  /** 누르는 즉시 바뀐 것처럼 보인다 */
  const pinned =
    (update.isPending ? update.variables?.pinned : undefined) ??
    book?.pinned ??
    false;

  /**
   * 별 — 누르면 이 책을 홈 맨 위에 고정한다(다른 책의 고정은 풀린다). 홈의 책장에서 고르는
   * 것과 같은 고정이다. 다시 누르면 풀리고, 그때부터 맨 위에는 가장 최근에 읽은 책이 선다.
   */
  const togglePin = () => {
    if (!book || update.isPending) return;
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
        trailing={
          book ? (
            <View style={styles.actions}>
              {/* 홈에는 읽는 중인 책만 선다 — 나머지 책은 고정해도 갈 자리가 없다 */}
              {book.status === 'reading' ? (
                <Tap
                  hitSlop={8}
                  onPress={togglePin}
                  accessibilityRole="button"
                  accessibilityState={{ selected: pinned }}
                  accessibilityLabel={pinned ? '홈 고정 풀기' : '홈에 고정하기'}
                >
                  <StarIcon
                    size={22}
                    filled={pinned}
                    color={pinned ? color.again.edge : color.text.primary}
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
        key={kept}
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
            <SheetRow
              icon="bookmark"
              title="처음부터 다시 읽기"
              onPress={() => afterSheet(confirmReread)}
            />
            <SheetRow
              icon="clock"
              title="다 읽음 취소하기"
              onPress={() => afterSheet(() => changeStatus('resume'))}
            />
          </>
        ) : (
          <>
            <SheetRow
              tone="read"
              icon="check"
              title="다 읽었어요"
              onPress={() => afterSheet(() => changeStatus('finish'))}
            />
            {book?.status === 'stopped' ? (
              <SheetRow
                icon="bookmark"
                title="이어 읽기"
                onPress={() => afterSheet(() => changeStatus('resume'))}
              />
            ) : (
              <SheetRow
                icon="close"
                title="그만 읽기"
                onPress={() => afterSheet(() => changeStatus('stop'))}
              />
            )}
          </>
        )}
        <SheetRow
          icon="write"
          title="책 수정하기"
          onPress={() =>
            afterSheet(() =>
              router.push({ pathname: '/book-edit', params: { id } }),
            )
          }
        />
        <SheetRow
          tone="heart"
          icon={(tint) => <TrashIcon size={19} color={tint} />}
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
