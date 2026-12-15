import { Router } from "express";
import { get } from "@/src/modules/health/controller";

/** Health module routes mounted at `/api/health`. */
export const healthRouter: Router = Router();
healthRouter.get("/", get);
