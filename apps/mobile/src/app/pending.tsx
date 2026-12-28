import { useRouter } from 'expo-router';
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
  useGetPendingAsks,
  useGetAskQuota,
  usePostAdBonus,
  usePostResolveAsk,
} from '@/entities/ask/api/ask.api';
import { refillLabel } from '@/entities/ask/lib/quota';
import { explainAskError } from '@/entities/ask/lib/explain-error';
import { toBook } from '@/entities/book/api/book.api';
import { useDeleteSentence } from '@/entities/sentence/api/sentence.api';
import { showRewarded } from '@/shared/ads/ads';
import { color, gutter, type } from '@/shared/config';
import { Unauthenticated } from '@/shared/api/client';
import { alertFailure } from '@/shared/lib/alert-failure';
import { savedLabel } from '@/shared/lib/date';
import { useSession } from '@/shared/session/session';
import {
  AskingOverlay,
  ActionButton,
  AppText,
  EmptyState,
  LoadFailed,
  ScreenHeader,
  SproutIsle,
} from '@/shared/ui';
import { PendingList } from '@/widgets/pending-asks/ui/pending-list';

/**
 * 답을 기다리는 문장들.
 *
 * 여기가 이 앱의 유일한 권유 자리다 — 광고도 결제도 읽는 중에 끼어들지 않고,
 * 이미 멈춰 선 이 화면에서만 말을 건다. (Q27·Q28)
 */
export default function PendingScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const asks = useGetPendingAsks();
  const pending = asks.data ?? [];
  const quotaQuery = useGetAskQuota();
  const quota = quotaQuery.data;
  /** 못 받은 것을 '기다리는 문장이 없다'나 '질문을 다 썼다'로 말하지 않는다 */
  const failed = [asks, quotaQuery].filter((q) => q.isError && !q.data);
  const resolve = usePostResolveAsk();
  const remove = useDeleteSentence();
  const claim = usePostAdBonus();
  /**
   * 로그인 없이 쓰는 독자는 몫이 작다(약 5번). 그걸 다 쓴 여기가 로그인을 권하는 자리다 —
   * 더 묻고 싶은 순간이라 왜 로그인하는지가 저절로 설명된다. 광고 대신 로그인을 먼저
   * 내민다. 로그인하면 정식 몫이 생기고, 기다리던 문장도 그대로 옮겨 간다.
   */
  const anonymous = Boolean(useSession().reader?.anonymous);
  const [watching, setWatching] = useState(false);
  const left = quota?.remaining ?? 0;
  /** 하루 몫을 다 받았으면 광고를 보여 주기 전에 막는다 — 보고 나서 거절당하면 헛수고다 */
  const adsExhausted = quota?.adsLeftToday === 0;

  /**
   * 하나를 골라 다시 묻는다. 답이 오면 그 문장 화면을 뜻을 편 채로 연다 — 표현을
   * 고르는 자리가 거기라서다. 한동안 여기서 묻기만 하고 화면은 그대로여서, 답은
   * 왔는데 표현을 고를 길이 없었다.
   */
  async function open(askId: string) {
    if (resolve.isPending) return;
    try {
      const view = await resolve.mutateAsync(askId);
      if (view.ask.status === 'answered' && view.sentence) {
        router.push({
          pathname: '/sentence/[id]',
          params: { id: view.sentence._id, reveal: '1' },
        });
        return;
      }
      Alert.alert(
        view.ask.pendingReason === '질문 소진'
          ? '이번 달 질문을 다 쓰셨어요'
          : '아직 답을 받지 못했어요',
        view.ask.pendingReason === '질문 소진'
          ? '다음 달 1일에 다시 물어볼 수 있어요.'
          : '잠시 뒤에 다시 눌러주세요. 문장은 그대로 기다려요.',
      );
    } catch (error) {
      const failure = explainAskError(error);
      if (!(error instanceof Unauthenticated))
        Alert.alert(failure.title, failure.message);
    }
  }

  /** 더 물어볼 필요가 없어진 문장 — 질문과 함께 지운다 */
  function confirmRemove(askId: string) {
    const sentenceId = pending.find((view) => view.ask._id === askId)?.sentence
      ?._id;
    if (!sentenceId || remove.isPending) return;
    Alert.alert('이 문장을 지울까요?', '기다리던 질문도 함께 지워져요.', [
      { text: '그대로 둘게요', style: 'cancel' },
      {
        text: '지우기',
        style: 'destructive',
        onPress: () =>
          remove.mutate(sentenceId, {
            onError: (error) => alertFailure('지우지 못했어요', error),
          }),
      },
    ]);
  }

  /** 광고를 끝까지 봤을 때만 서버에 보상을 청구한다 */
  async function watchAd() {
    setWatching(true);
    try {
      if (!(await showRewarded())) {
        Alert.alert(
          '광고를 보지 못했어요',
          '끝까지 보셔야 질문이 생겨요. 지금 보여줄 광고가 없을 수도 있으니 잠시 뒤에 다시 해주세요.',
        );
        return;
      }
      await claim.mutateAsync();
    } catch (error) {
      alertFailure('질문을 받지 못했어요', error, '잠시 뒤에 다시 해주세요.');
    } finally {
      setWatching(false);
    }
  }

  const loaded = !failed.length && asks.data && quota;
  const spent = Boolean(loaded && pending.length && left <= 0);

  return (
    <View style={styles.screen}>
      <ScreenHeader
        leading="back"
        onLeadingPress={() => router.back()}
        title="기다리는 문장"
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: spent ? 24 : insets.bottom + 24 },
        ]}
        style={styles.scroll}
      >
        {failed.length ? (
          <LoadFailed
            error={failed[0].error}
            onRetry={() => failed.forEach((query) => void query.refetch())}
          />
        ) : !asks.data || !quota ? (
          <ActivityIndicator color={color.text.assistive} />
        ) : !pending.length ? (
          <EmptyState mood="happy" title="기다리는 문장이 없어요" />
        ) : (
          <>
            {spent ? null : (
              <AppText style={styles.guide}>묻고 싶은 문장을 누르세요</AppText>
            )}
            <PendingList
              asks={pending.map((view) => ({
                id: view.ask._id,
                text: view.sentence?.text ?? '',
                page: view.sentence?.page,
                capturedLabel: savedLabel(view.ask.createdAt),
                /** 우리 쪽 문제로 못 푼 것만 이유를 적는다. 한도가 찬 것은 아래에서 한 번 말한다 */
                failure:
                  view.ask.pendingReason === '연결 실패' ||
                  view.ask.pendingReason === '중간에 끊김'
                    ? view.ask.pendingReason
                    : undefined,
                book: view.book ? toBook(view.book) : undefined,
              }))}
              onPressAsk={open}
              onRemove={confirmRemove}
              busyId={resolve.isPending ? resolve.variables : undefined}
            />

            {spent ? (
              <View style={styles.spent}>
                <SproutIsle mood="sleep" width={176} />
                <AppText style={styles.spentTitle}>
                  {anonymous
                    ? '로그인하면 더 물어볼 수 있어요'
                    : '이번 달 질문을 다 썼어요'}
                </AppText>
                <AppText style={styles.spentBody}>
                  {anonymous
                    ? '지금까지 담은 기록도 그대로 이어져요'
                    : `${refillLabel(quota.resetsOn)}에 다시 물어볼 수 있어요`}
                </AppText>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* 이 앱의 유일한 권유 자리다. 질문이 남아 있으면 아무것도 내밀지 않는다(ADR-0003) */}
      {spent ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          {anonymous ? (
            <ActionButton
              label="로그인하기"
              onPress={() => router.push('/sign-in')}
            />
          ) : (
            <ActionButton
              variant="subtle"
              label={
                adsExhausted
                  ? '오늘 보상을 모두 받았어요'
                  : '광고 보고 질문 받기'
              }
              loading={watching}
              disabled={adsExhausted}
              onPress={watchAd}
            />
          )}
        </View>
      ) : null}

      <AskingOverlay visible={resolve.isPending} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.base },
  scroll: { flex: 1 },
  content: { paddingHorizontal: gutter, gap: 16 },
  guide: { ...type.label1, color: color.text.secondary },
  spent: { alignItems: 'center', gap: 6, paddingTop: 36, paddingBottom: 12 },
  spentTitle: { ...type.heading2, marginTop: 14, textAlign: 'center' },
  spentBody: {
    ...type.label1,
    textAlign: 'center',
    color: color.text.secondary,
  },
  footer: { paddingHorizontal: gutter, paddingTop: 12 },
});
