import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useFillReadingDays } from '@/entities/reading/api/reading.api';
import { color, type } from '@/shared/config';
import { alertFailure } from '@/shared/lib/alert-failure';
import { dateOfDay, dayKey, daysAgo } from '@/shared/lib/date';
import {
  onFillPrompt,
  passFillDays,
  readFillPrompt,
  type FillPrompt,
} from '@/shared/lib/fill-prompt';
import { useSubmitLock } from '@/shared/lib/use-submit-lock';
import { ActionButton, AppText, Tap, showToast } from '@/shared/ui';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const COUNTS = [
  '',
  '하루를',
  '이틀을',
  '사흘을',
  '나흘을',
  '닷새를',
  '엿새를',
  '이레를',
];

/**
 * 읽은 날이 더 있어요? — 앱을 열지 않고 읽은 날을 나중에 채운다.
 *
 * 하루에 한 번만 묻고, 한 번 답한 날은 다시 묻지 않는다. 고르지 않고 남긴 날도 답한 것이다 —
 * 같은 날을 날마다 되물으면 안 읽었다는 말을 자꾸 시키는 셈이다. 쪽수는 묻지 않는다.
 */
export function FillDays({
  days,
  since,
}: {
  /** 기록이 없는 지난 날들('YYYY-MM-DD') */
  days: string[];
  /** 첫 책을 등록한 날. 그 전은 묻지 않는다. */
  since?: string;
}) {
  const [prompt, setPrompt] = useState<FillPrompt>();
  const [picked, setPicked] = useState<string[]>([]);
  const fill = useFillReadingDays();
  const lock = useSubmitLock();

  useEffect(() => {
    let on = true;
    void readFillPrompt().then((found) => {
      /** 읽는 사이에 바뀐 것이 먼저 왔으면 그것이 새것이다 */
      if (on) setPrompt((now) => now ?? found);
    });
    const stop = onFillPrompt(setPrompt);
    return () => {
      on = false;
      stop();
    };
  }, []);

  if (!prompt || !since || prompt.answeredOn === dayKey()) return null;
  const open = days.filter(
    (day) => day >= since && !prompt.passed.includes(day),
  );
  if (!open.length) return null;
  const chosen = picked.filter((day) => open.includes(day));

  const answer = async () => {
    await passFillDays(open, dayKey());
    setPicked([]);
  };

  const save = async () => {
    if (!chosen.length || !lock.take()) return;
    try {
      await fill.mutateAsync(chosen);
      await answer();
      showToast(`${COUNTS[chosen.length]} 읽은 날로 남겼어요`);
    } catch (error) {
      alertFailure('채우지 못했어요', error);
    } finally {
      lock.release();
    }
  };

  return (
    <View style={styles.card}>
      <AppText accessibilityRole="header" style={styles.title}>
        읽은 날이 더 있어요?
      </AppText>
      <View style={styles.days}>
        {open.map((day) => {
          const on = chosen.includes(day);
          return (
            <Tap
              key={day}
              style={[styles.day, on ? styles.dayOn : null]}
              disabled={fill.isPending}
              onPress={() =>
                setPicked(
                  on
                    ? chosen.filter((other) => other !== day)
                    : [...chosen, day],
                )
              }
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: fill.isPending }}
            >
              <AppText style={[styles.dayLabel, on ? styles.dayLabelOn : null]}>
                {labelOf(day)}
              </AppText>
            </Tap>
          );
        })}
      </View>
      <View style={styles.actions}>
        <ActionButton
          label="넘기기"
          variant="subtle"
          disabled={fill.isPending}
          onPress={() => void answer()}
          style={styles.action}
        />
        <Tap
          style={[
            styles.fill,
            styles.action,
            !chosen.length || fill.isPending ? styles.off : null,
          ]}
          disabled={!chosen.length || fill.isPending}
          onPress={() => void save()}
          accessibilityRole="button"
          accessibilityState={{
            disabled: !chosen.length || fill.isPending,
            busy: fill.isPending,
          }}
        >
          <AppText style={styles.fillLabel}>채우기</AppText>
        </Tap>
      </View>
    </View>
  );
}

function labelOf(day: string): string {
  const date = dateOfDay(day);
  const ago = daysAgo(date);
  if (ago === 1) return '어제';
  const weekday = `${WEEKDAYS[date.getDay()]}요일`;
  /** 이레 전은 오늘과 요일이 같다 */
  return ago >= 7 ? `지난 ${weekday}` : weekday;
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: 18,
    backgroundColor: color.surface.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.border.subtle,
  },
  title: { ...type.body1, fontWeight: '700', color: color.text.primary },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  day: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: color.fill.default,
  },
  dayOn: {
    backgroundColor: color.primaryTint,
    borderColor: color.primaryLine,
  },
  dayLabel: { ...type.label1, fontWeight: '600', color: color.text.body },
  dayLabelOn: { color: color.primary },
  actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  action: { flex: 1 },
  /** 맨 위의 채운 버튼과 겨루지 않게 옅은 강조색으로 둔다 */
  fill: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: color.primaryTint,
  },
  off: { opacity: 0.42 },
  fillLabel: { fontSize: 15, fontWeight: '600', color: color.primary },
});
