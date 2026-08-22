/**
 * Error codes shared with the frontend. See docs/04-api-contract.md.
 */
export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHENTICATED'
  | 'INVALID_CREDENTIALS'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'BUSINESS_RULE'
  | 'INTERNAL';

export interface ErrorDetail {
  path: string;
  message: string;
}

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    public readonly status: number,
    message: string,
    public readonly details?: ErrorDetail[],
  ) {
    super(message);
    this.name = 'AppError';
    Error.captureStackTrace(this, AppError);
  }
}

export const badRequest = (message: string, details?: ErrorDetail[]) =>
  new AppError('VALIDATION_ERROR', 400, message, details);

export const unauthenticated = (message = 'Authentication required') =>
  new AppError('UNAUTHENTICATED', 401, message);

/**
 * Deliberately identical whether the identifier is unknown or the password is
 * wrong — distinguishing them would let an attacker enumerate valid Login IDs.
 */
export const invalidCredentials = () =>
  new AppError('INVALID_CREDENTIALS', 401, 'Invalid credentials');

export const forbidden = (message = 'You do not have access to this resource') =>
  new AppError('FORBIDDEN', 403, message);

/**
 * Also used for resources that exist but belong to another company — a 403
 * there would confirm the resource exists.
 */
export const notFound = (resource = 'Resource') =>
  new AppError('NOT_FOUND', 404, `${resource} not found`);

export const conflict = (message: string) => new AppError('CONFLICT', 409, message);

/** Well-formed request that violates a domain rule. */
export const businessRule = (message: string, details?: ErrorDetail[]) =>
  new AppError('BUSINESS_RULE', 422, message, details);
