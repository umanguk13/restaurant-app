import 'express-serve-static-core';
import { RequestContext } from '../shared/http/request-context';

declare module 'express-serve-static-core' {
  interface Request {
    requestId?: string;
    context?: RequestContext;
    rawBody?: Buffer;
  }
}