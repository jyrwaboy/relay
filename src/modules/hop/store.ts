/**
 * @file Persistent store for the hop alias → base-URL registry.
 */

import path from "node:path";

import type { HopRegistry, HopTarget } from "@/src/modules/hop/types";
import {
  deleteJson,
  enqueueWrite,
  readJson,
  writeJson,
} from "@/src/shared/lib/storage/json-store";

/** File name of the local registry document. */
const REGISTRY_FILE = "registry.json";

/** Object key of the registry document inside the Supabase storage bucket. */
const REGISTRY_OBJECT_KEY = "hop/registry.json";

/**
 * Resolves the local JSON file that persists the proxy registry.
 *
 * Honors `HOP_DATA_DIR` when set; otherwise defaults to
 * `data/hop/registry.json` under the current working directory. Resolved on
 * every call — never cached at module scope — so a fresh server session can
 * repoint it through the environment after this module is imported.
 *
 * @returns Absolute path of the registry JSON file.
 */
export function registryFilePath(): string {
  const dataDir = process.env.HOP_DATA_DIR;
  if (dataDir) {
    // Env-overridable, so opt out of Turbopack's whole-project trace analysis.
    return path.join(/*turbopackIgnore: true*/ dataDir, REGISTRY_FILE);
  }
  return path.join(process.cwd(), "data", "hop", REGISTRY_FILE);
}

/**
 * Reads and parses the registry from S3 or the local file.
 *
 * A missing document yields `{}`. Unparseable JSON logs a warning and also
 * yields `{}` so a corrupt file cannot take the proxy down; a document that is
 * valid JSON but not an object likewise yields `{}`. Configuration and I/O
 * errors propagate.
 *
 * @returns The parsed registry, or `{}` when absent, corrupt, or non-object.
 */
async function loadRegistry(): Promise<HopRegistry> {
  const filePath = registryFilePath();
  let parsed: unknown;

  try {
    parsed = await readJson<unknown>(filePath, REGISTRY_OBJECT_KEY);
  } catch (error) {
    if (error instanceof SyntaxError) {
      console.warn(`[hop] Ignoring corrupt registry file at ${filePath}`);
      return {};
    }
    throw error;
  }

  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    return parsed as HopRegistry;
  }
  return {};
}

/**
 * Returns the base URL registered for an alias, or `undefined` when none is.
 *
 * Reads through to storage on every call, so targets registered by another
 * request (or another instance) are visible immediately.
 *
 * @param alias - Registry key from the request path, e.g. `mock`.
 * @returns The destination base URL, or `undefined` when unregistered.
 */
export async function getTarget(alias: string): Promise<string | undefined> {
  return (await loadRegistry())[alias];
}

/**
 * Lists every registered target as `{ alias, baseUrl }` pairs.
 *
 * @returns A fresh array read from persistent storage; `[]` when empty.
 */
export async function listTargets(): Promise<HopTarget[]> {
  const registry = await loadRegistry();
  return Object.entries(registry).map(([alias, baseUrl]) => ({
    alias,
    baseUrl,
  }));
}

/**
 * Registers (or replaces) the base URL for an alias and persists the registry.
 *
 * Last write per alias wins. Concurrent calls in this process are serialized by
 * `enqueueWrite`, so each read-modify-write cycle observes its predecessor's
 * result. Writes go to Supabase S3 in production when configured, and to the
 * local JSON file otherwise.
 *
 * @param alias - Registry key, already validated against the alias pattern.
 * @param baseUrl - Absolute `http(s)` base URL, already validated.
 */
export async function setTarget(alias: string, baseUrl: string): Promise<void> {
  const filePath = registryFilePath();

  await enqueueWrite(async () => {
    const registry = await loadRegistry();
    registry[alias] = baseUrl;
    await writeJson(filePath, REGISTRY_OBJECT_KEY, registry);
  });
}

/**
 * Removes an alias from the registry and persists the result.
 *
 * Idempotent: removing an absent alias returns `false` and writes nothing.
 *
 * @param alias - Registry key to delete.
 * @returns `true` when an entry existed and was removed, `false` otherwise.
 */
export async function removeTarget(alias: string): Promise<boolean> {
  const filePath = registryFilePath();

  return enqueueWrite(async () => {
    const registry = await loadRegistry();
    if (!(alias in registry)) return false;
    delete registry[alias];
    await writeJson(filePath, REGISTRY_OBJECT_KEY, registry);
    return true;
  });
}

/**
 * Deletes the whole registry document.
 *
 * Not wired to a route; kept for operator use and future reset endpoints.
 * Deleting an absent document is not an error.
 */
export async function clearTargets(): Promise<void> {
  await enqueueWrite(async () => {
    await deleteJson(registryFilePath(), REGISTRY_OBJECT_KEY);
  });
}
