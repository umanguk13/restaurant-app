import { AuditEventInput } from './audit-event';
import { AuditLog, AuditLogListQuery, PagedResult, UUID } from './entities';

export interface AuditLogRepository {
  create(input: AuditEventInput, transaction?: unknown): Promise<AuditLog>;
  findById(id: UUID): Promise<AuditLog | null>;
  list(query: AuditLogListQuery): Promise<PagedResult<AuditLog>>;
}
