import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  useGetBookSearch,
  type BookSearchResult,
} from '@/entities/book/api/book.api';
import { spineFor } from '@/entities/book/lib/spine';
import { BookCover } from '@/entities/book/ui/book-cover';
import { ApiError } from '@/shared/api/client';
import { color, gutter, type } from '@/shared/config';
import { EmptyState } from '@/shared/ui/empty-state';
import {
  ActionButton,
  AppText,
  Icon,
  Quote,
  ScreenHeader,
  SearchField,
  Tap,
} from '@/shared/ui';

/** 원서를 찾는 곳은 세 글자부터 받는다. 한글은 다른 곳에서 찾아 한 글자도 된다. */
const isTooShort = (query: string) =>
  query.trim().length < 3 &&
  !/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/.test(query);

/**
 * 제목이나 지은이로 찾는다. 서버가 대신 불러오므로 앱에는 검색 키가 없다.
 *
 * 고른 결과를 바로 등록하지 않고 손 입력 화면으로 값을 채워 넘긴다 — 검색
 * 결과의 쪽수나 저자 표기가 어긋날 때가 있고, 그 화면에서 한 번 눈으로 보고
 * 고칠 수 있어야 한다.
 */
export default function BookSearchScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [query, setQuery] = useState('');
  /**
   * 입력이 멈추고 0.4초 뒤에만 묻는다. 글자마다 물으면 「Klara and the Sun」 하나에
   * 요청이 열다섯 번 나가는데, 검색하는 곳(Open Library)의 한도는 사용자마다가 아니라
   * 우리 서버 전체에 초당 한 건이다.
   */
  const [settled, setSettled] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSettled(query), 400);
    return () => clearTimeout(timer);
  }, [query]);
  const typing = query.trim() !== settled.trim();
  const {
    data: results,
    isFetching,
    error,
    refetch,
  } = useGetBookSearch(settled);
  /** 'the'처럼 너무 흔한 말 — 막힌 것이 아니라 더 적으면 된다 */
  const broad = error instanceof ApiError && error.status === 422;
  const busy = typing || isFetching;

  const pick = (book: BookSearchResult) =>
    router.replace({
      pathname: '/book-add',
      params: {
        title: book.title,
        author: book.author,
        pages: book.pages ? String(book.pages) : undefined,
        cover: book.cover,
        genre: book.genre,
      },
    });

  /** 찾던 제목을 그대로 채워 넘긴다 — 방금 친 걸 다시 치게 하지 않는다 */
  const manual = () =>
    router.replace({ pathname: '/book-add', params: { title: query.trim() } });

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
      <ScreenHeader
        leading="back"
        onLeadingPress={() => router.back()}
        title="책 추가"
      />

      <SearchField
        value={query}
        onChangeText={setQuery}
        autoFocus
        placeholder="제목이나 지은이"
        style={styles.field}
        trailing={
          busy && query.trim().length > 0 ? (
            <ActivityIndicator size="small" color={color.text.assistive} />
          ) : null
        }
      />

      <FlatList
        data={results ?? []}
        keyExtractor={(item, i) => `${item.title}-${item.author}-${i}`}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          query.trim().length === 0 || busy ? null : (
            /**
             * 검색이 막힌 것과 책이 없는 것을 다르게 말한다. 막힌 걸 "없어요"로
             * 말하면 독자는 제목을 잘못 친 줄 알고 몇 번이고 다시 친다.
             */
            <View>
              {broad ? (
                <EmptyState title="제목을 조금 더 적어 주세요" />
              ) : error ? (
                <EmptyState
                  mood="sleep"
                  title="책 검색이 잠시 막혔어요"
                  body="제목을 더 적거나 직접 입력해 주세요."
                  action={
                    <ActionButton
                      label="다시 찾기"
                      variant="subtle"
                      onPress={() => void refetch()}
                    />
                  }
                />
              ) : isTooShort(query) ? (
                <EmptyState title="제목이 짧으면 지은이도 함께 적어 주세요" />
              ) : (
                <EmptyState
                  title="찾는 책이 없어요"
                  body="원문 제목이나 지은이 영문 표기로 찾아보세요."
                />
              )}
            </View>
          )
        }
        ListFooterComponent={
          query.trim().length === 0 || busy ? null : (
            <View style={styles.manual}>
              {results?.length ? (
                <AppText style={styles.ask}>찾는 책이 없나요?</AppText>
              ) : null}
              <ActionButton
                label="직접 입력하기"
                variant="subtle"
                icon={<Icon name="write" size={16} color={color.primaryText} />}
                onPress={manual}
                style={styles.manualButton}
              />
            </View>
          )
        }
        renderItem={({ item }) => (
          <Tap
            style={styles.row}
            onPress={() => pick(item)}
            accessibilityRole="button"
            accessibilityLabel={`${item.title}, ${item.author} 추가하기`}
          >
            <BookCover
              blank
              book={{
                id: 'preview',
                title: item.title,
                author: item.author,
                pages: item.pages ?? 0,
                cover: item.cover,
                spine: spineFor(item.title),
                status: 'reading',
              }}
              width={48}
              height={70}
              radius={6}
            />
            <View style={styles.rowText}>
              <Quote numberOfLines={2} style={styles.rowTitle}>
                {item.title}
              </Quote>
              <AppText numberOfLines={1} style={styles.rowMeta}>
                {item.author}
                {item.publisher ? ` · ${item.publisher}` : ''}
              </AppText>
            </View>
            <View style={styles.add}>
              <Icon name="plus" size={16} color={color.primaryText} />
            </View>
          </Tap>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.base },
  field: { marginHorizontal: gutter, marginBottom: 8 },
  list: { paddingHorizontal: gutter, paddingBottom: 24, gap: 4 },
  manual: { alignItems: 'center', gap: 12, paddingTop: 28 },
  ask: { ...type.label1, color: color.text.secondary },
  manualButton: { paddingHorizontal: 22 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  rowText: { flex: 1, gap: 3, minWidth: 0 },
  rowTitle: {
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
    color: color.text.primary,
  },
  add: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.primaryTint,
  },
  rowMeta: { ...type.caption1, color: color.text.meta },
});
