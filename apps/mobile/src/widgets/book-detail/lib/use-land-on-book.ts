import { useNavigation, useRouter } from 'expo-router';

import type { BookTab } from '../ui/book-tabs';

/**
 * 문장을 담은 뒤 그 책의 갈래로 간다. 직접 적기와 촬영이 같이 쓴다.
 *
 * 그 책 화면에서 열었으면 바로 아래에 이미 있는 화면으로 돌아간다 — 새로 쌓으면 뒤로 가기를
 * 두 번 눌러야 한다. 홈에서 열었거나 아래가 다른 책이면 지금 화면이 책 화면으로 바뀐다.
 */
export function useLandOnBook() {
  const router = useRouter();
  const navigation = useNavigation();

  return (id: string, tab: BookTab) => {
    const state = navigation.getState();
    const below = state?.routes[state.index - 1];
    const opened =
      below?.name === 'book/[id]' &&
      (below.params as { id?: string } | undefined)?.id === id;
    const href = {
      pathname: '/book/[id]',
      params: { id, tab, kept: String(Date.now()) },
    } as const;
    if (opened) router.dismissTo(href);
    else router.replace(href);
  };
}
