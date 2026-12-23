import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { accent, color, type } from '@/shared/config';
import { AppText, Glass, Icon, Tap, type FilledIconName } from '@/shared/ui';

/**
 * 화면 위에 떠 있는 유리 알약. 화면은 막대 아래로 이어지고, 뒤가 은은히 비친다.
 *
 * 지금 보고 있는 곳만 포인트 색이다. 나머지는 배경으로 물러난다.
 *
 * 잉크가 아니라 포인트 색을 쓴다 — 토큰이 말하는 "지금 보는 것"이 바로 이
 * 자리다. 세 탭 중 하나만 켜져 있으니 화면마다 두 번 켜질 일도 없다.
 */
const TABS: Record<string, { label: string; icon: FilledIconName }> = {
  index: { label: '홈', icon: 'home' },
  drawer: { label: '서랍', icon: 'bookmark' },
  my: { label: '마이', icon: 'person' },
};

export function AppTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <Glass
      style={[styles.bar, { marginBottom: Math.max(insets.bottom - 12, 12) }]}
    >
      {state.routes.map((route, index) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const focused = state.index === index;
        const tint = focused ? color.primaryStrong : color.text.body;

        return (
          <Tap
            key={route.key}
            accessibilityRole="button"
            accessibilityState={focused ? { selected: true } : {}}
            style={[styles.tab, focused ? styles.tabOn : null]}
            onPress={() => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented)
                navigation.navigate(route.name);
            }}
          >
            <Icon name={tab.icon} size={22} color={tint} />
            <AppText
              maxFontSizeMultiplier={1.5}
              style={[
                styles.label,
                { color: tint, fontWeight: focused ? '700' : '600' },
              ]}
            >
              {tab.label}
            </AppText>
          </Tap>
        );
      })}
    </Glass>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignSelf: 'center',
    padding: 4,
    borderRadius: 32,
  },
  tab: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minWidth: 88,
    minHeight: 56,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 28,
  },
  tabOn: { backgroundColor: accent(0.17) },
  label: { ...type.caption2, lineHeight: 13 },
});
