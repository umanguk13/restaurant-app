import { Capability } from './capabilities';
import { AuthorizationScope } from './scope';

export interface AuthorizationResult {
  allowed: boolean;
  capabilityCode: string;
  capability: Capability;
  scope: AuthorizationScope;
  matchedRoleId?: string;
  matchedAssignmentId?: string;
  matchedPermissionId?: string;
  denialReason?: 'AUTHENTICATION_REQUIRED' | 'FORBIDDEN' | 'INVALID_AUTHORIZATION_SCOPE' | 'RESOURCE_OUTSIDE_SCOPE';
}