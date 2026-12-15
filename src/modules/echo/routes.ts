import { Router } from "express";

import { validateBody } from "@/src/shared/middleware/validate";
import { EchoBodySchema } from "@/src/modules/echo/schema";
import {
  clear,
  clearPayloadsHandler,
  list,
  listPayloads,
  lookup,
  register,
} from "@/src/modules/echo/controller";

/** Echo module routes mounted at `/api/echo`. */
export const echoRouter: Router = Router();

echoRouter.post("/", validateBody(EchoBodySchema), register);
echoRouter.get("/", list);
echoRouter.delete("/", clear);
echoRouter.get("/payload", listPayloads);
echoRouter.delete("/payload", clearPayloadsHandler);
echoRouter.all("/*slug", lookup); // no braces: matches /a/b but not bare /api/echo
