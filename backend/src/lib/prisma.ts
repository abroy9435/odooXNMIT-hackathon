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
