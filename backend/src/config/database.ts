import { PrismaClient } from '@prisma/client';
import { env } from './env';
import { logger } from '../utils/logger';

const globalForPrisma = globalThis as unknown as {
  __civiclinkPrisma?: PrismaClient;
};

export const prisma: PrismaClient =
  globalForPrisma.__civiclinkPrisma ??
  new PrismaClient({
    log: env.nodeEnv === 'development' ? ['warn', 'error'] : ['error'],
  });

if (!env.isProduction) {
  globalForPrisma.__civiclinkPrisma = prisma;
}

export interface DatabaseHealth {
  status: 'up' | 'down';
  latencyMs: number;
}

export async function connectDatabase(): Promise<void> {
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
  logger.info('Database connection established.');
}

export async function checkDatabaseHealth(): Promise<DatabaseHealth> {
  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      status: 'up',
      latencyMs: Date.now() - start,
    };
  } catch (error) {
    logger.error('Database health check failed', {
      reason: error instanceof Error ? error.name : 'UnknownError',
    });
    return {
      status: 'down',
      latencyMs: Date.now() - start,
    };
  }
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
  logger.info('Database connection closed.');
}
