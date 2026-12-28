import { SectionSwitch, type SectionOption } from '@/shared/ui';

export type BookTab = 'items' | 'liked';

const TABS: SectionOption<BookTab>[] = [
  { value: 'items', icon: 'tag', title: '담은 표현' },
  { value: 'liked', icon: 'heart', title: '마음에 든 문장' },
];

/** 담은 표현과 마음에 든 문장은 둘 다 이 책에서 남긴 것이라 나란히 선다. */
export function BookTabs({
  value,
  onChange,
}: {
  value: BookTab;
  onChange: (next: BookTab) => void;
}) {
  return <SectionSwitch options={TABS} value={value} onChange={onChange} />;
}
