import { addDays, dayIn, daysFrom, resolveTimeZone } from './time-zone';

describe('resolveTimeZone', () => {
  it('아는 이름은 그대로 쓴다', () => {
    expect(resolveTimeZone('America/New_York')).toBe('America/New_York');
  });

  it.each([undefined, '', '  ', 'Mars/Base', ['Asia/Tokyo', 'UTC']])(
    '없거나 틀리면 서울이다 (%p)',
    (raw) => expect(resolveTimeZone(raw)).toBe('Asia/Seoul'),
  );
});

describe('dayIn', () => {
  it('서울의 자정 앞뒤로 날이 갈린다', () => {
    expect(dayIn(new Date('2026-12-21T14:59:59Z'), 'Asia/Seoul')).toBe(
      '2026-12-21',
    );
    expect(dayIn(new Date('2026-12-21T15:00:00Z'), 'Asia/Seoul')).toBe(
      '2026-12-22',
    );
  });

  it('같은 순간도 사는 곳에 따라 다른 날이다', () => {
    const at = new Date('2026-12-31T20:00:00Z');
    expect(dayIn(at, 'Asia/Seoul')).toBe('2027-01-01');
    expect(dayIn(at, 'America/Los_Angeles')).toBe('2026-12-31');
  });
});

describe('날짜 셈', () => {
  it('달과 해, 윤일을 건넌다', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });

  it('며칠 사이인지, 앞날이면 음수', () => {
    expect(daysFrom('2026-12-15', '2026-12-22')).toBe(7);
    expect(daysFrom('2026-12-23', '2026-12-22')).toBe(-1);
  });
});
