import {
  chooseCoverArt,
  COVER_ARTS,
  missingCoverArts,
  ownCoverArt,
  type Shelved,
} from './cover-art';

/** 디자인 시안의 계산을 돌려 얻은 값이다 — 앱이 같은 그림을 그린다 */
const DESIGN: [string, string, number, number][] = [
  ['데미안', '헤르만 헤세', 980, 980],
  ['Never Let Me Go', 'Kazuo Ishiguro', 706, 706],
  ['어린 왕자', '생텍쥐페리', 1048, 4],
  ['The Secret Garden', 'Frances Hodgson Burnett', 1531, 1171],
  ['Pride and Prejudice', 'Jane Austen', 1304, 584],
  ['ＡＢＣ １２３!', 'é Ünal', 866, 1478],
  ['📚', '', 1231, 1555],
];
const SIXTY = [
  1585, 1320, 202, 714, 389, 1203, 941, 451, 1574, 144, 355, 1051, 518, 675,
  1236, 1363, 1694, 133, 322, 581, 933, 861, 1430, 1097, 1666, 79, 646, 788,
  1142, 240, 1462, 884, 1640, 1270, 272, 720, 2, 1013, 1503, 572, 1181, 68,
  1529, 809, 977, 414, 1371, 476, 806, 1096, 351, 947, 485, 1500, 1541, 167,
  1179, 913, 841, 572,
];
const pairOf = (art: number) => Math.floor(art / 36);
const shelf = (count: number): Shelved[] =>
  Array.from({ length: count }, (_, i) => ({
    id: String(i),
    title: `책 ${i}`,
    author: '누구',
  }));

describe('그림 표지의 번호', () => {
  it('시안과 같은 번호를 고른다', () => {
    const had: number[] = [];
    for (const [title, author, own, chosen] of DESIGN) {
      expect(ownCoverArt({ title, author })).toBe(own);
      had.push(chooseCoverArt({ title, author }, had));
      expect(had.at(-1)).toBe(chosen);
    }
  });

  it('한꺼번에 채워도 한 권씩 더한 것과 같다', () => {
    const arts = [...missingCoverArts(shelf(60)).values()];
    expect(arts).toEqual(SIXTY);
    expect(new Set(arts.slice(0, 48).map(pairOf)).size).toBe(48);
    expect(arts.every((art) => art >= 0 && art < COVER_ARTS)).toBe(true);
  });

  it('있던 번호는 0이어도 다시 고르지 않는다', () => {
    const books = shelf(3);
    books[0].coverArt = 0;
    const arts = missingCoverArts(books);
    expect([...arts.keys()]).toEqual(['1', '2']);
    expect([...arts.values()].map(pairOf)).not.toContain(0);
  });

  it('진짜 표지가 있는 책도 번호를 받지만 쓴 그림으로 세지 않는다', () => {
    const [covered, plain] = shelf(2);
    covered.cover = 'https://example.com/a.jpg';
    const arts = missingCoverArts([covered, plain]);
    expect(arts.get('0')).toBeDefined();
    expect(arts.get('1')).toBe(ownCoverArt(plain));
  });
});
