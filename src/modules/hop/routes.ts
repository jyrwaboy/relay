/**
 * @file Express routers for the hop alias proxy and its target registry.
 */

import { Router } from "express";

import { validateBody } from "@/src/shared/middleware/validate";
import { HopTargetSchema } from "@/src/modules/hop/schema";
import {
  create,
  forwardRequest,
  list,
  remove,
} from "@/src/modules/hop/controller";

/** Proxy-target management routes mounted at `/api/hop-targets`. */
export const hopTargetsRouter: Router = Router();
hopTargetsRouter.get("/", list);
hopTargetsRouter.post("/", validateBody(HopTargetSchema), create);
hopTargetsRouter.delete("/:alias", remove);

/** Alias reverse-proxy routes mounted at `/api/hop`. */
export const hopRouter: Router = Router();

hopRouter.options("/:alias/{*path}", (_req, res) => {
  res.sendStatus(204);
});

hopRouter.all("/:alias/{*path}", forwardRequest);
