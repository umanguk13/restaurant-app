import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../db';
import { config } from '../config';

export interface AuthenticatedUser {
  user_id: number;
  company_id: number | null;
  role_id: number;
  role_name: string;
  username: string;
  full_name: string | null;
  email?: string | null;
  status?: string | null;
}

export class AuthService {
  async login(username: string, password: string): Promise<{ token: string; role: string; company_id: number | null; user: AuthenticatedUser }> {
    const normalizedUsername = (username || '').trim().toLowerCase();

    const result = await query(
      `SELECT u.user_id, u.company_id, u.role_id, u.full_name, u.username, u.email, u.status, u.password_hash, r.role_name
       FROM users u
       INNER JOIN roles r ON r.role_id = u.role_id
       WHERE LOWER(TRIM(u.username)) = $1 AND COALESCE(u.status, 'ACTIVE') = 'ACTIVE'`,
      [normalizedUsername],
    );

    const user = result.rows[0];
    if (!user) {
      throw new Error('Invalid credentials');
    }

    const isValid = await bcrypt.compare(password, user.password_hash);
    if (!isValid) {
      throw new Error('Invalid credentials');
    }

    const payload: AuthenticatedUser = {
      user_id: user.user_id,
      company_id: user.company_id,
      role_id: user.role_id,
      role_name: user.role_name,
      username: user.username,
      full_name: user.full_name,
      email: user.email,
      status: user.status,
    };

    const token = this.signToken(payload);

    return {
      token,
      role: user.role_name,
      company_id: user.company_id,
      user: payload,
    };
  }

  async me(user: AuthenticatedUser): Promise<AuthenticatedUser> {
    return user;
  }

  async updateProfile(userId: number, data: { username: string; full_name: string; email?: string }): Promise<AuthenticatedUser> {
    const result = await query(
      `UPDATE users
       SET username = $1, full_name = $2, email = $3
       WHERE user_id = $4
       RETURNING user_id, company_id, role_id, full_name, username, email, status`,
      [data.username.trim(), data.full_name.trim(), data.email?.trim() || null, userId],
    );

    const user = result.rows[0];
    if (!user) {
      throw new Error('User not found');
    }

    const roleResult = await query('SELECT role_name FROM roles WHERE role_id = $1', [user.role_id]);
    return {
      ...user,
      role_name: roleResult.rows[0]?.role_name || '',
    } as AuthenticatedUser;
  }

  async refresh(user: AuthenticatedUser): Promise<{ token: string; user: AuthenticatedUser }> {
    return {
      token: this.signToken(user),
      user,
    };
  }

  async forgotPassword(identifier: string): Promise<void> {
    const normalized = (identifier || '').trim().toLowerCase();
    if (!normalized) {
      return;
    }

    await query(
      `SELECT user_id FROM users
       WHERE LOWER(TRIM(username)) = $1
       LIMIT 1`,
      [normalized],
    );
  }

  async resetPassword(username: string, newPassword: string): Promise<void> {
    const normalizedUsername = (username || '').trim().toLowerCase();
    const passwordHash = await bcrypt.hash(newPassword, 10);

    const result = await query(
      `UPDATE users
       SET password_hash = $1
       WHERE LOWER(TRIM(username)) = $2
       RETURNING user_id`,
      [passwordHash, normalizedUsername],
    );

    if (!result.rows[0]) {
      throw new Error('User not found');
    }
  }

  async changePassword(userId: number, currentPassword: string, newPassword: string): Promise<void> {
    const userResult = await query(
      `SELECT password_hash
       FROM users
       WHERE user_id = $1`,
      [userId],
    );

    const row = userResult.rows[0];
    if (!row) {
      throw new Error('User not found');
    }

    const isValid = await bcrypt.compare(currentPassword, row.password_hash);
    if (!isValid) {
      throw new Error('Invalid current password');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await query(
      `UPDATE users
       SET password_hash = $1
       WHERE user_id = $2`,
      [passwordHash, userId],
    );
  }

  private signToken(payload: AuthenticatedUser): string {
    return jwt.sign(payload, config.jwt.secret, {
      expiresIn: config.jwt.expiresIn as jwt.SignOptions['expiresIn'],
    });
  }
}