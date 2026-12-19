/**
 * @file Persistent store for the hop alias → base-URL registry.
 */

import type { HopTarget } from "@/src/modules/hop/types";
import { prisma } from "@/src/shared/database/prisma/client";

/**
 * Returns the base URL registered for an alias, or `undefined` when none is.
 *
 * Reads straight from Postgres on every call.
 *
 * @param alias - Registry key from the request path, e.g. `mock`.
 * @returns The destination base URL, or `undefined` when unregistered.
 */
export async function getTarget(alias: string): Promise<string | undefined> {
  const row = await prisma.hopTarget.findUnique({ where: { alias } });
  return row?.baseUrl;
}

/**
 * Lists every registered target as `{ alias, baseUrl }` pairs in insertion
 * order.
 *
 * @returns A fresh array read from Postgres; `[]` when empty.
 */
export async function listTargets(): Promise<HopTarget[]> {
  const rows = await prisma.hopTarget.findMany({ orderBy: { id: "asc" } });
  return rows.map((row) => ({ alias: row.alias, baseUrl: row.baseUrl }));
}

/**
 * Registers (or replaces) the base URL for an alias.
 *
 * Upserts by alias so last write wins and the row keeps its original list
 * position when replaced.
 *
 * @param alias - Registry key, already validated against the alias pattern.
 * @param baseUrl - Absolute `http(s)` base URL, already validated.
 */
export async function setTarget(alias: string, baseUrl: string): Promise<void> {
  await prisma.hopTarget.upsert({
    where: { alias },
    create: { alias, baseUrl },
    update: { baseUrl },
  });
}

/**
 * Removes an alias from the registry.
 *
 * Idempotent: removing an absent alias returns `false` without writing.
 *
 * @param alias - Registry key to delete.
 * @returns `true` when a row existed and was removed, `false` otherwise.
 */
export async function removeTarget(alias: string): Promise<boolean> {
  const { count } = await prisma.hopTarget.deleteMany({ where: { alias } });
  return count > 0;
}

/**
 * Deletes every registered target. Not wired to a route; kept for operator use.
 * Deleting an empty registry is not an error.
 */
export async function clearTargets(): Promise<void> {
  await prisma.hopTarget.deleteMany();
}
