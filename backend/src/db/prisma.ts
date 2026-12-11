import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
  max: 6,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 20_000,
});

export const prisma = new PrismaClient({
  adapter,
  log: [{ emit: 'event', level: 'query' }],
  transactionOptions: {
    maxWait: 60_000,
    timeout: 60_000,
  },
});