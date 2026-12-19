import { Prisma } from "@/src/shared/database/prisma/generated/client";
import type { PayloadRegistry } from "@/src/modules/echo/types";
import { prisma } from "@/src/shared/database/prisma/client";

/**
 * Route prefix stripped from captured payload keys so a request path and the
 * bare slug a client registered produce the same key.
 */
const ECHO_PREFIX = "/api/echo";

/**
 * Normalizes a captured request path into a payload registry key.
 *
 * Strips the `/api/echo` route prefix, ensures a leading `/`, and strips
 * trailing slashes so `"/facial_registration"` and `"/facial_registration/"`
 * are one key. An empty or slash-only input yields `/`.
 *
 * @param url - Raw request path or registered slug.
 * @returns The normalized payload key (e.g. `/facial_registration`).
 */
export function normalizePayloadKey(url: string): string {
  const trimmed = url.trim();
  const withoutPrefix = trimmed.startsWith(ECHO_PREFIX)
    ? trimmed.slice(ECHO_PREFIX.length)
    : trimmed;

  if (!withoutPrefix) {
    return "/";
  }
  const withSlash = withoutPrefix.startsWith("/")
    ? withoutPrefix
    : `/${withoutPrefix}`;

  return withSlash.replace(/\/+$/, "") || "/";
}

/** Converts an arbitrary JSON value to Prisma Json input, mapping null/undefined to JSON null. */
function toJsonData(
  value: unknown,
): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  return value === null || value === undefined
    ? Prisma.JsonNull
    : (value as Prisma.InputJsonValue);
}

/**
 * Upserts a captured payload under its normalized key.
 *
 * A repeat request to the same path replaces its payload; other keys are
 * untouched. A `null` value is stored as JSON null so reads distinguish it from
 * an absent key. Throws on database failure.
 *
 * @param value - The captured payload, stored verbatim.
 * @param url - Request path or slug to key the payload by. Defaults to `/`.
 */
export async function writePayload(
  value: unknown,
  url: string = "/",
): Promise<void> {
  const key = normalizePayloadKey(url);
  const data = toJsonData(value);

  await prisma.payload.upsert({
    where: { key },
    create: { key, data },
    update: { data },
  });
}

/**
 * Returns every captured payload keyed by its normalized request path.
 *
 * Reads straight from Postgres on each call. Returns `{}` when nothing is
 * stored. Throws on database failure.
 */
export async function readPayloads(): Promise<PayloadRegistry> {
  const rows = await prisma.payload.findMany();
  return Object.fromEntries(rows.map((row) => [row.key, row.data]));
}

/**
 * Returns the payload captured for a single key, or `undefined` when absent.
 *
 * The stored value is returned verbatim, so a captured `null` comes back as
 * `null`, distinguishable from an absent key (`undefined`). The key is
 * normalized before lookup.
 *
 * @param key - Request path or slug to look up.
 * @returns The stored payload, or `undefined` when absent.
 */
export async function getPayload(key: string): Promise<unknown | undefined> {
  const row = await prisma.payload.findUnique({
    where: { key: normalizePayloadKey(key) },
  });
  return row === null ? undefined : row.data;
}

/**
 * Removes a single captured payload.
 *
 * A missing key is a no-op returning `false`. The key is normalized before
 * deletion.
 *
 * @param key - Request path or slug to remove.
 * @returns `true` when a row existed and was removed, `false` otherwise.
 */
export async function deletePayload(key: string): Promise<boolean> {
  const { count } = await prisma.payload.deleteMany({
    where: { key: normalizePayloadKey(key) },
  });
  return count > 0;
}

/**
 * Clears every captured payload and returns how many rows existed before.
 *
 * Idempotent: clearing an empty store returns `0` without throwing. Count and
 * delete run in one transaction.
 *
 * @returns The number of payloads removed.
 */
export async function clearPayloads(): Promise<number> {
  const [cleared] = await prisma.$transaction([
    prisma.payload.count(),
    prisma.payload.deleteMany(),
  ]);
  return cleared;
}
