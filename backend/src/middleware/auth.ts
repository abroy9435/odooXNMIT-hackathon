import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { forbidden, unauthenticated } from '../utils/errors';

export interface AuthContext {
  userId: string;
  employeeId: string;
  companyId: string;
  role: Role;
  mustChangePassword: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

interface TokenPayload {
  userId: string;
  employeeId: string;
  companyId: string;
  role: Role;
}

export function signToken(payload: TokenPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  } as jwt.SignOptions);
}

/**
 * Verifies the bearer token and reloads the user.
 *
 * The reload is deliberate: a token stays valid for days, so trusting its
 * claims alone would let a deactivated user — or one whose role was demoted —
 * keep full access until expiry.
 */
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw unauthenticated('Missing bearer token');
    }

    const token = header.slice('Bearer '.length).trim();

    let payload: TokenPayload;
    try {
      payload = jwt.verify(token, env.JWT_SECRET) as TokenPayload;
    } catch {
      throw unauthenticated('Invalid or expired token');
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        companyId: true,
        role: true,
        isActive: true,
        mustChangePassword: true,
        employee: { select: { id: true } },
      },
    });

    if (!user || !user.isActive || !user.employee) {
      throw unauthenticated('Account is no longer active');
    }

    req.auth = {
      userId: user.id,
      employeeId: user.employee.id,
      companyId: user.companyId,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
    };

    next();
  } catch (error) {
    next(error);
  }
}

/** Narrows `req.auth` to defined. Throws if `authenticate` did not run first. */
export function requireAuth(req: Request): AuthContext {
  if (!req.auth) throw unauthenticated();
  return req.auth;
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      const auth = requireAuth(req);
      if (!roles.includes(auth.role)) {
        throw forbidden('Your role does not permit this action');
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Blocks every route until a system-generated password has been replaced.
 * Mounted globally, with the change-password and logout routes exempted —
 * otherwise the user would be locked out of the very endpoint that frees them.
 */
export function blockUntilPasswordChanged(exemptPaths: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth?.mustChangePassword) return next();
    if (exemptPaths.some((path) => req.path.startsWith(path))) return next();

    next(
      forbidden('You must change your temporary password before using the application'),
    );
  };
}
