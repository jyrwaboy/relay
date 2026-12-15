/**
 * @file Zod schema for the hop proxy target registration body.
 */

import { z } from "zod";

/**
 * Allowed alias shape: 1–64 chars, alphanumeric plus `_` and `-`, must start
 * alphanumeric. Keeps the alias safe as a path segment and a JSON object key —
 * no slashes, dots, percent-escapes, or whitespace.
 */
const ALIAS_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

/**
 * Zod schema for a `POST /api/hop-targets` body.
 *
 * `alias` must match {@link ALIAS_PATTERN}. `baseUrl` must be an absolute
 * `http:`/`https:` URL with no query string or fragment — a base URL carrying
 * `?`/`#` cannot be joined with a request path meaningfully, so it is rejected
 * up front instead of silently producing a wrong upstream URL. Unknown keys are
 * stripped.
 */
export const HopTargetSchema = z.object({
  /** Registry key used in `/api/hop/<alias>/…`. */
  alias: z.string().regex(ALIAS_PATTERN, "Invalid alias"),
  /** Absolute destination base URL, e.g. `https://mock.example.com`. */
  baseUrl: z.url().refine((value) => {
    const url = new URL(value);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.search === "" &&
      url.hash === ""
    );
  }, "baseUrl must be an http(s) URL without query or hash"),
});

/** Inferred type of a valid `POST /api/hop-targets` body. */
export type HopTargetBody = z.infer<typeof HopTargetSchema>;
