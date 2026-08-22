import { PrismaClient } from '@prisma/client';
import { env } from '../config/env';

/**
 * A single client is reused across the process. Under `tsx watch` the module
 * is re-evaluated on every save, so the instance is cached on globalThis to
 * stop each reload opening a fresh connection pool and exhausting the
 * database's connection limit.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: env.isProduction ? ['error'] : ['warn', 'error'],
  });

if (!env.isProduction) globalForPrisma.prisma = prisma;

export type PrismaTransaction = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];

/**
 * Prisma's default interactive-transaction limit is 5 seconds, which assumes a
 * database on the same network. Against a hosted Postgres in another region
 * every statement costs a round trip, and multi-step writes like onboarding an
 * employee legitimately exceed it. The ceiling is raised rather than the work
 * split up, because these steps must stay atomic.
 */
export const TRANSACTION_OPTIONS = {
  /** How long to wait for a connection from the pool before giving up. */
  maxWait: 10_000,
  /** How long the transaction itself may run. */
  timeout: 30_000,
} as const;
