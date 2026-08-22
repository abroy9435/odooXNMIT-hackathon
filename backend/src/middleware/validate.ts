import type { NextFunction, Request, Response } from 'express';
import { ZodError, type ZodTypeAny, type z } from 'zod';
import { badRequest } from '../utils/errors';

type Source = 'body' | 'query' | 'params';

const toDetails = (error: ZodError) =>
  error.issues.map((issue) => ({
    path: issue.path.join('.') || '(root)',
    message: issue.message,
  }));

/**
 * Validates one part of the request and **replaces it with the parsed result**,
 * so downstream handlers receive coerced, defaulted, correctly typed values
 * rather than the raw strings Express hands over.
 */
export function validate<T extends ZodTypeAny>(schema: T, source: Source = 'body') {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      return next(
        badRequest(`Invalid request ${source}`, toDetails(result.error)),
      );
    }

    // `req.query` and `req.params` are getter-only on Express 5; assigning via
    // defineProperty keeps this working on both major versions.
    Object.defineProperty(req, source, {
      value: result.data,
      writable: true,
      configurable: true,
    });

    next();
  };
}

/** Convenience for handlers that need the parsed type without a cast. */
export type Validated<T extends ZodTypeAny> = z.infer<T>;
