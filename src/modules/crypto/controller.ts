import type { RequestHandler } from "express";

import { validatedBody } from "@/src/shared/middleware/validate";
import type { CryptoBody } from "@/src/modules/crypto/schema";
import * as cryptoService from "@/src/modules/crypto/service";

/** POST /api/crypto/encrypt — encrypts data with the requested algorithm. */
export const encryptHandler: RequestHandler = (_req, res) => {
  const body = validatedBody<CryptoBody>(res);
  res.json({ algorithm: body.algorithm, result: cryptoService.encrypt(body) });
};

/** POST /api/crypto/decrypt — decrypts data with the requested algorithm. */
export const decryptHandler: RequestHandler = (_req, res) => {
  const body = validatedBody<CryptoBody>(res);
  res.json({ algorithm: body.algorithm, result: cryptoService.decrypt(body) });
};
