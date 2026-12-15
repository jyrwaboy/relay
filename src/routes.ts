import { Router } from "express";

import { echoRouter } from "@/src/modules/echo";
import { healthRouter } from "@/src/modules/health";
import { hopRouter, hopTargetsRouter } from "@/src/modules/hop";
import { logsRouter } from "@/src/modules/logs";

export const routes = Router();

// /api/hop must stay before express.json()
// so the upstream request body streams untouched.
routes.use("/hop", hopRouter);

routes.use("/health", healthRouter);
routes.use("/logs", logsRouter);
routes.use("/hop-targets", hopTargetsRouter);
routes.use("/echo", echoRouter);
