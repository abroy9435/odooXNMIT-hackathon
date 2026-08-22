import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './lib/prisma';

async function main() {
  // Fail fast at boot rather than on the first request that needs the database.
  await prisma.$connect();

  const app = createApp();

  const server = app.listen(env.PORT, () => {
    console.log(`Dayflow API listening on http://localhost:${env.PORT}`);
    console.log(`Environment: ${env.NODE_ENV}`);
    console.log(`Allowed origins: ${env.corsOrigins.join(', ')}`);
  });

  // Finish in-flight requests before closing the connection pool, so a deploy
  // does not sever a transaction mid-write.
  const shutdown = async (signal: string) => {
    console.log(`\n${signal} received, shutting down`);
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch(async (error) => {
  console.error('Failed to start Dayflow API:', error);
  await prisma.$disconnect();
  process.exit(1);
});
