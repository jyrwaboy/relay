import { Prisma } from "@/src/shared/database/prisma/generated/client";
import type { EchoEntry, EchoRegistry } from "@/src/modules/echo/types";
import { prisma } from "@/src/shared/database/prisma/client";

/**
 * Reserved registry key for the fallback entry registered without a `url`.
 *
 * Since every URL-derived key is normalized to start with `/`, the `"*"`
 * wildcard can never collide with a real path.
 */
export const DEFAULT_ENTRY_KEY = "*";

/** Maps a persisted row to the public entry shape. */
function toEntry(row: {
  data: Prisma.JsonValue;
  statusCode: number | null;
}): EchoEntry {
  return row.statusCode === null
    ? { data: row.data }
    : { data: row.data, status_code: row.statusCode };
}

/** Converts arbitrary entry data to Prisma Json input (null/undefined → JSON null). */
function toJsonData(
  data: unknown,
): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  return data === null || data === undefined
    ? Prisma.JsonNull
    : (data as Prisma.InputJsonValue);
}

/**
 * Returns the entry registered for a URL, or `undefined` when none exists.
 *
 * Reads straight from Postgres on every call.
 *
 * @param url - Normalized registry key (e.g. `/articles/1`).
 * @returns The stored entry, or `undefined` when none is registered.
 */
export async function getEntry(url: string): Promise<EchoEntry | undefined> {
  const row = await prisma.echoEntry.findUnique({ where: { key: url } });
  return row === null ? undefined : toEntry(row);
}

/**
 * Registers (or replaces) the entry for a URL and persists it.
 *
 * Upsert by key: last write per URL wins, and replacing an entry resets a
 * previously set `status_code` when the new entry omits it (`null` → default
 * 200 on lookup).
 *
 * @param url - Normalized registry key (e.g. `/articles/1`).
 * @param entry - The mock data and optional status code to store.
 */
export async function setEntry(url: string, entry: EchoEntry): Promise<void> {
  const data = toJsonData(entry.data);
  const statusCode = entry.status_code ?? null;

  await prisma.echoEntry.upsert({
    where: { key: url },
    create: { key: url, data, statusCode },
    update: { data, statusCode },
  });
}

/**
 * Returns all registered entries keyed by their normalized URL.
 *
 * @returns A fresh registry record read from Postgres; `{}` when empty.
 */
export async function getAllEntries(): Promise<EchoRegistry> {
  const rows = await prisma.echoEntry.findMany();
  return Object.fromEntries(rows.map((row) => [row.key, toEntry(row)]));
}

/**
 * Clears the registry. Deleting an empty registry is not an error.
 */
export async function resetStore(): Promise<void> {
  await prisma.echoEntry.deleteMany();
}
