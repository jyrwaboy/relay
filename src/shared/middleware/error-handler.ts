import type { ErrorRequestHandler } from "express";

import {
  AppError,
  InvalidJsonError,
  PayloadTooLargeError,
} from "@/src/shared/errors/http-errors";
import { normalizeUnknownError } from "@/src/shared/errors/normalize-error/normalize-error";

/** Maps body-parser errors (`entity.parse.failed`, `entity.too.large`) to typed errors. */
function fromBodyParser(error: unknown): AppError | undefined {
  if (typeof error !== "object" || error === null || !("type" in error))
    return undefined;
  const type = (error as { type?: unknown }).type;
  if (type === "entity.parse.failed") return new InvalidJsonError();
  if (type === "entity.too.large") return new PayloadTooLargeError();
  return undefined;
}

/** Terminal JSON error handler; 5xx are logged, 4xx are not. */
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const normalized = fromBodyParser(error) ?? normalizeUnknownError(error);
  if (normalized.statusCode >= 500) {
    console.error(
      "[error]",
      normalized.code,
      normalized.message,
      error.message,
    );
  }
  res.status(normalized.statusCode).json({
    error: normalized,
    message: normalized.message,
    success: false,
  });
};
