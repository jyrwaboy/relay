import { Router } from "express";

import { cryptoRouter } from "@/src/modules/crypto";
import { echoRouter } from "@/src/modules/echo";
import { healthRouter } from "@/src/modules/health";
import { hopTargetsRouter } from "@/src/modules/hop";
import { logsRouter } from "@/src/modules/logs";
import staticRouter from "./modules/static/route";

export const routes = Router();

routes.use("/", staticRouter);
routes.use("/health", healthRouter);
routes.use("/logs", logsRouter);
routes.use("/hop-targets", hopTargetsRouter);
routes.use("/echo", echoRouter);
routes.use("/crypto", cryptoRouter);
