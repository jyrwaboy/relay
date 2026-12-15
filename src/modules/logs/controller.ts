import type { RequestHandler } from "express";

import { validatedBody } from "@/src/shared/middleware/validate";
import type { LogsBody } from "@/src/modules/logs/schema";
import { clearLogs, listLogs, parseLogFilters, writeLogs } from "@/src/modules/logs/service";

/** POST /api/logs — ingests a batch of log entries. */
export const create: RequestHandler = async (_req, res) => {
  res.json(await writeLogs(validatedBody<LogsBody>(res)));
};

/** GET /api/logs — lists stored log entries, newest-first. */
export const list: RequestHandler = async (req, res) => {
  const params = new URL(req.originalUrl, "http://localhost").searchParams;
  res.json(await listLogs(parseLogFilters(params)));
};

/** DELETE /api/logs — clears all stored log entries. */
export const clear: RequestHandler = async (_req, res) => {
  res.json(await clearLogs());
};
