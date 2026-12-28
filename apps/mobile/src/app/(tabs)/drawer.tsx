import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSentenceFeed } from '@/entities/sentence/api/feed.api';
import { color, gutter, type } from '@/shared/config';
import { AppText, Icon, SearchField, Tap, useTabBarSpace } from '@/shared/ui';
import { DrawerList } from '@/widgets/drawer/ui/drawer-list';

/**
 * 서랍 — 담아둔 문장이 모이는 곳(ADR-0004).
 *
 * 문장이 주인이고 표현은 그 안에 칠한 자리다.
 */
export default function DrawerScreen() {
  const insets = useSafeAreaInsets();
  const tabBar = useTabBarSpace();
  const router = useRouter();
  const { feed, waiting: waitingRows } = useSentenceFeed();
  /** 답을 기다리는 문장 — 목록엔 없고, 할 일이라 서랍 위에서 말을 건다 */
  const waiting = waitingRows.length;
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');

  const closeSearch = () => {
    setSearching(false);
    setQuery('');
  };

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        {searching ? (
          <SearchField
            value={query}
            onChangeText={setQuery}
            autoFocus
            placeholder="문장이나 뜻으로 찾기"
            style={styles.searchField}
          />
        ) : (
          <AppText style={styles.title}>서랍</AppText>
        )}
        {feed.length > 0 || searching ? (
          <Tap
            hitSlop={12}
            onPress={() => (searching ? closeSearch() : setSearching(true))}
            accessibilityRole="button"
            accessibilityLabel={searching ? '검색 닫기' : '문장 검색'}
          >
            <Icon
              name={searching ? 'close' : 'search'}
              size={21}
              color={color.text.primary}
            />
          </Tap>
        ) : null}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          styles.contentGrow,
          { paddingBottom: tabBar + gutter },
        ]}
        style={styles.scroll}
      >
        {/* 기다리는 문장은 오류가 아니라 이어서 할 수 있는 일이다(ADR-0003) */}
        {waiting > 0 && !query ? (
          <Tap
            style={styles.waiting}
            onPress={() => router.push('/pending')}
            accessibilityRole="button"
            accessibilityLabel={`답을 기다리는 문장 ${waiting}개 보기`}
          >
            <Icon name="clock" size={16} color={color.again.text} />
            <AppText style={styles.waitingText}>
              답을 기다리는 문장 {waiting}개
            </AppText>
            <Icon name="chevronRight" size={14} color={color.again.text} />
          </Tap>
        ) : null}

        <DrawerList
          query={query}
          onOpen={(id, liked) =>
            router.push({
              pathname: '/sentence/[id]',
              params: liked ? { id, from: 'liked' } : { id },
            })
          }
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.base },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: gutter,
    paddingBottom: 14,
    gap: 12,
  },
  title: { ...type.title3, flex: 1, color: color.text.primary },
  searchField: { flex: 1 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: gutter, gap: 12 },
  waiting: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 18,
    backgroundColor: color.again.bg,
  },
  waitingText: {
    flex: 1,
    ...type.label2,
    fontWeight: '600',
    color: color.again.text,
  },
  contentGrow: { flexGrow: 1 },
});
