import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { MAX_LOGS_BYTES } from "@/src/modules/logs/types";
import { logsRouter } from "@/src/modules/logs/routes";
import { buildTestApp } from "@/src/shared/testing/app";

let dataDir: string;
let tempDirs: string[];

beforeEach(() => {
  tempDirs = [];
  delete process.env.LOGS_DATA_DIR;
  dataDir = mkdtempSync(path.join(tmpdir(), "logs-route-"));
  tempDirs.push(dataDir);
  process.env.LOGS_DATA_DIR = dataDir;
});

afterEach(() => {
  delete process.env.LOGS_DATA_DIR;
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
  tempDirs = [];
});

function app() {
  return buildTestApp([["/api/logs", logsRouter]]);
}

describe("POST /api/logs", () => {
  it("stores a valid batch and returns 200 { stored, dropped }", async () => {
    const response = await request(app())
      .post("/api/logs")
      .send([
        { app: "a", type: "info", message: "hello" },
        { app: "b", type: "error", message: "boom", content: { code: 500 } },
      ]);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ stored: 2, dropped: 0 });
  });

  it("rejects a missing app with 400", async () => {
    const response = await request(app())
      .post("/api/logs")
      .send([{ type: "info", message: "hi" }]);

    expect(response.status).toBe(400);
  });

  it("rejects an unknown type with 400", async () => {
    const response = await request(app())
      .post("/api/logs")
      .send([{ app: "a", type: "trace", message: "hi" }]);

    expect(response.status).toBe(400);
  });

  it("rejects an empty batch with 400", async () => {
    const response = await request(app()).post("/api/logs").send([]);

    expect(response.status).toBe(400);
  });

  it("rejects malformed JSON with 400", async () => {
    const response = await request(app())
      .post("/api/logs")
      .set("content-type", "application/json")
      .send("{ not json");

    expect(response.status).toBe(400);
  });

  it("rejects a batch exceeding the byte cap with 413", async () => {
    const big = Array.from({ length: 200 }, () => ({
      app: "a",
      type: "info",
      message: "x".repeat(10_000),
    }));
    expect(MAX_LOGS_BYTES).toBeLessThan(200 * 10_000);

    const response = await request(app()).post("/api/logs").send(big);

    expect(response.status).toBe(413);
  });
});

describe("GET /api/logs", () => {
  it("returns 200 with a bare array", async () => {
    const testApp = app();
    await request(testApp)
      .post("/api/logs")
      .send([{ app: "a", type: "info", message: "hello" }]);

    const response = await request(testApp).get("/api/logs");

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
    expect(response.body).toHaveLength(1);
  });

  it("returns an empty array when nothing is stored", async () => {
    const response = await request(app()).get("/api/logs");

    expect(response.body).toEqual([]);
  });

  it("returns entries newest-first by timestamp", async () => {
    const testApp = app();
    await request(testApp).post("/api/logs").send([
      { app: "a", type: "info", message: "older", timestamp: "2026-10-09T10:00:00.000Z" },
      { app: "a", type: "info", message: "newer", timestamp: "2026-10-09T12:00:00.000Z" },
    ]);

    const response = await request(testApp).get("/api/logs");
    const body = response.body as { message: string }[];

    expect(body.map((e) => e.message)).toEqual(["newer", "older"]);
  });

  it("filters by an inclusive date range", async () => {
    const testApp = app();
    await request(testApp).post("/api/logs").send([
      { app: "a", type: "info", message: "day-before", timestamp: "2026-10-08T23:59:59.999Z" },
      { app: "a", type: "info", message: "in-day", timestamp: "2026-10-09T12:00:00.000Z" },
      { app: "a", type: "info", message: "day-after", timestamp: "2026-10-10T00:00:00.000Z" },
    ]);

    const response = await request(testApp).get("/api/logs?from=2026-10-09&to=2026-10-09");
    const body = response.body as { message: string }[];

    expect(body.map((e) => e.message)).toEqual(["in-day"]);
  });

  it("filters by repeated type params (OR)", async () => {
    const testApp = app();
    await request(testApp).post("/api/logs").send([
      { app: "a", type: "error", message: "err" },
      { app: "a", type: "warn", message: "warn" },
      { app: "a", type: "info", message: "info" },
    ]);

    const response = await request(testApp).get("/api/logs?type=error&type=warn");
    const body = response.body as { message: string }[];

    expect(body.map((e) => e.message)).toEqual(["err", "warn"]);
  });

  it("searches message case-insensitively via q", async () => {
    const testApp = app();
    await request(testApp).post("/api/logs").send([
      { app: "a", type: "info", message: "Request TIMEOUT" },
      { app: "a", type: "info", message: "all good" },
    ]);

    const response = await request(testApp).get("/api/logs?q=timeout");
    const body = response.body as { message: string }[];

    expect(body.map((e) => e.message)).toEqual(["Request TIMEOUT"]);
  });

  it("combines filters with AND", async () => {
    const testApp = app();
    await request(testApp).post("/api/logs").send([
      { app: "a", type: "error", message: "boom: DB DOWN", timestamp: "2026-10-09T12:00:00.000Z" },
      { app: "a", type: "info", message: "boom: DB DOWN", timestamp: "2026-10-09T12:00:00.000Z" },
    ]);

    const response = await request(testApp).get(
      "/api/logs?from=2026-10-09&to=2026-10-09&type=error&q=boom",
    );
    const body = response.body as { message: string }[];

    expect(body.map((e) => e.message)).toEqual(["boom: DB DOWN"]);
  });

  it("rejects an invalid type with 400", async () => {
    const response = await request(app()).get("/api/logs?type=trace");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("BAD_REQUEST");
  });

  it("rejects an unparseable from with 400", async () => {
    const response = await request(app()).get("/api/logs?from=banana");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("BAD_REQUEST");
  });

  it("rejects from after to with 400", async () => {
    const response = await request(app()).get("/api/logs?from=2026-10-10&to=2026-10-09");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("BAD_REQUEST");
  });
});

describe("DELETE /api/logs", () => {
  it("clears logs and reports the count", async () => {
    const testApp = app();
    await request(testApp)
      .post("/api/logs")
      .send([
        { app: "a", type: "info", message: "one" },
        { app: "a", type: "info", message: "two" },
      ]);

    const response = await request(testApp).delete("/api/logs");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ cleared: 2 });
  });
});
