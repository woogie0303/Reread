import type { Breadcrumb, ErrorEvent } from '@sentry/react-native';

/**
 * 오류와 함께 가는 최근 요청에서 주소의 `?` 뒤를 지운다. 책 검색어가 거기 들어 있다
 * (`/books/search?q=…`). 개인정보 처리방침이 "입력한 내용은 수집하지 않는다"고 약속한다.
 * 네이티브 요청 기록은 꺼 두었지만(`sentry.ts`), 그 설정이 빠지거나 JS가 요청을 적게 되어도
 * 검색어가 나가지 않게 한 겹 더 막는다.
 */
export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  if (!breadcrumb.data) return breadcrumb;

  const data = { ...breadcrumb.data };
  if (typeof data.url === 'string') data.url = withoutQuery(data.url);
  /** iOS 네이티브 SDK는 `?` 뒤를 주소에서 떼어 이 이름으로 따로 적는다 */
  delete data['http.query'];
  delete data['http.fragment'];
  return { ...breadcrumb, data };
}

/** 보내기 직전에 한 번 더 — 네이티브가 남긴 기록은 이때 이벤트에 합쳐진다 */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (!event.breadcrumbs) return event;
  return { ...event, breadcrumbs: event.breadcrumbs.map(scrubBreadcrumb) };
}

function withoutQuery(url: string): string {
  return url.split(/[?#]/, 1)[0];
}
