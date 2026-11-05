import { AuthenticatedIdentity } from './entities';
import { PasswordHasher, TokenService } from './repositories';

export interface AuthenticationServices {
  passwordHasher: PasswordHasher;
  tokenService: TokenService;
}

export interface AuthenticatedRequestIdentity extends AuthenticatedIdentity {}
