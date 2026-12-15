import cors from "cors";
import express, { type Express } from "express";

import { echoRouter } from "@/src/modules/echo";
import { healthRouter } from "@/src/modules/health";
import { hopRouter, hopTargetsRouter } from "@/src/modules/hop";
import { logsRouter } from "@/src/modules/logs";
import { errorHandler } from "@/src/shared/middleware/error-handler";
import { notFound } from "@/src/shared/middleware/not-found";
import { JSON_BODY_LIMIT } from "@/src/shared/middleware/validate";

/** Builds the Express app: CORS, module routes, 404, error handler. */
export function createApp(): Express {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", true);
  app.use(cors());

  // /api/hop must stay above express.json so the upstream body streams untouched.
  app.use("/api/hop", hopRouter);

  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.get("/", (_req, res) => {
    res.json({ status: "ok", name: "test-http" });
  });

  app.use("/api/health", healthRouter);
  app.use("/api/logs", logsRouter);
  app.use("/api/hop-targets", hopTargetsRouter);
  app.use("/api/echo", echoRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
