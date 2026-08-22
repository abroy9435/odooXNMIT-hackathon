import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { env } from '../config/env';
import { AppError, type ErrorCode, type ErrorDetail } from '../utils/errors';

interface ErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    details?: ErrorDetail[];
  };
}

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `No route matches ${req.method} ${req.path}`,
    },
  } satisfies ErrorBody);
}

/**
 * The single place an error becomes an HTTP response. Every thrown error is
 * mapped to the shape documented in docs/04-api-contract.md, so the frontend
 * only ever has to handle one error format.
 */
export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  if (res.headersSent) return next(error);

  const mapped = mapError(error);

  // Unexpected failures are logged with their stack; expected ones are not,
  // otherwise ordinary validation noise would drown out real incidents.
  if (mapped.status >= 500) {
    console.error('[error]', error);
  }

  res.status(mapped.status).json({
    error: {
      code: mapped.code,
      message: mapped.message,
      ...(mapped.details ? { details: mapped.details } : {}),
    },
  } satisfies ErrorBody);
}

function mapError(error: unknown): {
  status: number;
  code: ErrorCode;
  message: string;
  details?: ErrorDetail[];
} {
  if (error instanceof AppError) {
    return {
      status: error.status,
      code: error.code,
      message: error.message,
      details: error.details,
    };
  }

  if (error instanceof ZodError) {
    return {
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: error.issues.map((i) => ({
        path: i.path.join('.') || '(root)',
        message: i.message,
      })),
    };
  }

  // A database that is down is not a bug in the request. Without this the
  // raw Prisma error — file paths, query internals and all — is what the user
  // sees on the sign-in form.
  if (
    error instanceof Prisma.PrismaClientInitializationError ||
    error instanceof Prisma.PrismaClientRustPanicError
  ) {
    return {
      status: 503,
      code: 'INTERNAL',
      message: 'The database is temporarily unreachable. Please try again in a moment.',
    };
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case 'P2002': {
        const target = (error.meta?.target as string[] | undefined)?.join(', ');
        return {
          status: 409,
          code: 'CONFLICT',
          message: target
            ? `A record with this ${target} already exists`
            : 'A record with these values already exists',
        };
      }
      case 'P2025':
        return { status: 404, code: 'NOT_FOUND', message: 'Resource not found' };
      case 'P2003':
        return {
          status: 422,
          code: 'BUSINESS_RULE',
          message: 'Referenced record does not exist',
        };
    }
  }

  return {
    status: 500,
    code: 'INTERNAL',
    // A raw error message can leak schema or query internals, so it is only
    // surfaced outside production.
    message: env.isProduction
      ? 'An unexpected error occurred'
      : error instanceof Error
        ? error.message
        : 'An unexpected error occurred',
  };
}

/** Wraps an async handler so a rejected promise reaches the error handler. */
export function asyncHandler<T extends (req: Request, res: Response, next: NextFunction) => Promise<unknown>>(
  handler: T,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res, next).catch(next);
  };
}
