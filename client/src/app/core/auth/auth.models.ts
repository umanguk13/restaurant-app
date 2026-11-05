export type AuthStatus =
  | 'loading'
  | 'anonymous'
  | 'authenticating'
  | 'authenticated'
  | 'refreshing'
  | 'logging-out'
  | 'authentication-error';

export interface AuthUser {
  id: string;
  organizationId: string;
  email: string;
  firstName: string;
  lastName: string;
  displayName?: string | null;
  phone?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  sessionId: string;
  user: AuthUser;
}

export interface ApiEnvelope<T> {
  data: T;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface Capability {
  domain: string;
  action: string;
  scope: 'ORGANIZATION' | 'WORKSPACE' | 'RESTAURANT' | 'OUTLET';
}
