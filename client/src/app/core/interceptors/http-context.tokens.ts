import { HttpContextToken } from '@angular/common/http';

export const BYPASS_AUTH = new HttpContextToken<boolean>(() => false);
export const NO_REFRESH_ON_401 = new HttpContextToken<boolean>(() => false);
export const RETRIED_AFTER_REFRESH = new HttpContextToken<boolean>(() => false);
/**
 * Sends only the organization context header so organization-wide
 * administration reads are not narrowed by a selected workspace,
 * restaurant, or outlet. Authorization is still enforced server-side.
 */
export const ORGANIZATION_SCOPE_REQUEST = new HttpContextToken<boolean>(() => false);
