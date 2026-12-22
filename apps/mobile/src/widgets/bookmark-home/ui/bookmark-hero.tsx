import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import type { Book } from '@/entities/book/model/types';
import type { JustSaved } from '@/entities/reading/model/just-saved';
import { color, shadow, type } from '@/shared/config';
import { useSettledWindow } from '@/shared/lib/use-settled-window';
import { AppText, CameraIcon, Icon, Quote, Tap } from '@/shared/ui';
import { BookmarkStage } from './bookmark-stage';

/** 글자를 이만큼 키우면 버튼이 한 줄에 서지 못한다 */
const STACK = 1.3;
/** 글자를 이만큼 키우면 문장을 빼고 그림을 줄인다 — 버튼이 너무 멀어진다 */
const COMPACT = 1.6;

const HANGUL = /[가-힣]/;

/**
 * 홈 맨 위 — 읽던 책을 덮은 자리.
 *
 * 국내 책은 제목도 문장도 앱 서체다. 세리프는 책에서 온 영어에만 쓴다(`Quote`). 국내 책의
 * 문장은 큰따옴표가 앱의 말과 가른다.
 */
export function BookmarkHero({
  book,
  page,
  opened,
  readToday,
  resting,
  saved,
  play,
  sentence,
  onPressBook,
  onPressSentence,
  onRecord,
  onCapture,
  onAsk,
}: {
  book: Book;
  page: number;
  /** 이번에 읽기 시작한 뒤로 편 적이 있는지 */
  opened: boolean;
  /** 이 책을 오늘 읽었다고 남겼는지 */
  readToday: boolean;
  /** 사흘 넘게 기록이 없는지 */
  resting: boolean;
  /** 이 책에 방금 남긴 기록 */
  saved?: JustSaved;
  /** 홈이 앞에 섰는지 — 그때 책갈피가 움직인다 */
  play: boolean;
  sentence?: string;
  onPressBook: () => void;
  onPressSentence: () => void;
  onRecord: () => void;
  onCapture: () => void;
  onAsk: () => void;
}) {
  const { fontScale, width } = useSettledWindow();
  const narrow = width < 350;
  /** 확대한 SE(320)는 기본 글자에서 한 줄이 꼭 맞는다 — 조금만 키워도 쌓는다 */
  const stacked = fontScale >= STACK || (narrow && fontScale > 1);
  const compact = fontScale >= COMPACT;
  const done = readToday || Boolean(saved);

  const { where, sub } = say({ book, page, opened, readToday, saved });

  /**
   * 홈은 저장했다고 알림을 띄우지 않고 책갈피로 보인다. 화면을 못 보는 독자에게는 같은 말을
   * 읽어 준다 — 돌아온 화면을 읽는 소리에 끊기지 않게 그 뒤에 잇는다.
   */
  const news = saved && play ? [where, sub].filter(Boolean).join(', ') : '';
  useEffect(() => {
    if (!news) return;
    AccessibilityInfo.announceForAccessibilityWithOptions(news, {
      queue: true,
    });
  }, [news]);

  /** 이미 한 일을 계속 권하지 않는다 — 오늘 기록했으면 찍어서 묻기가 앞에 선다 */
  const tone = (primary: boolean) => ({
    box: primary ? styles.filled : styles.tint,
    ink: primary ? color.text.onInk : color.primary,
  });
  const record = tone(!done);
  const capture = tone(done);

  return (
    <View>
      <Tap
        onPress={onPressBook}
        accessibilityRole="button"
        accessibilityLabel={`${book.pinned ? '홈에 고정한 책, ' : ''}${book.title}, ${book.author}`}
      >
        {HANGUL.test(book.title) ? (
          <AppText lineBreakStrategyIOS="hangul-word" style={styles.title}>
            {book.title}
          </AppText>
        ) : (
          <Quote style={styles.title}>{book.title}</Quote>
        )}
        <AppText style={styles.author}>{book.author}</AppText>
        <View style={styles.stage}>
          <BookmarkStage
            book={book}
            page={page}
            from={saved?.from}
            play={play}
            mark={
              saved?.rested ? 'reunion' : resting ? 'no-history' : 'reading'
            }
            scale={compact ? 0.8 : 1}
            narrow={narrow}
          />
        </View>
      </Tap>

      <View accessible style={styles.status}>
        <AppText lineBreakStrategyIOS="hangul-word" style={styles.where}>
          {where}
        </AppText>
        {sub ? <AppText style={styles.sub}>{sub}</AppText> : null}
      </View>

      {sentence && !compact ? (
        <Tap
          style={styles.sentence}
          onPress={onPressSentence}
          accessibilityRole="button"
          accessibilityLabel={`이 책에서 담은 문장, ${sentence}`}
        >
          {HANGUL.test(sentence) ? (
            <AppText
              numberOfLines={stacked ? 2 : 3}
              lineBreakStrategyIOS="hangul-word"
              style={styles.korean}
            >
              {`“${sentence}”`}
            </AppText>
          ) : (
            <Quote numberOfLines={stacked ? 2 : 3} style={styles.english}>
              {sentence}
            </Quote>
          )}
        </Tap>
      ) : null}

      <View
        /** 쌓았다가 풀면 버튼 폭이 처음으로 돌아오지 않아 새로 그린다 */
        key={stacked ? 'stacked' : 'row'}
        style={[styles.actions, stacked ? styles.actionsStacked : null]}
      >
        <Tap
          style={[styles.button, stacked ? null : styles.share, record.box]}
          onPress={onRecord}
          accessibilityRole="button"
        >
          <AppText style={[styles.label, { color: record.ink }]}>
            읽은 데까지 적기
          </AppText>
        </Tap>
        <View style={[styles.ask, stacked ? null : styles.askInline]}>
          <Tap
            style={[styles.button, styles.share, capture.box]}
            onPress={onCapture}
            accessibilityRole="button"
            accessibilityLabel="찍어서 묻기"
          >
            <CameraIcon size={17} color={capture.ink} />
            <AppText style={[styles.label, { color: capture.ink }]}>
              찍어서 묻기
            </AppText>
          </Tap>
          <Tap
            style={[styles.button, styles.write, styles.tint]}
            onPress={onAsk}
            accessibilityRole="button"
            accessibilityLabel="문장 적어서 묻기"
          >
            <Icon name="write" size={17} color={color.primary} />
          </Tap>
        </View>
      </View>
    </View>
  );
}

/** 덮은 자리를 말한다. 며칠 쉬었는지, 얼마나 남았는지는 말하지 않는다. */
function say({
  book,
  page,
  opened,
  readToday,
  saved,
}: {
  book: Book;
  page: number;
  opened: boolean;
  readToday: boolean;
  saved?: JustSaved;
}): { where: string; sub?: string } {
  const place =
    page > 0
      ? `${page}쪽에 꽂아 뒀어요`
      : opened
        ? '읽던 자리에 꽂아 뒀어요'
        : '첫 쪽에 꽂아 뒀어요';
  const share = !book.pages
    ? undefined
    : page > 0
      ? `전체 ${book.pages}쪽의 ${Math.min(100, Math.round((page / book.pages) * 100))}%`
      : `전체 ${book.pages}쪽`;

  if (saved?.rested) return { where: '다시 만나서 반가워요', sub: place };
  if (saved) {
    const more = saved.to - saved.from;
    return { where: place, sub: more > 0 ? `${more}쪽 더 읽었어요` : share };
  }
  if (readToday) {
    return {
      where: page > 0 ? `오늘은 ${page}쪽까지 읽었어요` : '오늘 읽었어요',
      sub: share,
    };
  }
  return { where: place, sub: share };
}

const styles = StyleSheet.create({
  title: {
    fontSize: 24,
    lineHeight: 31,
    fontWeight: '600',
    color: color.text.primary,
    letterSpacing: -0.3,
  },
  author: { ...type.label2, marginTop: 4, color: color.text.secondary },
  stage: { marginTop: 16 },

  status: { marginTop: 14, gap: 2 },
  where: { ...type.heading2, fontWeight: '700', color: color.text.primary },
  sub: { ...type.label2, color: color.text.meta },

  sentence: { marginTop: 10 },
  english: { fontSize: 16, lineHeight: 25, color: color.text.primary },
  /** 앱의 말보다 가늘게 — 굵기와 따옴표가 책에서 온 문장이라고 말한다 */
  korean: { fontSize: 16, lineHeight: 26, color: color.text.body },

  actions: { flexDirection: 'row', gap: 8, marginTop: 16 },
  actionsStacked: { flexDirection: 'column' },
  ask: { flexDirection: 'row', gap: 8 },
  /** 두 이름 버튼의 폭이 같아지도록, 뒤 묶음에 적기 버튼(48+8)만큼을 더 준다 */
  askInline: { flex: 1, flexBasis: 56 },
  share: { flex: 1, flexBasis: 0 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 48,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 14,
  },
  write: { width: 48, paddingHorizontal: 0 },
  filled: { backgroundColor: color.primary, ...shadow.primary },
  tint: { backgroundColor: color.primaryTint },
  label: { ...type.label1, fontWeight: '700', letterSpacing: 0 },
});
