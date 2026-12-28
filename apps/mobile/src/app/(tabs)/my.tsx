import { useRouter } from 'expo-router';
import { Alert, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useGetAskQuota } from '@/entities/ask/api/ask.api';
import { refillLabel, usagePercent } from '@/entities/ask/lib/quota';
import { useGetBooks } from '@/entities/book/api/book.api';
import { useGetItems } from '@/entities/lexical-item/api/item.api';
import { useDeleteAccount } from '@/entities/reader/api/reader.api';
import { useGetReadingWeek } from '@/entities/reading/api/reading.api';
import {
  PRIVACY_POLICY_URL,
  cardSurface,
  color,
  gutter,
  type,
} from '@/shared/config';
import { alertFailure } from '@/shared/lib/alert-failure';
import { useSession } from '@/shared/session/session';
import {
  AppText,
  Card,
  Icon,
  Keepsake,
  LoneSprout,
  ProgressBar,
  showToast,
  Tap,
  useTabBarSpace,
} from '@/shared/ui';
import { ReminderSettings } from '@/widgets/review-reminder/ui/reminder-settings';

/**
 * 마이 — 이번 달 사용량과, 쌓인 것들.
 *
 * 레벨은 없다. 한때 '내 레벨'을 맨 위에 두고 책을 끝낼 때마다 다시 물었는데,
 * 한국어 책과 영어 밖의 원서까지 담게 되면서 사람 하나에 레벨 하나가 맞지
 * 않게 됐다(`readers/reader.schema.ts`).
 *
 * 기다리는 문장은 여기 없다. 답을 기다리는 문장은 **할 일**이지 설정이 아니라서,
 * 문장이 사는 곳(서랍)에서 말을 건다 — 여기 두면 세 탭을 건너야 닿고, 줄이
 * 하나도 없을 땐 아예 보이지 않아서 있는 줄도 모른다.
 */
export default function MyScreen() {
  const insets = useSafeAreaInsets();
  const tabBar = useTabBarSpace();
  const router = useRouter();
  const { signOut, forget, reader: session } = useSession();
  /** 로그인 없이 쓰는 중 — 로그아웃하면 기록에 다시 닿을 길이 없어서 그 대신 로그인을 권한다 */
  const anonymous = Boolean(session?.anonymous);
  const deleteAccount = useDeleteAccount();
  const { data: books } = useGetBooks();
  const { data: items } = useGetItems();
  const { data: quota } = useGetAskQuota();
  const { data: week } = useGetReadingWeek();
  const finished = books?.filter((b) => b.status === 'finished').length;
  const again = items?.filter((i) => i.met > 1).length;
  const left = quota?.remaining ?? 0;
  const ratio = quota?.ratio ?? 0;
  const used = usagePercent(ratio);

  /** 되돌릴 수 없는 일은 한 번 묻는다 — 다시 들어오려면 로그인부터다 */
  const confirmSignOut = () =>
    Alert.alert(
      '로그아웃할까요?',
      '담아둔 것은 그대로 있어요. 다시 로그인하면 이어서 볼 수 있어요.',
      [
        { text: '그대로 둘게요', style: 'cancel' },
        { text: '로그아웃', style: 'destructive', onPress: signOut },
      ],
    );

  /**
   * 계정 삭제 — 로그아웃과 달리 되돌릴 수 없어서 무엇이 지워지는지를 그대로 말하고 한 번
   * 묻는다. 서버가 끝내면 기기에서도 로그아웃과 같은 길로 정리한다(토큰·캐시·알림).
   */
  const confirmDelete = () =>
    Alert.alert(
      '계정을 삭제할까요?',
      '담아둔 책과 문장, 표현, 읽은 기록이 모두 지워지고 되돌릴 수 없어요.',
      [
        { text: '그대로 둘게요', style: 'cancel' },
        {
          text: '삭제',
          style: 'destructive',
          onPress: async () => {
            /** `mutate`의 `onSuccess`는 그사이 이 화면이 사라지면 불리지 않는다 */
            try {
              await forget(deleteAccount.mutateAsync);
              router.replace('/');
              showToast('계정을 삭제했어요');
            } catch (error) {
              alertFailure(
                '삭제하지 못했어요',
                error,
                '잠시 후 다시 시도해 주세요.',
              );
            }
          },
        },
      ],
    );

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <AppText maxFontSizeMultiplier={1.6} style={styles.title}>
          마이
        </AppText>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: tabBar + gutter },
        ]}
        style={styles.scroll}
      >
        {anonymous ? (
          <Tap
            onPress={() => router.push('/sign-in')}
            accessibilityRole="button"
            style={styles.login}
          >
            <LoneSprout mood="awake" size={50} />
            <View style={styles.loginText}>
              <AppText maxFontSizeMultiplier={1.8} style={styles.loginTitle}>
                로그인하기
              </AppText>
              <AppText maxFontSizeMultiplier={1.8} style={styles.loginBody}>
                기록을 지키고 질문도 늘려요
              </AppText>
            </View>
            <Icon name="chevronRight" size={16} color={color.text.assistive} />
          </Tap>
        ) : null}

        {/*
          사용량은 늘 보인다 — 숨겼다가 다 썼을 때 처음 보이면 독자는 속았다고 느낀다.
          금액도 횟수도 아니라 쓴 비율로만 말한다(`usagePercent`).
        */}
        <Card style={styles.quota}>
          <View style={styles.quotaHead}>
            <AppText style={styles.quotaLabel}>이번 달 질문</AppText>
            <AppText style={styles.quotaValue}>
              {quota ? `${used}% 사용` : '–'}
            </AppText>
          </View>
          <ProgressBar
            value={ratio}
            fill={ratio >= 0.8 ? color.status.cautionary : color.primary}
            edge={
              ratio >= 0.8 ? color.status.cautionaryEdge : color.primaryStrong
            }
          />
          {quota && left <= 0 ? (
            <AppText style={styles.quotaHint}>
              {refillLabel(quota.resetsOn)}에 다시 물어볼 수 있어요
            </AppText>
          ) : null}
        </Card>

        <View style={styles.stats}>
          <Stat label="담은 표현" value={items?.length} />
          <Stat label="다시 만남" value={again} />
          <Stat label="이번 주 읽은 날" value={week?.days} />
        </View>

        <Card style={styles.list}>
          {/* 읽는 중이 아닌 책은 홈에 서지 않는다 — 다시 찾아갈 길이 여기다 */}
          <Tap
            onPress={() => router.push('/bookshelf')}
            accessibilityRole="button"
            style={styles.row}
          >
            <Keepsake name="books" />
            <AppText style={styles.rowTitle}>다 읽은 책</AppText>
            <AppText style={styles.rowValue}>
              {finished === undefined ? '–' : `${finished}권`}
            </AppText>
            <Icon name="chevronRight" size={16} color={color.text.assistive} />
          </Tap>
          <View style={styles.rule} />
          <ReminderSettings />
          <View style={styles.rule} />
          <Tap
            onPress={() => router.push('/onboarding')}
            accessibilityRole="button"
            style={styles.row}
          >
            <Keepsake name="bench" />
            <AppText style={styles.rowTitle}>사용 방법</AppText>
            <Icon name="chevronRight" size={16} color={color.text.assistive} />
          </Tap>
        </Card>

        <View style={styles.exits}>
          <TextLink
            label="개인정보 처리방침"
            onPress={() =>
              Linking.openURL(PRIVACY_POLICY_URL).catch(() =>
                Alert.alert('열지 못했어요', '잠시 뒤에 다시 시도해 주세요.'),
              )
            }
          />
          {/* 익명 독자에게는 나갈 계정도, 지울 계정도 없다 */}
          {anonymous ? null : (
            <>
              <TextLink label="로그아웃" onPress={confirmSignOut} />
              <TextLink
                label={deleteAccount.isPending ? '삭제하는 중…' : '계정 삭제'}
                tone={color.status.negative}
                disabled={deleteAccount.isPending}
                onPress={confirmDelete}
              />
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

/** 아직 못 받은 수는 0이 아니라 '–'다 — 0은 기록이 사라진 것처럼 읽힌다 */
function Stat({ label, value }: { label: string; value?: number }) {
  return (
    <View style={styles.stat} accessible>
      <AppText style={styles.statValue}>{value ?? '–'}</AppText>
      <AppText style={styles.statLabel}>{label}</AppText>
    </View>
  );
}

function TextLink({
  label,
  tone = color.text.secondary,
  disabled,
  onPress,
}: {
  label: string;
  tone?: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={styles.link}
    >
      <AppText style={[styles.linkLabel, { color: tone }]}>{label}</AppText>
    </Tap>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.base },
  header: { paddingHorizontal: gutter, paddingBottom: 14 },
  title: { ...type.title3, color: color.text.primary },
  scroll: { flex: 1 },
  content: { paddingHorizontal: gutter, gap: 16 },

  login: {
    ...cardSurface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 18,
  },
  loginText: { flex: 1, minWidth: 0, gap: 2 },
  loginTitle: { ...type.body2, fontWeight: '700', color: color.text.primary },
  loginBody: { ...type.label2, color: color.text.secondary },

  quota: { padding: 18, gap: 12 },
  quotaHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: 12,
  },
  quotaLabel: { ...type.label1, fontWeight: '600', color: color.text.primary },
  quotaValue: { ...type.label1, fontWeight: '700', color: color.text.primary },
  quotaHint: { ...type.label2, color: color.text.secondary },

  stats: { flexDirection: 'row', paddingVertical: 6 },
  stat: { flex: 1, alignItems: 'center', gap: 3 },
  statValue: { ...type.title3, fontWeight: '700', color: color.text.primary },
  statLabel: {
    ...type.caption1,
    textAlign: 'center',
    color: color.text.secondary,
  },

  list: { paddingHorizontal: 18, paddingVertical: 6 },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 14 },
  rowTitle: {
    ...type.body2,
    flex: 1,
    fontWeight: '600',
    color: color.text.primary,
  },
  rowValue: { ...type.label1, fontWeight: '700', color: color.text.primary },
  rule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: color.border.default,
  },

  exits: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: 8,
  },
  link: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  linkLabel: { ...type.label2 },
});
