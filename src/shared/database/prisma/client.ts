import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/src/shared/database/prisma/generated/client";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required to connect to PostgreSQL");
}

/**
 * Shared Prisma client for the process.
 *
 * Reads `DATABASE_URL` once at import time and connects lazily through the pg
 * driver adapter on the first query. Throws when `DATABASE_URL` is missing so a
 * misconfigured process fails at startup instead of on a request. Import this
 * singleton everywhere; never construct another `PrismaClient`.
 */
export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});
