import { HttpContextToken } from '@angular/common/http';

export const BYPASS_AUTH = new HttpContextToken<boolean>(() => false);
export const NO_REFRESH_ON_401 = new HttpContextToken<boolean>(() => false);
export const RETRIED_AFTER_REFRESH = new HttpContextToken<boolean>(() => false);
