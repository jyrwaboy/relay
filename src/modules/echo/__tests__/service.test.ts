import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { NotFoundError, PayloadTooLargeError } from "@/src/shared/errors/http-errors";
import { DEFAULT_ENTRY_KEY, getAllEntries, getEntry } from "@/src/modules/echo/store";
import {
  MAX_CAPTURE_BYTES,
  clear,
  list,
  lookup,
  normalizeUrl,
  register,
} from "@/src/modules/echo/service";

let dataDir: string;
let tempDirs: string[];

beforeEach(() => {
  tempDirs = [];
  delete process.env.ECHO_REGISTRY_FILE;
  dataDir = mkdtempSync(path.join(tmpdir(), "echo-service-"));
  tempDirs.push(dataDir);
  process.env.ECHO_REGISTRY_FILE = dataDir;
});

afterEach(() => {
  delete process.env.ECHO_REGISTRY_FILE;
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
  tempDirs = [];
});

describe("normalizeUrl", () => {
  it("trims surrounding whitespace", () => {
    expect(normalizeUrl("  articles/1  ")).toBe("/articles/1");
  });

  it("adds a leading slash to a bare slug", () => {
    expect(normalizeUrl("articles/1")).toBe("/articles/1");
  });

  it("strips trailing slashes", () => {
    expect(normalizeUrl("/articles/1///")).toBe("/articles/1");
  });

  it("maps empty and slash-only input to the root key", () => {
    expect(normalizeUrl("")).toBe("/");
    expect(normalizeUrl("   ")).toBe("/");
    expect(normalizeUrl("/")).toBe("/");
  });
});

describe("register", () => {
  it("echoes data at 200 by default and does not echo the url", async () => {
    const reply = await register({ url: "/articles/1", data: { ok: true } });

    expect(reply).toEqual({ status: 200, body: { ok: true } });
  });

  it("echoes at the submitted status_code", async () => {
    const reply = await register({ data: { ok: true }, status_code: 201 });

    expect(reply).toEqual({ status: 201, body: { ok: true } });
  });

  it("updates the registry under the normalized url", async () => {
    await register({ url: "/seed/", data: { ok: true }, status_code: 201 });

    expect(await getAllEntries()).toEqual({
      "/seed": { data: { ok: true }, status_code: 201 },
    });
    expect(await getEntry("/seed")).toEqual({ data: { ok: true }, status_code: 201 });
  });

  it("stores a fallback entry when url is omitted", async () => {
    await register({ data: { fallback: true } });

    expect(await getEntry(DEFAULT_ENTRY_KEY)).toEqual({ data: { fallback: true } });
  });

  it("rejects a body exceeding MAX_CAPTURE_BYTES", async () => {
    const big = "x".repeat(MAX_CAPTURE_BYTES);

    await expect(register({ data: big })).rejects.toBeInstanceOf(
      PayloadTooLargeError,
    );
    expect(await getAllEntries()).toEqual({});
  });
});

describe("lookup", () => {
  it("returns { status, body } for an exact match", async () => {
    await register({ url: "/articles/1", data: { id: 1 }, status_code: 201 });

    expect(await lookup(["articles", "1"])).toEqual({
      status: 201,
      body: { id: 1 },
    });
  });

  it("falls back to the default entry when no exact match exists", async () => {
    await register({ data: { fallback: true }, status_code: 202 });

    expect(await lookup(["unknown"])).toEqual({
      status: 202,
      body: { fallback: true },
    });
  });

  it("throws NotFoundError for an unknown url without a fallback", async () => {
    await expect(lookup(["unknown"])).rejects.toBeInstanceOf(NotFoundError);
    await expect(lookup(["unknown"])).rejects.toThrow(
      'No mock registered for "/unknown"',
    );
  });
});

describe("list / clear", () => {
  it("lists all registered entries", async () => {
    await register({ url: "/a", data: 1 });
    await register({ url: "/b", data: 2 });

    expect(await list()).toEqual({
      "/a": { data: 1 },
      "/b": { data: 2 },
    });
  });

  it("reports the number of entries cleared and empties the registry", async () => {
    await register({ url: "/a", data: 1 });
    await register({ url: "/b", data: 2 });

    expect(await clear()).toEqual({ cleared: 2 });
    expect(await getAllEntries()).toEqual({});
  });

  it("is idempotent, clearing zero on a repeat call", async () => {
    expect(await clear()).toEqual({ cleared: 0 });
    expect(await clear()).toEqual({ cleared: 0 });
  });
});
