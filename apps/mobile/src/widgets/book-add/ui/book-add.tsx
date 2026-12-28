import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { draftBook } from '@/entities/book/lib/spine';
import { BookCover } from '@/entities/book/ui/book-cover';
import { GENRES, type Genre } from '@/entities/book/model/types';
import { cardSurface, color, ledge, type } from '@/shared/config';
import { AppText, Tap } from '@/shared/ui';

export type BookDraft = {
  title: string;
  author: string;
  pages: string;
  currentPage: string;
  /** 검색에서 골랐을 때만 있다. 손으로 입력하는 화면에서는 고칠 자리가 없다. */
  cover?: string;
  /** 이미 들인 책이면 서버가 골라 둔 그림이 있다 */
  coverArt?: number;
  /** 검색은 장르를 주지 않으니 여기서 고른다. */
  genre?: Genre;
};

/**
 * 책을 손으로 들인다. 검색에서 골랐으면 값이 이미 채워져 있고, 검색에 없던
 * 책이면 여기서부터 적는다 — 어느 쪽이든 등록이 막히지 않는다. 제목·지은이·
 * 전체 쪽수가 있어야 시작할 수 있고, 지금 몇 쪽인지는 나중에 채워도 된다.
 *
 * 표지는 없어도 된다. 검색에서 온 표지가 없으면 제목과 지은이로 정한 그림 표지가
 * 그 자리를 대신하고, 앞으로 담을 문장 카드들이 같은 그림으로 출처를 말한다.
 *
 * 전체 쪽수는 없어도 되는 값이 아니다 — 문장을 담을 쪽이 그 책 안에 있는지,
 * 진도가 몇 퍼센트인지가 전부 이 값에 기대고 있다. 검색 결과에 쪽수가 없으면
 * 빈 채로 넘어오므로 여기서 채워야 한다.
 *
 * 장르도 없어도 되는 값이 아니다 — '장르별로 얼마나 읽었는지' 그래프가 이
 * 값에 기댄다. 카카오·Open Library는 장르를 안 주니 비어 오고, 여기서 고른다.
 */
export function BookAdd({
  draft,
  onChange,
  tooFar,
  isNew = true,
}: {
  draft: BookDraft;
  onChange: (next: BookDraft) => void;
  /**
   * 처음 담는 책인지. 제목부터 적으니 자판을 바로 띄우고, 그림은 담을 때 서버가 고르므로
   * 표지에는 제목만 적는다. 고칠 땐 무엇을 고칠지 몰라 자판을 띄우지 않는다.
   */
  isNew?: boolean;
  /** '지금 몇 쪽'이 전체 쪽수를 넘었다 — 등록 버튼이 흐려진 이유를 여기서 말한다 */
  tooFar?: boolean;
}) {
  /** 번호 없는 책은 제목이 그림을 정한다. 적는 동안 글자마다 그림이 바뀌지 않게 멈춘 뒤에 바꾼다 */
  const [named, setNamed] = useState({
    title: draft.title,
    author: draft.author,
  });
  useEffect(() => {
    const timer = setTimeout(
      () => setNamed({ title: draft.title, author: draft.author }),
      600,
    );
    return () => clearTimeout(timer);
  }, [draft.title, draft.author]);
  const preview = {
    ...draftBook(
      isNew ? draft.title : named.title,
      isNew ? draft.author : named.author,
      Number(draft.pages) || undefined,
    ),
    cover: draft.cover,
    coverArt: draft.coverArt,
  };
  const set = (key: keyof BookDraft) => (value: string) =>
    onChange({ ...draft, [key]: value });

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <BookCover
          book={preview}
          width={96}
          height={140}
          radius={8}
          blank={isNew}
        />

        <View style={styles.fields}>
          <Field
            label="제목"
            value={draft.title}
            onChangeText={set('title')}
            autoFocus={isNew}
          />
          <Field
            label="지은이"
            value={draft.author}
            onChangeText={set('author')}
          />
        </View>
      </View>

      <View style={styles.pages}>
        <Field
          label="전체 쪽수"
          value={draft.pages}
          onChangeText={set('pages')}
          keyboard
        />
        <Field
          label="지금 몇 쪽"
          value={draft.currentPage}
          onChangeText={set('currentPage')}
          keyboard
        />
      </View>
      {tooFar ? (
        <AppText style={styles.warn}>이 책은 {draft.pages}쪽까지예요.</AppText>
      ) : null}

      <View style={styles.genreBlock}>
        <AppText style={styles.label}>장르</AppText>
        <View style={styles.genreRow}>
          {GENRES.map((genre) => {
            const on = genre === draft.genre;
            return (
              <Tap
                key={genre}
                style={[styles.genreChip, on ? styles.genreChipOn : null]}
                onPress={() => onChange({ ...draft, genre })}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <AppText
                  style={[styles.genreLabel, on ? styles.genreLabelOn : null]}
                >
                  {genre}
                </AppText>
              </Tap>
            );
          })}
        </View>
      </View>
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  keyboard,
  autoFocus,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboard?: boolean;
  autoFocus?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <AppText style={styles.label}>{label}</AppText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        autoFocus={autoFocus}
        keyboardType={keyboard ? 'number-pad' : 'default'}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={label}
        style={[styles.input, focused && styles.inputOn]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 22 },
  row: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  fields: { flex: 1, gap: 12, minWidth: 0 },
  pages: { flexDirection: 'row', gap: 12 },

  field: { flex: 1, gap: 7 },
  label: { ...type.label2, color: color.text.secondary, marginLeft: 4 },

  warn: { ...type.caption1, color: color.status.cautionary, marginTop: -12 },

  genreBlock: { gap: 10 },
  genreRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 10,
    rowGap: 13,
  },
  genreChip: {
    ...cardSurface,
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
    ...ledge(color.surface.edge, 3),
  },
  genreChipOn: {
    backgroundColor: color.primary,
    borderColor: color.primary,
    ...ledge(color.primaryStrong, 3),
  },
  genreLabel: { ...type.label1, fontWeight: '600', color: color.text.body },
  genreLabelOn: { color: color.text.onInk },
  /**
   * 줄 높이는 주지 않는다: iOS의 한 줄 입력칸은 `lineHeight`를 받으면 글자를 아래로
   * 처지게 그린다(`SearchField`와 같은 이유). 높이는 위아래 여백으로 잡는다.
   */
  input: {
    fontSize: type.body2.fontSize,
    fontWeight: type.body2.fontWeight,
    letterSpacing: type.body2.letterSpacing,
    color: color.text.primary,
    minHeight: 50,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: color.surface.edge,
    backgroundColor: color.surface.card,
  },
  inputOn: { borderColor: color.primary },
});
