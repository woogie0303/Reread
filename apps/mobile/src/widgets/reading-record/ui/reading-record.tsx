import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';

import { useGetBooks } from '@/entities/book/api/book.api';
import {
  useGetReadingRange,
  useGetReadingWeek,
  useGetReadingYears,
} from '@/entities/reading/api/reading.api';
import { color, gutter, type } from '@/shared/config';
import { useGarden } from '@/shared/features/features';
import { useToday } from '@/shared/lib/use-today';
import {
  AppText,
  Icon,
  LoadFailed,
  SectionSwitch,
  Tap,
  type SectionOption,
} from '@/shared/ui';
import { finishedOn, yearsAfter } from '@/widgets/garden/lib/days';
import {
  boundsOf,
  canStep,
  countLabel,
  daysOf,
  periodAt,
  step,
  titleOf,
  yearsOf,
  type Period,
  type View as PeriodView,
} from '../lib/period';
import { MonthBars, WeekBars, YearBars } from './bars';
import { DayStrip } from './day-strip';
import { GardenPlate, RecordGarden } from './record-garden';

const VIEWS: SectionOption<PeriodView>[] = [
  { value: 'week', title: '주' },
  { value: 'month', title: '월' },
  { value: 'year', title: '년' },
];

/** 넓은 화면에서도 물건이 뭉개지지 않는 폭 */
const MAX_YARD = 400;

/**
 * 읽은 날을 주·월·년으로 본다 — 위는 읽은 날마다 하나씩 생긴 마당, 아래는 읽은 쪽수.
 * 달성률, 지난달과의 비교, 연속 일수는 쓰지 않는다. 서버가 마당을 껐으면 그림만 빠진다.
 */
export function ReadingRecordView({
  children,
  onRetry,
}: {
  /** 기간과 상관없는 아래쪽. 기록을 못 불러오면 함께 숨는다 — 실패를 두 번 말하지 않는다 */
  children?: React.ReactNode;
  /** 다시 시도할 때 아래쪽도 함께 부른다 */
  onRetry?: () => void;
}) {
  const today = useToday();
  const window = useWindowDimensions();
  const { garden } = useGarden();
  const [picked, setPicked] = useState<string>();
  /** 넘겨 본 기간. 비어 있으면 오늘이 든 기간이라 날이 바뀌면 함께 바뀐다. */
  const [view, setView] = useState<PeriodView>('week');
  const [moved, setMoved] = useState<Period>();
  const period = useMemo(
    () => moved ?? periodAt(view, today),
    [moved, view, today],
  );
  const go = (next: Period | PeriodView) => {
    setPicked(undefined);
    if (typeof next === 'string') {
      setView(next);
      setMoved(undefined);
    } else {
      setView(next.view);
      setMoved(next);
    }
  };

  const range = useGetReadingRange();
  const week = useGetReadingWeek();
  const books = useGetBooks();
  const years = useMemo(() => yearsOf(period), [period]);
  const { days: loaded, error, refetch } = useGetReadingYears(years);

  const [from, to] = boundsOf(period);
  const records = useMemo(
    () =>
      new Map(
        loaded
          ?.filter((one) => one.day >= from && one.day <= to)
          .map((one) => [one.day, one]),
      ),
    [loaded, from, to],
  );
  const read = useMemo(() => [...records.keys()], [records]);
  const last = years[years.length - 1];
  const more = useMemo(
    () => yearsAfter(books.data ?? [], `${last}-12-31`),
    [books.data, last],
  );
  const { days: later } = useGetReadingYears(more);
  const finished = useMemo(
    () =>
      finishedOn(
        [...(loaded ?? []), ...(later ?? [])].map((one) => one.day),
        books.data ?? [],
        `${later ? last + more.length : last}-12-31`,
      ),
    [loaded, later, more, books.data, last],
  );
  const houses = useMemo(() => new Set(finished.keys()), [finished]);
  const days = useMemo(
    () => (period.view === 'year' ? [] : daysOf(period)),
    [period],
  );
  /** 오늘은 서버의 '채울 수 있는 날'에 들지 않는다 */
  const fillable = useMemo(
    () => new Set([...(week.data?.fillable ?? []), today]),
    [week.data, today],
  );

  const first = range.data?.first;
  /** 언제부터인지 못 받았으면 막지 않는다 — 까닭 없이 눌리지 않는 화살표가 더 나쁘다 */
  const canPrev = first
    ? canStep(period, -1, today, first)
    : range.failureCount > 0;
  const canNext = canStep(period, 1, today, first);
  const back = () => {
    if (range.isError) void range.refetch();
    go(step(period, -1));
  };
  const label = countLabel(period, read.length, today);

  const plate = window.width - gutter * 2;
  const yard = Math.min(plate - 16, MAX_YARD);
  const bars = { days, records, today, picked, onPick: setPicked };
  const chosen =
    picked && (records.has(picked) || fillable.has(picked))
      ? picked
      : undefined;

  return (
    <View style={styles.wrap}>
      <SectionSwitch options={VIEWS} value={period.view} onChange={go} />

      <View style={styles.head}>
        <View style={styles.titles}>
          <AppText maxFontSizeMultiplier={1.5} style={styles.title}>
            {titleOf(period, today)}
          </AppText>
          <AppText
            maxFontSizeMultiplier={1.8}
            style={read.length ? styles.count : styles.quiet}
          >
            {loaded ? label : ' '}
          </AppText>
        </View>
        <Arrow back on={canPrev} onPress={back} />
        <Arrow on={canNext} onPress={() => go(step(period, 1))} />
      </View>

      {!loaded && error ? (
        <GardenPlate height={yard * 0.86}>
          <LoadFailed
            compact
            error={error}
            onRetry={() => {
              refetch();
              onRetry?.();
            }}
          />
        </GardenPlate>
      ) : garden ? (
        <GardenPlate height={yard * 0.92}>
          {loaded ? (
            <RecordGarden
              days={read}
              houses={houses}
              width={yard}
              label={label}
              picked={picked}
              onPick={period.view === 'year' ? undefined : setPicked}
            />
          ) : (
            <ActivityIndicator color={color.text.assistive} />
          )}
        </GardenPlate>
      ) : null}

      {loaded ? (
        <View style={styles.graph}>
          {period.view === 'week' ? (
            <WeekBars {...bars} fillable={fillable} />
          ) : period.view === 'month' ? (
            <MonthBars {...bars} />
          ) : (
            <YearBars
              year={period.year}
              records={records}
              today={today}
              onOpen={(month) =>
                go({ view: 'month', year: period.year, month })
              }
            />
          )}
          {chosen ? (
            <DayStrip
              key={chosen}
              day={chosen}
              record={records.get(chosen)}
              finished={finished.get(chosen)}
              today={today}
              editable={period.view === 'week'}
            />
          ) : null}
        </View>
      ) : null}

      {!loaded && error ? null : children}
    </View>
  );
}

function Arrow({
  back,
  on,
  onPress,
}: {
  back?: boolean;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <Tap
      style={[styles.arrow, back && styles.back]}
      onPress={onPress}
      disabled={!on}
      accessibilityRole="button"
      accessibilityLabel={back ? '이전' : '다음'}
      accessibilityState={{ disabled: !on }}
    >
      <Icon
        name="chevronRight"
        size={18}
        color={on ? color.text.primary : color.fill.bold}
      />
    </Tap>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  head: { flexDirection: 'row', alignItems: 'center' },
  titles: { flex: 1, gap: 3 },
  title: { ...type.heading2, fontWeight: '700', color: color.text.primary },
  count: { ...type.label1, fontWeight: '600', color: color.read.text },
  quiet: { ...type.label1, color: color.text.meta },
  arrow: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  back: { transform: [{ scaleX: -1 }] },
  graph: { gap: 16, paddingTop: 6, paddingBottom: 14 },
});
