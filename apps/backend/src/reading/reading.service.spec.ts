import { Types } from 'mongoose';
import { addDays, dayIn } from '../common/time-zone';
import { dayOfLog, logDayOf, logWindow } from './reading-log.schema';
import { ReadingService } from './reading.service';

type Row = { _id: string; day: Date; pages: number };

/** 한 책의 읽은 기록만 흉내 내는 가짜 모델 — 덜어낸 결과가 줄마다 어떻게 남는지만 본다 */
function build(rows: Row[]) {
  const state = rows.map((row) => ({ ...row }));
  const logs = {
    find: jest.fn(() => ({
      sort: () => ({
        lean: () =>
          Promise.resolve(
            state
              .filter((row) => row.pages > 0)
              .sort((a, b) => b.day.getTime() - a.day.getTime())
              .map((row) => ({ ...row })),
          ),
      }),
    })),
    deleteOne: jest.fn(({ _id }: { _id: string }) => {
      state.splice(
        state.findIndex((row) => row._id === _id),
        1,
      );
      return Promise.resolve();
    }),
    updateOne: jest.fn(
      (
        filter: { _id?: string },
        update: { $inc: { pages: number } },
        options?: { upsert?: boolean },
      ) => {
        const row = state.find((r) => r._id === filter._id);
        if (row) row.pages += update.$inc.pages;
        else if (options?.upsert)
          state.push({
            _id: 'new',
            day: new Date(),
            pages: update.$inc.pages,
          });
        return Promise.resolve();
      },
    ),
  };
  const days = { updateOne: jest.fn().mockResolvedValue({}) };
  const service = new ReadingService(
    logs as never,
    {} as never,
    {} as never,
    days as never,
  );
  return { service, state, logs, days };
}

const zone = 'Asia/Seoul';
const today = dayIn(new Date(), zone);
const day = (daysAgo: number) => logDayOf(addDays(today, -daysAgo));
const reader = new Types.ObjectId().toString();
const book = new Types.ObjectId().toString();

describe('ReadingService.record', () => {
  it('앞으로 가면 오늘 줄에 더한다', async () => {
    const { service, state } = build([]);
    await service.record(reader, book, 20, zone);
    expect(state.map((r) => r.pages)).toEqual([20]);
  });

  it('쪽수를 잘못 적었다가 줄이면 그만큼 덜어낸다 (67 → 30)', async () => {
    const { service, state } = build([{ _id: 'a', day: day(0), pages: 67 }]);
    await service.record(reader, book, 30 - 67, zone);
    expect(state.map((r) => r.pages)).toEqual([30]);
  });

  it('오늘 기록이 모자라면 가장 최근 전날로 거슬러 덜어낸다', async () => {
    const { service, state } = build([
      { _id: 'old', day: day(2), pages: 40 },
      { _id: 'yesterday', day: day(1), pages: 15 },
      { _id: 'today', day: day(0), pages: 10 },
    ]);
    await service.record(reader, book, -30, zone);
    /** 오늘 10 전부 + 어제 15 전부 + 그제 5 */
    expect(state.map((r) => [r._id, r.pages])).toEqual([['old', 35]]);
  });

  it('기록한 것보다 많이 덜어내도 0에서 멈추고 음수를 만들지 않는다', async () => {
    const { service, state } = build([{ _id: 'a', day: day(0), pages: 10 }]);
    await service.record(reader, book, -50, zone);
    expect(state).toEqual([]);
  });

  it('0이면 아무것도 하지 않는다', async () => {
    const { service, logs } = build([{ _id: 'a', day: day(0), pages: 10 }]);
    await service.record(reader, book, 0, zone);
    expect(logs.updateOne).not.toHaveBeenCalled();
    expect(logs.deleteOne).not.toHaveBeenCalled();
  });
});

describe('ReadingLog.day — 옛 기록과 새 기록이 같은 날짜로 읽힌다', () => {
  it('새로 적은 날은 그대로 돌아온다', () => {
    expect(dayOfLog(logDayOf('2026-12-22'))).toBe('2026-12-22');
  });

  it('예전 서버가 UTC였든 서울이었든 그때 보여준 날짜가 나온다', () => {
    expect(dayOfLog(new Date('2026-12-22T00:00:00Z'))).toBe('2026-12-22');
    expect(dayOfLog(new Date('2026-12-21T15:00:00Z'))).toBe('2026-12-22');
  });

  it('찾는 범위가 두 꼴을 모두 담고 앞뒤 날은 담지 않는다', () => {
    const { $gte, $lt } = logWindow('2026-12-22', '2026-12-22');
    const inside = (iso: string) =>
      new Date(iso) >= $gte && new Date(iso) < $lt;
    expect(inside('2026-12-21T15:00:00Z')).toBe(true);
    expect(inside('2026-12-22T00:00:00Z')).toBe(true);
    expect(inside('2026-12-21T00:00:00Z')).toBe(false);
    expect(inside('2026-12-22T15:00:00Z')).toBe(false);
  });
});
