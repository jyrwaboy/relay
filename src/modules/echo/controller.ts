import type { RequestHandler } from "express";

import { InvalidJsonError } from "@/src/shared/errors/http-errors";
import { validatedBody } from "@/src/shared/middleware/validate";
import type { EchoBody } from "@/src/modules/echo/schema";
import * as echoService from "@/src/modules/echo/service";
import { clearPayloads, readPayloads, writePayload } from "@/src/modules/echo/payload.service";

/** POST /api/echo — registers a mock and echoes its data. */
export const register: RequestHandler = async (_req, res) => {
  const reply = await echoService.register(validatedBody<EchoBody>(res));
  res.status(reply.status).json(reply.body);
};

/** GET /api/echo — lists all registered mock entries. */
export const list: RequestHandler = async (_req, res) => {
  res.json(await echoService.list());
};

/** DELETE /api/echo — clears the registry. */
export const clear: RequestHandler = async (_req, res) => {
  res.json(await echoService.clear());
};

/** ALL /api/echo/*slug — exact lookup, optional ?write=true payload capture. */
export const lookup: RequestHandler = async (req, res) => {
  const slug = (req.params.slug as string[] | undefined) ?? [];
  if (req.query.write === "true") {
    if (req.body === undefined) throw new InvalidJsonError();
    await writePayload(req.body, `${req.baseUrl}${req.path}`);
  }
  const reply = await echoService.lookup(slug);
  res.status(reply.status).json(reply.body);
};

/** GET /api/echo/payload — lists captured payloads. */
export const listPayloads: RequestHandler = async (_req, res) => {
  res.json(await readPayloads());
};

/** DELETE /api/echo/payload — clears captured payloads. */
export const clearPayloadsHandler: RequestHandler = async (_req, res) => {
  res.json({ cleared: await clearPayloads() });
};
