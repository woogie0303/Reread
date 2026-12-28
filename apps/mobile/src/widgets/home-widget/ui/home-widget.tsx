import { useIsMutating } from '@tanstack/react-query';
import { requireNativeView } from 'expo';
import { Image } from 'expo-image';
import { useEffect, useRef, useState, type Ref } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { useGetReadingBooks } from '@/entities/book/api/book.api';
import type { Book } from '@/entities/book/model/types';
import { PaintedCover } from '@/entities/book/ui/painted-cover';
import {
  SAVING,
  SHELF_ID,
  useGetGarden,
} from '@/entities/garden/api/garden.api';
import type { Garden } from '@/entities/garden/model/types';
import { useGetReadingWeek } from '@/entities/reading/api/reading.api';
import { useGarden } from '@/shared/features/features';
import { saveHomeWidget } from '@/shared/home-widget/home-widget';
import { useSession } from '@/shared/session/session';

type CoverHandle = { shoot: (name: string, look: string) => Promise<void> };
const Cover = requireNativeView<ViewProps & { ref?: Ref<CoverHandle> }>(
  'HomeWidget',
  'Cover',
);

const SIZE = { width: 100, height: 154 };

/**
 * 홈 화면 위젯에 보일 것을 적어 둔다. 화면에는 아무것도 그리지 않는다.
 *
 * 홈은 탭이 바뀌거나 다른 화면이 덮여도 살아 있어서, 쪽수를 고치거나 책을 바꾸거나 마당에
 * 놓은 것이 저장되면 여기로 온다. 저장이 남은 동안에는 기다린다 — 되돌아갈 수도 있는 마당을
 * 찍지 않는다. 같은 마당은 네이티브가 다시 찍지 않는다(`modules/garden-view/ios/HomeWidgetModule.swift`).
 */
export function HomeWidget() {
  const { status, reader } = useSession();
  const { garden: on, isWaiting, error } = useGarden();
  const { data: books } = useGetReadingBooks();
  const { data: week, isPending: isWeekPending } = useGetReadingWeek();
  const { data: garden, isLoading } = useGetGarden({ enabled: on });

  /** 다 받기 전에는 적지 않는다 — 있던 마당과 웃는 얼굴이 사라졌다 돌아온다 */
  const isReady =
    status === 'in' &&
    books &&
    !isWaiting &&
    !(error && !on) &&
    !isWeekPending &&
    !isLoading;
  if (!isReady || !reader) return null;
  /** 옛 서버는 마지막으로 읽은 날을 주지 않는다. 이번 주의 기록에서 오늘을 찾는다 */
  const readToday = week?.bars.find((day) => day.today && day.read)?.day;
  return (
    <Keep
      reader={reader.id}
      book={books[0]?.book}
      page={books[0]?.progress.currentPage ?? 0}
      readOn={readToday ?? garden?.lastReadOn ?? null}
      on={on}
      garden={on ? garden : undefined}
    />
  );
}

function Keep({
  reader,
  book,
  page,
  readOn,
  on,
  garden,
}: {
  reader: string;
  book: Book | undefined;
  page: number;
  readOn: string | null;
  /** 서버가 마당을 켰는지 */
  on: boolean;
  garden: Garden | undefined;
}) {
  const saving = useIsMutating({ mutationKey: SAVING }) > 0;
  /** 표지를 찍은 책의 모습 */
  const [shot, setShot] = useState<string>();
  const look = book ? lookOf(book) : undefined;

  const state =
    saving || look !== (book ? shot : undefined)
      ? undefined
      : JSON.stringify({
          reader,
          readOn,
          garden: on,
          book: book
            ? {
                id: book.id,
                title: book.title,
                author: book.author,
                page,
                look,
              }
            : null,
          ...(garden && {
            size: garden.size,
            pieces: [
              { id: SHELF_ID, kind: SHELF_ID, ...spotOf(garden.shelf) },
              ...garden.items.map((item) => ({
                id: item.id,
                kind: item.kind,
                ...spotOf(item),
              })),
            ],
          }),
        });

  useEffect(() => {
    if (state) void saveHomeWidget(JSON.parse(state));
  }, [state]);

  return book && look !== shot ? (
    <CoverStamp key={look} book={book} onDone={() => setShot(look)} />
  ) : null;
}

/** 화면 밖에 표지를 세워 찍는다. 제목을 숨길 때 쓸, 글자 없는 그림 표지도 함께 찍는다. */
function CoverStamp({ book, onDone }: { book: Book; onDone: () => void }) {
  const cover = useRef<CoverHandle>(null);
  const art = useRef<CoverHandle>(null);
  const [failed, setFailed] = useState(false);
  const real = book.cover && !failed ? book.cover : undefined;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (real && !ready) return;
    /** 그림이 자리에 앉은 다음에 찍는다 */
    const timer = setTimeout(async () => {
      const look = lookOf(book);
      await Promise.all([
        cover.current?.shoot('cover', look),
        art.current?.shoot('art', look),
      ]).catch(() => undefined);
      onDone();
    }, 120);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 한 책에 한 번만 찍는다
  }, [real, ready]);

  const painted = {
    title: book.title,
    author: book.author,
    art: book.coverArt,
    ...SIZE,
  };
  return (
    <View
      style={styles.outside}
      pointerEvents="none"
      accessibilityElementsHidden
    >
      <Cover ref={cover} style={SIZE} collapsable={false}>
        {real ? (
          <Image
            source={{ uri: real }}
            style={SIZE}
            contentFit="cover"
            onLoad={() => setReady(true)}
            onError={() => setFailed(true)}
          />
        ) : (
          <PaintedCover {...painted} />
        )}
      </Cover>
      <Cover ref={art} style={SIZE} collapsable={false}>
        <PaintedCover {...painted} untitled />
      </Cover>
    </View>
  );
}

const lookOf = (book: Book) =>
  [
    book.id,
    book.cover ?? '',
    book.coverArt ?? '',
    book.title,
    book.author,
  ].join('\n');

const spotOf = ({ x, z, turn }: { x: number; z: number; turn: number }) => ({
  x,
  z,
  turn,
});

const styles = StyleSheet.create({
  outside: { position: 'absolute', left: -1000, top: 0 },
});
