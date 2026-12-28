import { useRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';

import type { Book } from '@/entities/book/model/types';
import { BookCover } from '@/entities/book/ui/book-cover';
import { color, type } from '@/shared/config';
import {
  AppText,
  Icon,
  pulledPast,
  SwipeGrip,
  Tap,
  useSwipeClose,
} from '@/shared/ui';
import { BUBBLE, popIn, popOut } from './bubbles';

export type Rect = { x: number; y: number; width: number; height: number };
export type PickBook = (book: Book, from: Rect) => void;

const COVER = { width: 66, height: 96 };
/** 이보다 좁으면 그림 표지에 제목이 서지 않아 책을 가려낼 수 없다 */
const READABLE = 58;
/** 한 줄에 네 권. 좁은 화면에서는 제목이 보이게 세 권으로 줄인다. */
const columnsIn = (room: number, gap: number) =>
  (room - gap * 3) / 4 >= READABLE ? 4 : 3;
const ROW = { inset: 26, gap: 12 };
/** 말풍선 한 줄로 다 보이는 수('책 추가' 자리를 뺀다). 이보다 많으면 책장이 마당만큼 커진다. */
export const rowMax = (width: number) =>
  columnsIn(width - ROW.inset, ROW.gap) - 1;

const HEAD = 66;
const PLANK = 9;
const GAP = 19;
const GAP_TOP = 10;
const GAP_END = 22;

function coverSize(room: number, gap: number) {
  const columns = columnsIn(room, gap);
  const width = Math.min(
    COVER.width,
    Math.floor((room - gap * (columns - 1)) / columns),
  );
  return { width, height: Math.round((width * COVER.height) / COVER.width) };
}

/** 고를 책이 세 권까지일 때 — 말풍선 한 줄 */
export function ShelfRow({
  books,
  width,
  taken,
  onPick,
  onAdd,
}: {
  books: Book[];
  /** 말풍선의 폭 */
  width: number;
  /** 지금 맨 위로 날아가는 책 — 그 자리를 비운다 */
  taken?: string;
  onPick: PickBook;
  onAdd: () => void;
}) {
  const size = coverSize(width - ROW.inset, ROW.gap);
  return (
    <View style={styles.row}>
      {books.map((book) => (
        <ShelfBook
          key={book.id}
          book={book}
          size={size}
          hidden={book.id === taken}
          onPick={onPick}
        />
      ))}
      <Tap
        style={[styles.slot, size]}
        onPress={onAdd}
        accessibilityRole="button"
        accessibilityLabel="책 추가"
      >
        <Icon name="plus" size={22} color={color.primaryText} />
      </Tap>
    </View>
  );
}

/** 네 권부터 — 마당만큼 커진 책장. 한 단에 네 권씩(좁으면 세 권)이고 위아래로 민다. */
export function BigShelf({
  books,
  width,
  height,
  origin,
  taken,
  onPick,
  onAdd,
  onClose,
}: {
  books: Book[];
  width: number;
  /** 마당의 높이. 책이 적으면 그만큼만 커진다. */
  height: number;
  /** 책장이 서 있는 자리 — 거기서 커져 나온다 */
  origin: { x: number; y: number };
  taken?: string;
  onPick: PickBook;
  onAdd: () => void;
  onClose: () => void;
}) {
  const swipe = useSwipeClose(onClose);
  const size = coverSize(width - 32, 10);
  const columns = columnsIn(width - 32, 10);
  const rows = Array.from(
    { length: Math.ceil(books.length / columns) },
    (_, r) => books.slice(r * columns, (r + 1) * columns),
  );
  const full =
    HEAD + GAP_TOP + rows.length * (size.height + PLANK + GAP) - GAP + GAP_END;
  const stacks = rows.map((row) => (
    <View key={row[0].id}>
      <View style={styles.stack}>
        {Array.from({ length: columns }, (_, c) =>
          row[c] ? (
            <ShelfBook
              key={row[c].id}
              book={row[c]}
              size={size}
              hidden={row[c].id === taken}
              onPick={onPick}
            />
          ) : (
            <View key={c} style={{ width: size.width }} />
          ),
        )}
      </View>
      <View style={styles.plank} />
    </View>
  ));
  return (
    <Animated.View
      entering={popIn(400)}
      exiting={popOut}
      style={[
        styles.place,
        {
          width,
          height: Math.min(height, full),
          transformOrigin: [origin.x, origin.y, 0],
        },
      ]}
      accessibilityViewIsModal
      onAccessibilityEscape={onClose}
    >
      <Animated.View style={[styles.big, swipe.style]}>
        <GestureDetector gesture={swipe.gesture}>
          <View style={styles.top}>
            <SwipeGrip onClose={onClose} />
            <View style={styles.head}>
              <AppText
                maxFontSizeMultiplier={1.6}
                style={styles.title}
                accessibilityRole="header"
              >
                읽는 책 {books.length}
              </AppText>
              <Tap
                style={styles.action}
                onPress={onAdd}
                accessibilityRole="button"
                accessibilityLabel="책 추가"
              >
                <Icon name="plus" size={23} color={color.primaryText} />
              </Tap>
            </View>
          </View>
        </GestureDetector>
        {full > height ? (
          <ScrollView
            nestedScrollEnabled
            contentContainerStyle={styles.stacks}
            style={styles.scroll}
            onScrollEndDrag={(e) => {
              if (pulledPast(e.nativeEvent.contentOffset.y)) onClose();
            }}
          >
            {stacks}
          </ScrollView>
        ) : (
          /** 다 보이면 스크롤 틀을 두지 않는다 — iOS가 그 위쪽 끝을 흐리게 덮을 때가 있다 */
          <View style={styles.stacks}>{stacks}</View>
        )}
      </Animated.View>
    </Animated.View>
  );
}

function ShelfBook({
  book,
  size,
  hidden,
  onPick,
}: {
  book: Book;
  size: { width: number; height: number };
  hidden: boolean;
  onPick: PickBook;
}) {
  const ref = useRef<View>(null);
  return (
    <View ref={ref} collapsable={false} style={hidden && styles.gone}>
      <Tap
        onPress={() =>
          ref.current?.measureInWindow((x, y, width, height) =>
            onPick(book, { x, y, width, height }),
          )
        }
        accessibilityRole="button"
        accessibilityLabel={`${book.title}, ${book.author}`}
        accessibilityHint="홈 맨 위에 세우기"
      >
        <BookCover
          book={book}
          width={size.width}
          height={size.height}
          radius={6}
        />
      </Tap>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 21,
  },
  slot: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: color.primaryLine,
  },
  gone: { opacity: 0 },

  place: { position: 'absolute', top: 12, left: 32 },
  big: {
    flex: 1,
    borderRadius: 26,
    backgroundColor: BUBBLE,
    boxShadow: `0px 4px 0px ${color.surface.edge}, 0px 10px 24px rgba(60,55,35,0.16)`,
  },
  top: { height: HEAD },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingLeft: 18,
    paddingRight: 12,
  },
  title: { ...type.heading2, flex: 1, fontWeight: '700' },
  action: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flex: 1, borderBottomLeftRadius: 26, borderBottomRightRadius: 26 },
  stacks: {
    paddingHorizontal: 10,
    paddingTop: GAP_TOP,
    paddingBottom: GAP_END,
    gap: GAP,
  },
  stack: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
  },
  /** 책이 놓인 나무 선반 */
  plank: {
    height: PLANK,
    borderRadius: 4,
    backgroundColor: '#D3A877',
    boxShadow: '0px 3px 0px #AE835B',
  },
});
