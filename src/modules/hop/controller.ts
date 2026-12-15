/**
 * @file Express handlers for the hop alias proxy and its target registry.
 */

import type { IncomingHttpHeaders } from "node:http";
import { Readable } from "node:stream";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import type { RequestHandler } from "express";

import { validatedBody } from "@/src/shared/middleware/validate";
import type { HopTargetBody } from "@/src/modules/hop/schema";
import { forward } from "@/src/modules/hop/service";
import { listTargets, removeTarget, setTarget } from "@/src/modules/hop/store";

/** Converts Node/Express request headers to a web Headers object. */
function toHeaders(raw: IncomingHttpHeaders): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const v of value) headers.append(key, v);
    } else {
      headers.set(key, value);
    }
  }
  return headers;
}

/** ALL /api/hop/:alias/{*path} — streams request upstream and response back. */
export const forwardRequest: RequestHandler = async (req, res) => {
  const { alias } = req.params as { alias: string; path?: string[] };
  const remainder = req.path.slice(alias.length + 1); // path after /:alias
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const host = req.get("host") ?? "localhost";
  const incoming = `${req.protocol}://${host}${req.originalUrl}`;

  const init: RequestInit & { duplex?: "half" } = {
    method: req.method,
    headers: toHeaders(req.headers),
  };
  if (hasBody) {
    init.body = Readable.toWeb(req) as unknown as BodyInit;
    init.duplex = "half";
  }

  const upstream = await forward(new Request(incoming, init), alias, remainder);
  res.status(upstream.status);
  if (upstream.statusText) res.statusMessage = upstream.statusText;
  upstream.headers.forEach((value, key) => {
    if (key.toLowerCase() !== "set-cookie") res.setHeader(key, value);
  });
  const getSetCookie = (
    upstream.headers as unknown as { getSetCookie?: () => string[] }
  ).getSetCookie;
  const cookies =
    typeof getSetCookie === "function"
      ? getSetCookie.call(upstream.headers)
      : [];
  if (cookies.length > 0) res.setHeader("set-cookie", cookies);
  if (!upstream.body) {
    res.end();
    return;
  }
  Readable.fromWeb(upstream.body as unknown as WebReadableStream).pipe(res);
};

/** GET /api/hop-targets — lists registered proxy targets. */
export const list: RequestHandler = async (_req, res) => {
  res.json(await listTargets());
};

/** POST /api/hop-targets — registers or replaces a proxy target. */
export const create: RequestHandler = async (_req, res) => {
  const body = validatedBody<HopTargetBody>(res);
  await setTarget(body.alias, body.baseUrl);
  res.json(body);
};

/** DELETE /api/hop-targets/:alias — removes a proxy target. */
export const remove: RequestHandler = async (req, res) => {
  const { alias } = req.params as { alias: string };
  res.json({ removed: await removeTarget(alias) });
};
