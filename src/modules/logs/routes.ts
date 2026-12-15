import { Router } from "express";
import { validateBody } from "@/src/shared/middleware/validate";
import { LogsBodySchema } from "@/src/modules/logs/schema";
import { clear, create, list } from "@/src/modules/logs/controller";

/** Logs module routes mounted at `/api/logs`. */
export const logsRouter: Router = Router();
logsRouter.post("/", validateBody(LogsBodySchema), create);
logsRouter.get("/", list);
logsRouter.delete("/", clear);
