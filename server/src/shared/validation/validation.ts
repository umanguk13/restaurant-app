import { NextFunction, Request, RequestHandler, Response } from 'express';
import Joi, { ObjectSchema } from 'joi';
import { AppError } from '../errors/app-error';

export interface ValidationSchemas {
  body?: ObjectSchema;
  query?: ObjectSchema;
  params?: ObjectSchema;
  headers?: ObjectSchema;
}

function validateSource<T>(value: T, schema?: ObjectSchema): T {
  if (!schema) {
    return value;
  }

  const result = schema.validate(value, { abortEarly: false, stripUnknown: false });
  if (result.error) {
    throw new AppError('VALIDATION_ERROR', 'Validation failed', 400, {
      fields: result.error.details.reduce<Record<string, string[]>>((accumulator, detail) => {
        const key = detail.path.join('.') || 'request';
        const messages = accumulator[key] ?? [];
        messages.push(detail.message);
        accumulator[key] = messages;
        return accumulator;
      }, {}),
    });
  }

  return result.value as T;
}

export function validateRequest(schemas: ValidationSchemas): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.body) {
        req.body = validateSource(req.body, schemas.body);
      }
      if (schemas.query) {
        req.query = validateSource(req.query, schemas.query) as Request['query'];
      }
      if (schemas.params) {
        req.params = validateSource(req.params, schemas.params) as Request['params'];
      }
      if (schemas.headers) {
        validateSource(req.headers, schemas.headers);
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export { Joi };