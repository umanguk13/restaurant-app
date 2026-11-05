import { AppError } from '../../../shared/errors/app-error';
import { NotificationRecipientStatus } from './entities';

export function transitionRecipientStatus(current: NotificationRecipientStatus, next: 'READ' | 'DISMISSED'): NotificationRecipientStatus {
  if (current === 'DISMISSED') {
    if (next === 'DISMISSED') return current;
    throw new AppError('BUSINESS_RULE_VIOLATION', 'Dismissed notifications cannot be reopened.', 409);
  }
  if (next === 'READ' && current === 'READ') return current;
  return next;
}
