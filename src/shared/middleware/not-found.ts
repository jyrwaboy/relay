import type { RequestHandler } from "express";

import { NotFoundError } from "@/src/shared/errors/http-errors";

/** Terminal 404 — forwards a typed NotFoundError to the error handler. */
export const notFound: RequestHandler = (req, _res, next) => {
  next(new NotFoundError(`Route "${req.method} ${req.originalUrl}"`));
};
