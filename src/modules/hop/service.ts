/**
 * @file Proxy forwarding for the hop alias reverse proxy.
 *
 * Uses standard Web `Request`/`Response` (not Next.js) so it runs under both
 * Next and the Express adapter. The controller builds a `Request` from the
 * incoming Express request and streams the returned `Response` back.
 */

import {
  BadGatewayError,
  NotFoundError,
} from "@/src/shared/errors/http-errors";
import { getTarget } from "@/src/modules/hop/store";

/** Abort an upstream request after this long, in milliseconds. */
export const UPSTREAM_TIMEOUT_MS = 30_000;

/** Headers that describe a single connection and must never be forwarded. */
const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "expect",
]);

/** Prefixes of Next.js internal headers that mean nothing to an upstream. */
const NEXT_INTERNAL_PREFIXES = ["x-middleware-", "x-invoke-", "x-nextjs-"];

/** Response headers invalidated by `fetch` auto-decompressing the body. */
const RESPONSE_DROP = [
  "connection",
  "keep-alive",
  "transfer-encoding",
  "upgrade",
  "content-encoding",
  "content-length",
];

/**
 * Reports whether a lower-cased header name must not be forwarded upstream.
 *
 * @param key - Lower-cased header name.
 * @returns `true` for hop-by-hop headers and Next.js internal headers.
 */
function isStripped(key: string): boolean {
  return (
    HOP_BY_HOP.has(key) ||
    key === "next-url" ||
    NEXT_INTERNAL_PREFIXES.some((prefix) => key.startsWith(prefix))
  );
}

/**
 * Builds the absolute upstream URL for a request.
 *
 * The remainder is resolved *relative* to the base URL, so a base carrying a
 * path prefix (`https://x.example.com/v1`) keeps it: `/a` becomes
 * `https://x.example.com/v1/a`. An empty remainder resolves to the base itself.
 * Percent-encoding already present in `pathname` is preserved because the value
 * comes from the raw request pathname, not from decoded route params.
 *
 * @param baseUrl - Registered base URL, with or without a trailing slash.
 * @param pathname - Path remainder after `/api/hop/<alias>`, e.g. `"/users/1"` or `""`.
 * @param search - Raw query string including the leading `?`, or `""`.
 * @returns The URL to fetch.
 * @example
 * ```ts
 * buildUpstreamUrl("https://x.example.com/v1", "/a", "?q=1");
 * // → https://x.example.com/v1/a?q=1
 * ```
 */
export function buildUpstreamUrl(
  baseUrl: string,
  pathname: string,
  search: string,
): URL {
  // Empty remainder resolves to the base itself (preserving its trailing slash).
  if (pathname === "" || pathname === "/") {
    const url = new URL(baseUrl);
    url.search = search;
    return url;
  }
  const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const url = new URL(`.${pathname}`, base);
  url.search = search;
  return url;
}

/**
 * Copies the client's headers into a fresh `Headers`, dropping the ones an
 * upstream must not receive.
 *
 * Dropped: hop-by-hop headers, Next.js internals, `host` (fetch sets it from
 * the target URL), `content-length` (the body is re-streamed and chunked), and
 * `accept-encoding` (so the upstream does not compress a body `fetch` would
 * then transparently decompress). `authorization`, `cookie`, and `content-type`
 * are kept.
 *
 * @param headers - Incoming request headers.
 * @returns A new `Headers` safe to send upstream.
 */
export function filterRequestHeaders(headers: Headers): Headers {
  const out = new Headers();

  headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (isStripped(lower)) return;
    if (lower === "host" || lower === "content-length" || lower === "accept-encoding") {
      return;
    }
    out.set(lower, value);
  });

  return out;
}

/**
 * Copies upstream response headers into a fresh `Headers`, dropping the ones
 * that are no longer true after `fetch` handled the transfer.
 *
 * `content-encoding` and `content-length` are removed because `fetch`
 * decompresses the body, so the original values describe bytes the client will
 * never receive — forwarding them truncates or breaks the response. Multiple
 * `set-cookie` values are preserved as separate entries.
 *
 * @param headers - Upstream response headers.
 * @returns A new `Headers` safe to return to the client.
 */
export function filterResponseHeaders(headers: Headers): Headers {
  const out = new Headers(headers);
  for (const key of RESPONSE_DROP) out.delete(key);
  return out;
}

/**
 * Forwards one request to the alias's registered base URL and returns the
 * upstream response.
 *
 * The body is streamed, never buffered, so large uploads and multipart forms
 * pass through with bounded memory. The response body is streamed back the same
 * way, which keeps binary payloads byte-exact. Redirects are **not** followed:
 * the 3xx and its `Location` are returned to the client as-is, which is what a
 * transparent proxy should do and prevents an upstream from steering the proxy
 * at a third host.
 *
 * @param request - Incoming request. Only `method`, `headers`, `body`, and `url`
 *   are read, so a plain `Request` works outside a Next request context.
 * @param alias - Registry key from the path, e.g. `mock`.
 * @param pathname - Path remainder after `/api/hop/<alias>`.
 * @returns The upstream response, streamed.
 * @throws NotFoundError when the alias is not registered (404).
 * @throws BadGatewayError when the upstream is unreachable, times out, or the
 *   request cannot be sent (502).
 */
export async function forward(
  request: Request,
  alias: string,
  pathname: string,
): Promise<Response> {
  const baseUrl = await getTarget(alias);
  if (!baseUrl) {
    throw new NotFoundError(`Proxy target "${alias}"`);
  }

  const incoming = new URL(request.url);
  const url = buildUpstreamUrl(baseUrl, pathname, incoming.search);

  const headers = filterRequestHeaders(request.headers);
  headers.set("x-forwarded-for", request.headers.get("x-forwarded-for") ?? "unknown");
  headers.set(
    "x-forwarded-proto",
    request.headers.get("x-forwarded-proto") ?? incoming.protocol.replace(":", ""),
  );
  headers.set("x-forwarded-host", request.headers.get("host") ?? incoming.host);

  const hasBody = request.method !== "GET" && request.method !== "HEAD";

  // shortcut: no destination host/IP filtering — any registered target is
  // allowed, per an explicit product decision. Add an allowlist or private-range
  // check here before fetch when the registry API is reachable by non-operators.
  let upstream: Response;
  try {
    upstream = await fetch(url, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      redirect: "manual",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      // Node's fetch requires this when the body is a stream. Not in the DOM
      // typings, so the cast keeps it honest instead of a ts-expect-error.
      duplex: "half",
    } as RequestInit & { duplex: "half" });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unknown error";
    throw new BadGatewayError(`Upstream ${url.host} unreachable: ${reason}`);
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: filterResponseHeaders(upstream.headers),
  });
}
