import cors from "cors";
import express, { type Express } from "express";

import { routes } from "@/src/routes";
import { hopRouter } from "@/src/modules/hop";
import { errorHandler } from "@/src/shared/middleware/error-handler";
import { notFound } from "@/src/shared/middleware/not-found";
import { JSON_BODY_LIMIT } from "@/src/shared/middleware/validate";

/** Builds the Express application. */
export function createApp(): Express {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", true);

  app.use(cors());

  // Mounted here (not in routes) so the streaming proxy runs before body parsing.
  app.use("/api/hop", hopRouter);

  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.get("/", (_req, res) => {
    res.json({ status: "ok", name: "test-http" });
  });

  app.use("/api", routes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
