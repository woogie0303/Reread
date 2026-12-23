import { StyleSheet, View } from 'react-native';

import type { ReadingWeek } from '@/entities/reading/model/types';
import { color, type } from '@/shared/config';
import { AppText, Icon, Tap, emphasis } from '@/shared/ui';

/** 막대가 설 수 있는 높이. 이 안에서 비율만큼 차오른다. */
const TRACK = 60;
/** 읽은 날은 쪽수가 없어도 이만큼은 보인다 — 0px이면 기록이 없는 날과 같아진다 */
const MIN_BAR = 6;
/**
 * 막대 굵기. 칸은 이레를 나눠 가지므로 기기마다 40pt 안팎인데, 그 안에서
 * 이만큼을 차지한다 — 얇으면 판만 넓어 보이고, 칸을 꽉 채우면 사이가 막혀
 * 이레라는 리듬이 안 읽힌다.
 */
const BAR = 16;

/**
 * 이번 주 읽기.
 *
 * 한동안 빈 날을 **가득 찬 빈 캡슐**로 그렸는데, 기록이 없는 주에는 커다란
 * 빈 통 일곱 개가 판을 차지해서 차트가 고장난 것처럼 보였다. 지금은 반대다 —
 * 읽은 날만 막대가 서고, 기록이 없는 날은 바닥에 점 하나로 남는다. 아무것도 안
 * 읽은 주는 조용한 밑줄 하나로 보이는 것이 맞다.
 *
 * 오늘 막대에 따로 색을 주지 않는다 — 아직 읽지 않았으면 다른 빈 날과 똑같이
 * 비어 있는 게 맞다. 오늘이라는 사실은 라벨만 말한다.
 *
 * 막대 높이는 **그 주에 가장 많이 읽은 날에 대한 비율**이라 절대량을 말하지
 * 못한다. 그래서 읽은 날 수와 합계 쪽수는 위에 글로 적는다. 연속 일수는 세지 않는다 —
 * 하루 빠졌다고 0으로 돌아가는 숫자는 다시 펴는 일을 어렵게 한다.
 *
 * `onPress`를 주면 판 전체가 눌린다 — 읽기 기록(꾸준함·장르·읽은 날)으로 넘어가는 문이다.
 * 이레는 '요즘 읽고 있나'를, 그 문 너머는 '무엇을 즐겨 읽나'를 말해서 서로
 * 다른 걸 보여준다.
 */
export function ReadingWeekChart({
  week,
  onPress,
}: {
  week: ReadingWeek;
  onPress?: () => void;
}) {
  const read = week.days > 0;

  return (
    <Tap
      style={[styles.panel, styles.alt]}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={onPress ? '읽기 기록 보기' : undefined}
    >
      <View style={styles.head}>
        <AppText style={styles.eyebrow}>이번 주</AppText>
        <View style={styles.headRight}>
          <AppText style={styles.month}>{week.monthLabel}</AppText>
          {onPress ? (
            <Icon name="chevronRight" size={14} color={color.text.assistive} />
          ) : null}
        </View>
      </View>

      {read ? (
        <AppText style={styles.summary}>
          <AppText style={emphasis(color.primary)}>{week.days}일</AppText>
          {week.pages > 0 ? ` 동안 ${week.pages}쪽 읽었어요` : ' 읽었어요'}
        </AppText>
      ) : (
        /* 0을 굵게 적어 봐야 못 읽은 것을 크게 말할 뿐이다 */
        <AppText style={styles.quiet}>이번 주는 아직이에요</AppText>
      )}

      <View
        style={styles.bars}
        accessibilityRole="image"
        accessibilityLabel={
          read
            ? `이번 주 ${week.days}일 읽었어요${week.pages > 0 ? `, ${week.pages}쪽` : ''}`
            : '이번 주에는 아직 읽은 기록이 없어요'
        }
      >
        {week.bars.map((bar, i) => (
          <View key={i} style={styles.column}>
            <View style={styles.track}>
              {bar.read ? (
                <View
                  style={[
                    styles.bar,
                    {
                      height: Math.max(
                        MIN_BAR,
                        Math.min(1, bar.amount) * TRACK,
                      ),
                    },
                  ]}
                />
              ) : (
                <View style={styles.none} />
              )}
            </View>
            <AppText style={[styles.day, bar.today ? styles.dayToday : null]}>
              {bar.label}
            </AppText>
          </View>
        ))}
      </View>
    </Tap>
  );
}

const styles = StyleSheet.create({
  /**
   * 중립 회색판이다. 예전에는 옅은 포인트 색을 깔았는데, 포인트 색이 테라코타가
   * 되자 판 전체가 분홍빛으로 떠서 막대가 묻혔다. 판이 조용해야 막대가 선다.
   */
  panel: { padding: 20, gap: 12, borderRadius: 24 },
  /** AltPanel의 배경·모서리를 그대로 가져온다 — Tap으로 바꾸며 직접 칠한다 */
  alt: { backgroundColor: color.surface.alt },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  eyebrow: { ...type.caption1, color: color.text.meta },
  month: { ...type.caption1, color: color.text.meta },
  summary: { ...type.headline2, fontWeight: '700', color: color.text.primary },
  quiet: { ...type.headline2, fontWeight: '700', color: color.text.secondary },

  bars: { flexDirection: 'row', gap: 8, marginTop: 6 },
  column: { flex: 1, alignItems: 'center', gap: 10 },
  /** 막대는 바닥에서 차오른다 */
  track: { height: TRACK, justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: BAR, borderRadius: BAR / 2, backgroundColor: color.primary },
  /** 기록이 없는 날 — 빈 통이 아니라 바닥의 점 하나 */
  none: {
    width: BAR,
    height: 3,
    borderRadius: 2,
    backgroundColor: color.fill.bold,
  },
  day: { ...type.caption2, color: color.text.meta },
  dayToday: { fontWeight: '700', color: color.primary },
});
