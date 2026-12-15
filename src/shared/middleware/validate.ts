import type { RequestHandler, Response } from "express";
import type { ZodType } from "zod";

import { ValidationError } from "@/src/shared/errors/http-errors";
import { formatZodIssues } from "@/src/shared/utils/format-zod-issues";

/** Max JSON body accepted by `express.json()`; services enforce tighter caps. */
export const JSON_BODY_LIMIT = "2mb";

/** Validates `req.body`; on success exposes parsed data via `res.locals.body`. */
export function validateBody<T>(schema: ZodType<T>): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      throw new ValidationError("Invalid input", formatZodIssues(result.error.issues));
    }
    res.locals.body = result.data;
    next();
  };
}

/** Reads the parsed body produced by {@link validateBody}. */
export function validatedBody<T>(res: Response): T {
  return res.locals.body as T;
}
