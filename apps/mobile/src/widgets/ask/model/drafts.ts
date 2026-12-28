import { onReaderCleared } from '@/shared/session/device-keys';

type Draft = { text: string; page: string };

/**
 * 묻기 전에 닫은 글. 책마다 하나씩, 앱이 켜져 있는 동안만 들고 있다 — 기기에 적지 않으므로
 * 앱을 끄면 사라진다. 묻거나 담으면 지우고, 로그아웃하면 모두 지운다.
 */
const drafts = new Map<string, Draft>();
onReaderCleared(() => drafts.clear());

export const draftOf = (bookId: string | undefined): Draft | undefined =>
  bookId ? drafts.get(bookId) : undefined;

export function keepDraft(bookId: string | undefined, draft: Draft): void {
  if (!bookId) return;
  if (draft.text.trim() || draft.page) drafts.set(bookId, draft);
  else drafts.delete(bookId);
}

export function dropDraft(bookId: string | undefined): void {
  if (bookId) drafts.delete(bookId);
}
