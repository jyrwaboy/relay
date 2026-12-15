import { forward } from "@/src/features/hop/services/proxy";
import { handleErrors } from "@/src/shared/errors/handle-errors";

/** Route context for the catch-all: the alias plus the forwarded path segments. */
type HopContext = { params: Promise<{ alias: string; path?: string[] }> };

/** Path prefix the proxy is mounted at; stripped before forwarding. */
const HOP_PREFIX = "/api/hop/";

const hopHandler = handleErrors<HopContext>(async (request, context) => {
  const { alias } = await context.params;
  const remainder = request.nextUrl.pathname.slice(
    `${HOP_PREFIX}${alias}`.length,
  );
  return forward(request, alias, remainder);
});

/**
 * Forwards `GET /api/hop/<alias>/<rest>` to the alias's registered base URL.
 *
 * The path after the alias and the query string are appended to the base URL,
 * so `/api/hop/mock/api/users?page=2` reaches
 * `<baseUrl>/api/users?page=2`. Returns the upstream status, headers, and body
 * unchanged. An unregistered alias returns `404`; an unreachable upstream
 * returns `502`.
 */
export const GET = hopHandler;

/** Forwards `POST`, streaming the request body upstream without buffering. */
export const POST = hopHandler;

/** Forwards `PUT`, streaming the request body upstream without buffering. */
export const PUT = hopHandler;

/** Forwards `PATCH`, streaming the request body upstream without buffering. */
export const PATCH = hopHandler;

/** Forwards `DELETE`; a request body, when present, is streamed upstream. */
export const DELETE = hopHandler;

/** Forwards `HEAD`; the upstream status and headers are returned with no body. */
export const HEAD = hopHandler;

/**
 * Answers CORS preflight locally instead of proxying it.
 *
 * `next.config.ts` already supplies `Access-Control-Allow-*` for every
 * `/api/:path*` response, so a `204` here is a complete preflight answer. Not
 * forwarding `OPTIONS` also avoids upstreams that reject the method with `405`.
 *
 * @returns An empty `204` response.
 */
export function OPTIONS(): Response {
  return new Response(null, { status: 204 });
}
