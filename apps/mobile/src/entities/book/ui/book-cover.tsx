import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { color } from '@/shared/config';
import type { Book } from '../model/types';
import { PaintedCover } from './painted-cover';

/**
 * 표지 이미지가 있으면 그것을, 없거나 못 받아오면 그 책만의 그림 표지를 세운다.
 *
 * 한동안은 책 읽는 캐릭터 하나로 통일했다. 조용하긴 했지만 표지 없는 책끼리는 구별되지
 * 않아서, 직접 적은 책이 둘만 되어도 어느 책인지 글을 읽어야 했다. 그 전의 책등
 * 그라디언트는 알록달록하기만 했다 — 지금은 색을 여섯 벌로 묶고 그림으로 구별한다.
 *
 * 이미지를 기다리는 동안에는 그림을 깔지 않는다. 깔아 두면 받아올 때마다 다른 표지가
 * 번쩍였다 사라진다. 끝내 못 받아왔을 때만 그림으로 바꾼다.
 */
export function BookCover({
  book,
  width,
  height,
  radius = 10,
  blank,
  style,
}: {
  book: Book;
  width: number;
  height: number;
  radius?: number;
  /** 아직 담지 않은 책 — 그림은 담을 때 서버가 고르므로 제목만 적힌 표지를 세운다 */
  blank?: boolean;
  style?: ViewStyle;
}) {
  /** 못 받아온 주소 — 책이 바뀌어 주소가 달라지면 다시 받아본다 */
  const [failed, setFailed] = useState<string>();
  const cover = book.cover && book.cover !== failed ? book.cover : undefined;

  return (
    <View
      style={[{ width, height, borderRadius: radius }, styles.cover, style]}
    >
      {cover ? (
        <Image
          source={{ uri: cover }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={200}
          onError={() => setFailed(cover)}
          accessibilityLabel={`${book.title} 표지`}
        />
      ) : (
        <PaintedCover
          title={book.title}
          author={book.author}
          art={book.coverArt}
          blank={blank}
          width={width}
          height={height}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    overflow: 'hidden',
    backgroundColor: color.surface.alt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.border.hairline,
  },
});
