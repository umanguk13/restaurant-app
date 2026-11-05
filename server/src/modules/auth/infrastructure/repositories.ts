import { Op } from 'sequelize';
import { UserModel } from '../../access/infrastructure/models';
import { AuthUserRepository, SessionRepository } from '../domain/repositories';
import { AuthenticatedUser, Session } from '../domain/entities';
import { mapSession, toAuthenticatedUser } from './mappers';
import { SessionModel } from './models';

export class SequelizeAuthUserRepository implements AuthUserRepository {
  async findByEmailForAuth(email: string): Promise<(AuthenticatedUser & { passwordHash: string | null }) | null> {
    const model = await UserModel.findOne({ where: { email: email.toLowerCase() } });
    if (!model) return null;
    return {
      ...toAuthenticatedUser({
        id: model.id,
        organizationId: model.organizationId,
        email: model.email,
        firstName: model.firstName,
        lastName: model.lastName,
        displayName: model.displayName,
        phone: model.phone,
        status: model.status,
      }),
      passwordHash: model.passwordHash ?? null,
    };
  }

  async findByIdForAuth(id: string): Promise<(AuthenticatedUser & { passwordHash: string | null }) | null> {
    const model = await UserModel.findByPk(id);
    if (!model) return null;
    return {
      ...toAuthenticatedUser({
        id: model.id,
        organizationId: model.organizationId,
        email: model.email,
        firstName: model.firstName,
        lastName: model.lastName,
        displayName: model.displayName,
        phone: model.phone,
        status: model.status,
      }),
      passwordHash: model.passwordHash ?? null,
    };
  }

  async updatePasswordHash(userId: string, passwordHash: string): Promise<void> {
    await UserModel.update({ passwordHash }, { where: { id: userId } });
  }
}

export class SequelizeSessionRepository implements SessionRepository {
  async create(input: Omit<Session, 'id' | 'createdAt' | 'updatedAt' | 'lastUsedAt' | 'revokedAt' | 'revokedReason' | 'status'> & { createdByIp?: string | null; userAgent?: string | null }): Promise<Session> {
    const model = await SessionModel.create({
      userId: input.userId,
      organizationId: input.organizationId,
      refreshTokenHash: input.refreshTokenHash,
      status: 'ACTIVE',
      expiresAt: input.expiresAt,
      createdByIp: input.createdByIp ?? null,
      userAgent: input.userAgent ?? null,
    } as never);
    return mapSession(model);
  }

  async findById(id: string): Promise<Session | null> {
    const model = await SessionModel.findByPk(id);
    return model ? mapSession(model) : null;
  }

  async findByRefreshTokenHash(refreshTokenHash: string): Promise<Session | null> {
    const model = await SessionModel.findOne({ where: { refreshTokenHash } });
    return model ? mapSession(model) : null;
  }

  async updateRefreshTokenHash(id: string, refreshTokenHash: string, lastUsedAt: Date): Promise<Session | null> {
    const model = await SessionModel.findByPk(id);
    if (!model) return null;
    await model.update({ refreshTokenHash, lastUsedAt, status: 'ACTIVE' });
    return mapSession(model);
  }

  async markUsed(id: string, lastUsedAt: Date): Promise<void> {
    await SessionModel.update({ lastUsedAt }, { where: { id } });
  }

  async revoke(id: string, reason: string, revokedAt: Date): Promise<void> {
    await SessionModel.update({ status: 'REVOKED', revokedAt, revokedReason: reason }, { where: { id } });
  }

  async revokeAllForUser(userId: string, reason: string, revokedAt: Date): Promise<number> {
    const [count] = await SessionModel.update({ status: 'REVOKED', revokedAt, revokedReason: reason }, { where: { userId, status: 'ACTIVE' } });
    return count;
  }
}
