import { UnauthorizedError } from "@/src/shared/errors/http-errors";
import { RequestHandler } from "express";

export const hopeAuthMiddleware: RequestHandler = (__, _, next) => {
  if (process.env.NODE_ENV === "production") {
    throw new UnauthorizedError();
  }

  next();
};
