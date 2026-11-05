import { AuditLogListQuery } from '../domain/entities';
import { AuditLogRepository } from '../domain/repositories';

export function createAuditUseCases(repository: AuditLogRepository) {
  return {
    get: (id: string) => repository.findById(id),
    list: (query: AuditLogListQuery) => repository.list(query),
  };
}
