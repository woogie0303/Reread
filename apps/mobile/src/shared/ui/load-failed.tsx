import { saidBy } from '@/shared/lib/spoken';
import { ActionButton } from './button';
import { EmptyState } from './empty-state';

/**
 * 받아오지 못한 자리. 빈 상태(`EmptyState`)와 섞지 않는다 — 서버에 닿지 못했는데
 * '아직 책이 없어요'라고 하면 독자는 담아둔 기록이 사라진 줄 안다.
 */
export function LoadFailed({
  title = '불러오지 못했어요',
  error,
  compact,
  onRetry,
}: {
  title?: string;
  error?: Error | null;
  compact?: boolean;
  onRetry: () => void;
}) {
  return (
    <EmptyState
      mood="sleep"
      compact={compact}
      title={title}
      body={error ? saidBy(error) : undefined}
      action={
        <ActionButton label="다시 시도" variant="subtle" onPress={onRetry} />
      }
    />
  );
}
