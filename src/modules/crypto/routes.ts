import { Router } from "express";

import { validateBody } from "@/src/shared/middleware/validate";
import { CryptoBodySchema } from "@/src/modules/crypto/schema";
import { decryptHandler, encryptHandler } from "@/src/modules/crypto/controller";

/** Crypto module routes mounted at `/api/crypto`. */
export const cryptoRouter: Router = Router();

cryptoRouter.post("/encrypt", validateBody(CryptoBodySchema), encryptHandler);
cryptoRouter.post("/decrypt", validateBody(CryptoBodySchema), decryptHandler);
