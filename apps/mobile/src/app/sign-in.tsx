import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation } from '@tanstack/react-query';

import type { ProviderName } from '@/shared/api/types';
import { color, gutter, ledge, type } from '@/shared/config';
import { useFontScale } from '@/shared/lib/use-settled-window';
import { readLastProvider } from '@/shared/session/last-provider';
import {
  configured,
  isReviewModeEnabled,
  SignInCancelled,
  SignInFailed,
} from '@/shared/session/oauth';
import { useSession } from '@/shared/session/session';
import { AppText, BRAND, BrandLogo, Icon, SproutIsle, Tap } from '@/shared/ui';

/**
 * 한국 독자가 가장 많이 쓰는 순서. Apple은 크기와 자리가 다른 것과 같아야 한다 —
 * 더 작거나 구석에 두면 심사에서 걸린다(Apple 로그인 가이드라인).
 */
const PROVIDERS: ProviderName[] = ['kakao', 'naver', 'google', 'apple'];

/**
 * 로그인 — 가입과 로그인을 나누지 않는다. 처음 온 계정이면 독자를 만들고
 * 아니면 있던 독자로 이어진다. 비밀번호는 만들지 않는다.
 *
 * 두 길로 온다. **로그인 없이 쓰던 독자가 스스로 열었으면** 닫고 돌아갈 수 있고,
 * 로그인하면 쓰던 기록이 그 계정으로 옮겨진다. **이 기기에서 로그인했던 사람이
 * 돌아왔으면** 문처럼 선다 — 익명으로 들어가면 원래 계정과 따로 노는 기록이 생긴다.
 *
 * 지난번에 쓴 버튼에는 '최근 로그인'을 띄운다. 넷 중 무엇으로 가입했는지 잊고 다른
 * 버튼을 누르면 빈 계정이 새로 생긴다.
 */
export default function SignInScreen() {
  const insets = useSafeAreaInsets();
  const large = useFontScale() > 1.4;
  const router = useRouter();
  const { status, reader, signIn, reviewSignIn, problem } = useSession();
  /** 익명으로 쓰다 스스로 연 화면 — 닫고 돌아갈 수 있다 */
  const browsing = status === 'in' && Boolean(reader?.anonymous);
  const [recent, setRecent] = useState<ProviderName | null>(null);
  const [reviewMode, setReviewMode] = useState(false);
  const [reviewModalVisible, setReviewModalVisible] = useState(false);
  const [reviewUsername, setReviewUsername] = useState('');
  const [reviewPassword, setReviewPassword] = useState('');
  const passwordRef = useRef<TextInput>(null);

  useEffect(() => {
    isReviewModeEnabled().then(setReviewMode);
    readLastProvider().then(setRecent);
  }, []);

  const onSignInError = (error: Error) => {
    if (error instanceof SignInCancelled) return;
    if (error instanceof SignInFailed) {
      Alert.alert('로그인하지 못했어요', error.message);
      return;
    }
    Alert.alert('로그인하지 못했어요', error.message);
  };

  const providerMutation = useMutation({
    mutationFn: (provider: ProviderName) => signIn(provider),
    onError: onSignInError,
  });

  const reviewMutation = useMutation({
    mutationFn: ({
      username,
      password,
    }: {
      username: string;
      password: string;
    }) => reviewSignIn(username, password),
    onError: onSignInError,
    onSuccess: () => setReviewModalVisible(false),
  });

  return (
    <View style={styles.screen}>
      {browsing ? (
        <Tap
          hitSlop={12}
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="닫기"
          style={[styles.close, { top: insets.top + 6 }]}
        >
          <Icon name="close" size={20} color={color.text.primary} />
        </Tap>
      ) : null}

      {/* 글자를 키우면 버튼 넷이 한 화면을 넘는다 — 그때만 밀린다 */}
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
        ]}
        alwaysBounceVertical={false}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.head}>
          <SproutIsle mood="happy" width={large ? 170 : 250} />
          <AppText
            maxFontSizeMultiplier={1.6}
            accessibilityRole="header"
            style={styles.words}
          >
            {browsing
              ? '담아둔 기록을\n다른 기기에서도 이어 보세요'
              : '담아둔 기록을\n이어서 보세요'}
          </AppText>
        </View>

        <View style={styles.foot}>
          {/* 자동으로 들어가려다 막혔으면 왜인지 그대로 보여준다 — 대개 백엔드가 꺼져 있다 */}
          {problem ? <AppText style={styles.problem}>{problem}</AppText> : null}

          {reviewMode ? (
            <Tap
              style={styles.reviewLoginBtn}
              accessibilityLabel="아이디·비밀번호로 로그인"
              onPress={() => setReviewModalVisible(true)}
            >
              <AppText
                maxFontSizeMultiplier={1.5}
                style={styles.reviewLoginBtnText}
              >
                로그인하기
              </AppText>
            </Tap>
          ) : null}

          <View style={styles.providers}>
            {PROVIDERS.map((name) => (
              <ProviderButton
                key={name}
                name={name}
                ready={configured(name)}
                recent={recent === name}
                loading={
                  providerMutation.isPending &&
                  providerMutation.variables === name
                }
                locked={
                  (providerMutation.isPending &&
                    providerMutation.variables !== name) ||
                  reviewMutation.isPending
                }
                onPress={() => providerMutation.mutate(name)}
              />
            ))}
          </View>
        </View>
      </ScrollView>

      {reviewMode ? (
        <Modal
          visible={reviewModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setReviewModalVisible(false)}
        >
          <Pressable style={styles.overlay} onPress={Keyboard.dismiss}>
            <Pressable>
              <View style={styles.sheet}>
                <AppText style={styles.sheetTitle}>로그인</AppText>
                <TextInput
                  style={styles.reviewInput}
                  placeholder="아이디"
                  placeholderTextColor={color.text.meta}
                  value={reviewUsername}
                  onChangeText={setReviewUsername}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                  editable={!reviewMutation.isPending}
                />
                <TextInput
                  ref={passwordRef}
                  style={styles.reviewInput}
                  placeholder="비밀번호"
                  placeholderTextColor={color.text.meta}
                  value={reviewPassword}
                  onChangeText={setReviewPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  returnKeyType="done"
                  onSubmitEditing={() => {
                    if (
                      reviewUsername &&
                      reviewPassword &&
                      !reviewMutation.isPending
                    ) {
                      reviewMutation.mutate({
                        username: reviewUsername,
                        password: reviewPassword,
                      });
                    }
                  }}
                  editable={!reviewMutation.isPending}
                />
                <Tap
                  style={[
                    styles.reviewBtn,
                    (!reviewUsername ||
                      !reviewPassword ||
                      providerMutation.isPending ||
                      reviewMutation.isPending) &&
                      styles.reviewBtnOff,
                  ]}
                  accessibilityLabel="심사용 계정으로 로그인"
                  onPress={() =>
                    reviewMutation.mutate({
                      username: reviewUsername,
                      password: reviewPassword,
                    })
                  }
                  disabled={
                    !reviewUsername ||
                    !reviewPassword ||
                    providerMutation.isPending ||
                    reviewMutation.isPending
                  }
                >
                  {reviewMutation.isPending ? (
                    <ActivityIndicator color={color.text.onInk} />
                  ) : (
                    <AppText style={styles.reviewBtnText}>로그인</AppText>
                  )}
                </Tap>
                <Tap
                  style={styles.cancelBtn}
                  onPress={() => setReviewModalVisible(false)}
                  disabled={reviewMutation.isPending}
                >
                  <AppText style={styles.cancelBtnText}>취소</AppText>
                </Tap>
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}
    </View>
  );
}

/**
 * 아직 쓸 수 없는 제공자(키가 없거나, Apple처럼 이 빌드에 권한이 없는 것)는
 * 흐리게 두고 누르지 못하게 한다 — 숨기지 않는다. 사라지면 '이 앱은 Apple
 * 로그인이 없구나'로 읽히고, 흐리면 '아직 안 됨'으로 읽힌다.
 */
function ProviderButton({
  name,
  ready,
  recent,
  loading,
  locked,
  onPress,
}: {
  name: ProviderName;
  ready: boolean;
  /** 이 기기에서 지난번에 쓴 제공자 */
  recent: boolean;
  loading: boolean;
  /** 다른 제공자로 로그인하는 중 — 두 창이 겹쳐 뜨지 않게 막는다 */
  locked: boolean;
  onPress: () => void;
}) {
  const brand = BRAND[name];
  const off = !ready || locked || loading;
  const face = FACE[name];

  return (
    <View>
      <Tap
        onPress={onPress}
        disabled={off}
        accessibilityRole="button"
        accessibilityLabel={
          (ready
            ? `${brand.label}로 로그인`
            : `${brand.label}로 로그인, 준비 중`) +
          (recent ? ', 최근에 쓴 방법' : '')
        }
        accessibilityState={{ disabled: off, busy: loading }}
        style={[
          styles.provider,
          { backgroundColor: brand.background, ...ledge(face.edge) },
          brand.border ? { borderWidth: 1, borderColor: brand.border } : null,
          !ready ? styles.unready : null,
        ]}
      >
        {loading ? (
          <ActivityIndicator color={face.text} />
        ) : (
          <BrandLogo name={name} size={19} />
        )}
        <AppText
          maxFontSizeMultiplier={1.5}
          style={[styles.providerLabel, { color: face.text }]}
        >
          {brand.label}로 로그인
        </AppText>
      </Tap>
      {recent ? (
        <View style={styles.recent} pointerEvents="none">
          <AppText maxFontSizeMultiplier={1.3} style={styles.recentLabel}>
            최근 로그인
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

/** 버튼 글자와 아래 단. 바탕은 각 회사의 색(`BRAND`)이다 */
const FACE: Record<ProviderName, { text: string; edge: string }> = {
  kakao: { text: '#191600', edge: '#D9C300' },
  naver: { text: '#FFFFFF', edge: '#02994A' },
  google: { text: '#1F1F1F', edge: '#DDD5C6' },
  apple: { text: '#FFFFFF', edge: '#4A4640' },
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.base },
  content: { flexGrow: 1, gap: 24, paddingHorizontal: gutter },
  /** 남는 자리의 가운데에 선다 — 위에 붙이면 아래 로그인 버튼과 사이가 휑하다 */
  head: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
  },
  words: { ...type.title3, textAlign: 'center', color: color.text.primary },

  foot: { gap: 16 },
  problem: {
    ...type.caption1,
    lineHeight: 20,
    textAlign: 'center',
    color: color.status.cautionary,
  },

  providers: { gap: 15 },
  provider: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 18,
  },
  providerLabel: { fontSize: 16, fontWeight: '700' },
  /** 아직 쓸 수 없는 것 — 브랜드 색은 지키되 흐리게 */
  unready: { opacity: 0.32 },
  /** 버튼 위 모서리에 걸친다 — 줄에 끼우면 넷의 간격이 어긋난다 */
  recent: {
    position: 'absolute',
    top: -10,
    right: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 11,
    backgroundColor: color.primary,
  },
  recentLabel: {
    ...type.caption2,
    fontWeight: '600',
    color: color.text.onInk,
  },

  close: { position: 'absolute', left: gutter, zIndex: 1 },

  reviewLoginBtn: {
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: color.primary,
  },
  reviewLoginBtnText: {
    ...type.label1,
    color: color.primaryText,
  },

  overlay: {
    flex: 1,
    backgroundColor: 'rgba(28,25,21,0.48)',
    justifyContent: 'center',
    paddingHorizontal: gutter,
  },
  sheet: {
    backgroundColor: color.surface.base,
    borderRadius: 20,
    padding: 24,
    gap: 12,
  },
  sheetTitle: {
    ...type.title3,
    color: color.text.primary,
    marginBottom: 4,
  },

  reviewInput: {
    ...type.body2,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: color.border.default,
    color: color.text.primary,
    backgroundColor: color.surface.base,
  },
  reviewBtn: {
    height: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.primary,
  },
  reviewBtnOff: { opacity: 0.4 },
  reviewBtnText: { ...type.label1, color: color.text.onInk },
  cancelBtn: {
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    ...type.body2,
    color: color.text.secondary,
  },
});
