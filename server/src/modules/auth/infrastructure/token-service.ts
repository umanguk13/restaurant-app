import jwt, { SignOptions } from 'jsonwebtoken';
import { TokenService } from '../domain/repositories';

export function parseDurationToSeconds(value: string): number {
  const match = /^([0-9]+)([smhd])$/.exec(value.trim());
  if (!match) {
    throw new Error(`Invalid token duration: ${value}`);
  }
  const amount = Number(match[1]);
  const unit = match[2];
  const multiplier = unit === 's' ? 1 : unit === 'm' ? 60 : unit === 'h' ? 3600 : 86400;
  return amount * multiplier;
}

export function createTokenService(options: {
  accessSecret: string;
  issuer: string;
  audience: string;
  accessTokenExpiresIn: string;
}): TokenService {
  const accessExpiresInSeconds = parseDurationToSeconds(options.accessTokenExpiresIn);

  return {
    async issueAccessToken(payload) {
      const issuedAt = new Date();
      const expiresAt = new Date(issuedAt.getTime() + accessExpiresInSeconds * 1000);
      const signOptions: SignOptions = {
        issuer: options.issuer,
        audience: options.audience,
        expiresIn: options.accessTokenExpiresIn as SignOptions['expiresIn'],
        subject: payload.userId,
        jwtid: payload.sessionId,
      };

      const token = jwt.sign(
        {
          tokenType: 'access',
          organizationId: payload.organizationId,
          sessionId: payload.sessionId,
        },
        options.accessSecret,
        signOptions,
      );
      return { token, expiresAt };
    },
    async verifyAccessToken(token: string) {
      const decoded = jwt.verify(token, options.accessSecret, {
        issuer: options.issuer,
        audience: options.audience,
      }) as jwt.JwtPayload & { tokenType?: string; organizationId?: string; sessionId?: string };

      if (decoded.tokenType !== 'access' || !decoded.sub || !decoded.organizationId || !decoded.sessionId || !decoded.iat || !decoded.exp) {
        throw new Error('Invalid access token payload');
      }

      return {
        userId: String(decoded.sub),
        organizationId: decoded.organizationId,
        sessionId: decoded.sessionId,
        issuedAt: new Date(decoded.iat * 1000),
        expiresAt: new Date(decoded.exp * 1000),
      };
    },
  };
}
