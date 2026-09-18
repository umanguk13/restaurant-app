import 'express-serve-static-core';

declare module 'express-serve-static-core' {
  interface Request {
    user?: {
      user_id: number;
      company_id: number | null;
      role_id: number;
      role_name: string;
      username: string;
      full_name: string | null;
    };
  }
}