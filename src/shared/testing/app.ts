import express, { type Express, type Router } from "express";

import { errorHandler } from "@/src/shared/middleware/error-handler";
import { JSON_BODY_LIMIT } from "@/src/shared/middleware/validate";

/** Builds a throwaway app mounting only the given `[prefix, router]` pairs. */
export function buildTestApp(mounts: Array<[string, Router]> = []): Express {
  const app = express();
  app.use(express.json({ limit: JSON_BODY_LIMIT }));
  for (const [path, router] of mounts) app.use(path, router);
  app.use(errorHandler);
  return app;
}
