import type { RequestHandler } from "express";
import { checkHealth } from "@/src/modules/health/service";

/** GET /api/health — liveness probe. */
export const get: RequestHandler = (_req, res) => {
  res.json(checkHealth());
};
