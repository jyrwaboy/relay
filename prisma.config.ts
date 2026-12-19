import "dotenv/config";
import { defineConfig } from "prisma/config";

// Paths resolve from this file's directory (the repo root). Leaving the URL
// empty lets `prisma generate` run during install without a database; connecting
// commands fail with Prisma's "Connection url is empty" error.
export default defineConfig({
  schema: "src/shared/database/prisma/schema.prisma",
  migrations: { path: "src/shared/database/prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
