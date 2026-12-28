import { Tabs } from 'expo-router/js-tabs';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated';

import {
  CoverTabBarProvider,
  TabBarSpaceProvider,
  type TabBarCover,
} from '@/shared/ui';
import { AppTabBar } from '@/widgets/app-tab-bar/ui/app-tab-bar';
import { HomeWidget } from '@/widgets/home-widget/ui/home-widget';
import { LoginBanner } from '@/widgets/login-banner/ui/login-banner';
import { useReminderSync } from '@/widgets/review-reminder/model/use-reminder';

/**
 * 홈 · 서랍 · 마이. 탭 바는 디자인 그대로 직접 그린다(`widgets/app-tab-bar`).
 * 어느 탭에서도 물러나지 않는다 — 탭 바가 사라지면 나가는 길이 헤더 하나뿐이 된다.
 * 로그인 없이 쓰는 독자에게는 탭 바 바로 위에 로그인 배너가 늘 떠 있다(`LoginBanner`).
 *
 * 퀴즈는 MVP에서 뺐다. 만들다 만 게 아니라 이번 출시엔 안 낸다는 결정이다.
 */
export default function TabsLayout() {
  /** 복습 알림 이레치 예약을 새로 짠다 — 로그인한 뒤 탭에 들어와 있을 때만 돈다 */
  useReminderSync();

  /** 떠 있는 막대가 가리는 높이 — 탭 화면이 그만큼 스크롤 끝을 비운다 */
  const [space, setSpace] = useState(0);
  /** 화면이 판을 펼쳐 두었는가 — 그동안 막대는 읽히지 않는다 */
  const [covered, setCovered] = useState<TabBarCover>(null);
  const gone = covered === 'gone';
  /** 옅게 지우지 않고 내려 보낸다 — `opacity: 0`이면 유리가 다시 그려지지 않는다 */
  const drop = useAnimatedStyle(
    () => ({
      transform: [
        { translateY: withTiming(gone ? space + 24 : 0, { duration: 280 }) },
      ],
    }),
    [gone, space],
  );

  return (
    <CoverTabBarProvider value={setCovered}>
      <TabBarSpaceProvider value={space}>
        <Tabs
          screenOptions={{ headerShown: false }}
          tabBar={(props) => (
            <Animated.View
              style={[styles.float, drop]}
              /*
                막대 양옆의 빈 곳은 뒤의 화면이 누름을 받는다. 판이 펼쳐진 동안에는 막대 위를
                눌러도 바깥을 누른 것이다 — 탭이 바뀌지 않고 판이 닫힌다.
              */
              pointerEvents={covered ? 'none' : 'box-none'}
              accessibilityElementsHidden={covered !== null}
              onLayout={(e) => setSpace(e.nativeEvent.layout.height)}
            >
              <LoginBanner />
              <AppTabBar {...props} />
            </Animated.View>
          )}
        >
          <Tabs.Screen name="index" options={{ title: '홈' }} />
          <Tabs.Screen name="drawer" options={{ title: '서랍' }} />
          <Tabs.Screen name="my" options={{ title: '마이' }} />
        </Tabs>
        <HomeWidget />
      </TabBarSpaceProvider>
    </CoverTabBarProvider>
  );
}

const styles = StyleSheet.create({
  float: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
