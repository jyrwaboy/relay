/**
 * @file Types for the hop alias reverse-proxy registry.
 */

/**
 * One alias → destination mapping, as returned by `GET /api/hop-targets`.
 *
 * @example
 * ```ts
 * { alias: "mock", baseUrl: "https://mock.example.com" }
 * ```
 */
export type HopTarget = {
  /** Path segment after `/api/hop/`, e.g. `mock` in `/api/hop/mock/users`. */
  alias: string;
  /** Absolute `http(s)` base URL requests for this alias are forwarded to. */
  baseUrl: string;
};

/**
 * The persisted registry document: alias → base URL.
 *
 * Stored flat (not as `HopTarget[]`) so lookup is O(1) and the JSON file stays
 * readable. `listTargets` maps it to the API's array shape.
 */
export type HopRegistry = Record<string, string>;
