import { Alert } from 'react-native';

import { Unauthenticated } from '@/shared/api/client';
import { saidBy } from './spoken';

/**
 * 하려던 일이 실패했다고 알린다. 토큰이 죽어서면 말하지 않는다 — 세션이 다시 들어가며 까닭을
 * 말하므로 창이 둘 뜨고, 로그인한 적 없는 독자에게 '다시 로그인해 주세요'라고 하게 된다.
 */
export function alertFailure(title: string, error: unknown, fallback?: string) {
  if (error instanceof Unauthenticated) return;
  Alert.alert(title, saidBy(error, fallback));
}
