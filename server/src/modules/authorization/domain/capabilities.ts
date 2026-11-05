import { PermissionAction, PermissionDomain } from '../../access/domain/entities';
import { AuthorizationScopeType } from './scope';

export interface Capability {
  domain: PermissionDomain | string;
  action: PermissionAction;
  scope: AuthorizationScopeType;
}

export function buildCapabilityCode(capability: Capability): string {
  return `${capability.domain}.${capability.action}.${capability.scope}`.toLowerCase();
}