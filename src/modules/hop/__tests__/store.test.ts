import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { clearTargets, getTarget, listTargets, removeTarget, setTarget } from "@/src/modules/hop/store";

describe("hop store", () => {
  let dir: string;
  let prevDir: string | undefined;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "hop-store-"));
    prevDir = process.env.HOP_DATA_DIR;
    process.env.HOP_DATA_DIR = dir;
  });

  afterEach(async () => {
    if (prevDir === undefined) delete process.env.HOP_DATA_DIR;
    else process.env.HOP_DATA_DIR = prevDir;
    await rm(dir, { recursive: true, force: true });
  });

  it("returns undefined/empty when missing", async () => {
    expect(await getTarget("nope")).toBeUndefined();
    expect(await listTargets()).toEqual([]);
  });

  it("sets, lists, gets and removes targets", async () => {
    await setTarget("mock", "https://a.example.com");
    await setTarget("api", "https://b.example.com");

    expect(await getTarget("mock")).toBe("https://a.example.com");
    expect(await listTargets()).toEqual([
      { alias: "mock", baseUrl: "https://a.example.com" },
      { alias: "api", baseUrl: "https://b.example.com" },
    ]);

    expect(await removeTarget("mock")).toBe(true);
    expect(await getTarget("mock")).toBeUndefined();
    expect(await listTargets()).toEqual([{ alias: "api", baseUrl: "https://b.example.com" }]);
  });

  it("remove is idempotent and clear empties registry", async () => {
    expect(await removeTarget("missing")).toBe(false);
    await setTarget("x", "https://x.example.com");
    await clearTargets();
    expect(await listTargets()).toEqual([]);
  });
});
