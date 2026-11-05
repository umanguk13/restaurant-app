import bcrypt from 'bcryptjs';
import { PasswordHasher } from '../domain/repositories';

export function createPasswordHasher(saltRounds: number): PasswordHasher {
  return {
    async hash(password: string): Promise<string> {
      return bcrypt.hash(password, saltRounds);
    },
    async verify(password: string, hash: string): Promise<boolean> {
      return bcrypt.compare(password, hash);
    },
  };
}
