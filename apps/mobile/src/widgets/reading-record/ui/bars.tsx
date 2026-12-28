import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { ReadingRecord } from '@/entities/reading/model/types';
import { color, type } from '@/shared/config';
import { dayLabel, weekdayOf } from '@/shared/lib/date';
import { AppText, Icon, Tap } from '@/shared/ui';

/** 가장 긴 막대. 큰 화면에서 아래가 비지 않게 화면 높이를 따른다. */
const useTrack = () => {
  const { height } = useWindowDimensions();
  return Math.round(Math.min(240, Math.max(140, height * 0.26)));
};
/** 큰 글자에서도 이름표가 제 칸을 넘지 않게 */
const MAX_SCALE = 1.25;

function Bar({
  ratio,
  track,
  width,
  picked,
}: {
  /** 이 기간에 가장 많이 읽은 것에 견준 양 */
  ratio: number;
  track: number;
  width: number;
  picked?: boolean;
}) {
  return (
    <View
      style={{
        width,
        /** 쪽수 없이 읽은 날도 낮은 막대로 선다 */
        height: Math.max(width, ratio * track),
        borderRadius: width / 2,
        backgroundColor: color.read.fill,
        boxShadow: `inset 0px -3px 0px ${color.read.edge}${
          picked ? ', 0px 0px 0px 3px #C9E0B4' : ''
        }`,
      }}
    />
  );
}

const amount = (record: ReadingRecord) =>
  record.pages ? `${record.pages.toLocaleString()}쪽` : '읽은 날';

type DayBarsProps = {
  days: string[];
  records: ReadonlyMap<string, ReadingRecord>;
  today: string;
  picked?: string;
  onPick: (day: string) => void;
};

const mostOf = (pages: number[]) => Math.max(1, ...pages);

/** 이레. 비어 있고 채울 수 있는 날에는 '+'가 선다. */
export function WeekBars({
  days,
  records,
  fillable,
  today,
  picked,
  onPick,
}: DayBarsProps & { fillable: ReadonlySet<string> }) {
  const track = useTrack();
  const most = mostOf(days.map((day) => records.get(day)?.pages ?? 0));
  return (
    <View style={[styles.row, { height: track + 32 }]}>
      {days.map((day) => {
        const record = records.get(day);
        const open = !record && fillable.has(day);
        const label = day === today ? '오늘' : weekdayOf(day);
        return (
          <Tap
            key={day}
            style={styles.column}
            onPress={record || open ? () => onPick(day) : undefined}
            accessible
            accessibilityRole={record || open ? 'button' : 'text'}
            accessibilityState={{ selected: day === picked }}
            accessibilityLabel={`${day === today ? '오늘, ' : ''}${dayLabel(day)}, ${
              record ? amount(record) : '기록 없음'
            }`}
            accessibilityHint={open ? '읽은 날로 남기기' : undefined}
          >
            {record ? (
              <Bar
                ratio={record.pages / most}
                track={track}
                width={18}
                picked={day === picked}
              />
            ) : open ? (
              <View style={[styles.plus, day === picked && styles.plusOn]}>
                <Icon name="plus" size={18} color={color.primaryText} />
              </View>
            ) : (
              <View style={styles.none} />
            )}
            <AppText
              maxFontSizeMultiplier={MAX_SCALE}
              style={[styles.label, day === today && styles.now]}
            >
              {label}
            </AppText>
          </Tap>
        );
      })}
    </View>
  );
}

/** 한 달. 막대가 가늘어 빈 날을 눌러도 가까운 읽은 날을 고른다. */
export function MonthBars({
  days,
  records,
  today,
  picked,
  onPick,
}: DayBarsProps) {
  const track = useTrack();
  const most = mostOf(days.map((day) => records.get(day)?.pages ?? 0));
  const nearest = (index: number) =>
    [0, -1, 1, -2, 2]
      .map((by) => days[index + by])
      .find((day) => day && records.has(day));
  return (
    <View>
      <View style={[styles.row, { height: track + 6 }]}>
        {days.map((day, i) => {
          const record = records.get(day);
          const target = nearest(i);
          return (
            <Tap
              key={day}
              style={styles.column}
              onPress={target ? () => onPick(target) : undefined}
              accessible={Boolean(record)}
              accessibilityRole="button"
              accessibilityState={{ selected: day === picked }}
              accessibilityLabel={
                record ? `${dayLabel(day)}, ${amount(record)}` : undefined
              }
            >
              {record ? (
                <Bar
                  ratio={record.pages / most}
                  track={track}
                  width={7}
                  picked={day === picked}
                />
              ) : day <= today ? (
                <View style={[styles.none, styles.thin]} />
              ) : null}
            </Tap>
          );
        })}
      </View>
      <View style={styles.ticks} accessibilityElementsHidden>
        {days.map((day, i) => (
          <View key={day} style={styles.tick}>
            {i % 7 === 0 ? (
              <AppText
                maxFontSizeMultiplier={MAX_SCALE}
                numberOfLines={1}
                style={[styles.label, styles.wide]}
              >
                {i + 1}
              </AppText>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

/** 한 해. 달을 누르면 그 달로 간다. */
export function YearBars({
  year,
  records,
  today,
  onOpen,
}: {
  year: number;
  records: ReadonlyMap<string, ReadingRecord>;
  today: string;
  onOpen: (month: number) => void;
}) {
  const track = useTrack();
  const months = Array.from({ length: 12 }, () => ({ days: 0, pages: 0 }));
  for (const { day, pages } of records.values()) {
    const month = months[Number(day.slice(5, 7)) - 1];
    month.days += 1;
    month.pages += pages;
  }
  const most = mostOf(months.map((month) => month.pages));
  return (
    <View style={[styles.row, { height: track + 32 }]}>
      {months.map(({ days, pages }, i) => {
        const now = today.startsWith(
          `${year}-${String(i + 1).padStart(2, '0')}`,
        );
        return (
          <Tap
            key={i}
            style={styles.column}
            onPress={days ? () => onOpen(i + 1) : undefined}
            accessible={Boolean(days)}
            accessibilityRole="button"
            accessibilityLabel={`${i + 1}월, ${days}일${pages ? `, ${pages.toLocaleString()}쪽` : ''}`}
            accessibilityHint="이 달 보기"
          >
            {days ? (
              <Bar ratio={pages / most} track={track} width={14} />
            ) : null}
            <AppText
              maxFontSizeMultiplier={1}
              numberOfLines={1}
              style={[styles.label, styles.small, now && styles.now]}
            >
              {i + 1}월
            </AppText>
          </Tap>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  column: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  none: {
    width: 14,
    height: 4,
    borderRadius: 2,
    backgroundColor: color.read.none,
  },
  thin: { width: 6 },
  plus: {
    width: 38,
    height: 38,
    borderRadius: 13,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: color.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusOn: { backgroundColor: color.primaryTint, borderStyle: 'solid' },
  label: {
    ...type.caption1,
    marginTop: 9,
    fontWeight: '600',
    color: color.text.meta,
  },
  now: { color: color.read.text, fontWeight: '700' },
  small: { fontSize: 11 },
  ticks: { flexDirection: 'row' },
  tick: { flex: 1, alignItems: 'center' },
  /** 두 자리 날짜가 제 칸보다 넓다 */
  wide: { width: 26, marginTop: 6, textAlign: 'center' },
});
