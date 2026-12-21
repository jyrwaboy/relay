import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "@/src/app";

let tempDirs: string[];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

beforeEach(() => {
  tempDirs = [];
  process.env.ECHO_REGISTRY_FILE = makeTempDir("echo-reg-");
  process.env.PAYLOAD_DATA_DIR = makeTempDir("echo-payload-");
  process.env.LOGS_DATA_DIR = makeTempDir("logs-");
  process.env.HOP_DATA_DIR = makeTempDir("hop-");
});

afterEach(() => {
  delete process.env.ECHO_REGISTRY_FILE;
  delete process.env.PAYLOAD_DATA_DIR;
  delete process.env.LOGS_DATA_DIR;
  delete process.env.HOP_DATA_DIR;
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

describe("createApp integration", () => {
  it("GET / returns service identity", async () => {
    const res = await request(createApp()).get("/");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok", name: "test-http" });
  });

  it("mounts health, logs, hop-targets, echo, and crypto", async () => {
    const app = createApp();
    const health = await request(app).get("/api/health");
    expect(health.status).toBe(200);
    expect(health.body.status).toBe("ok");

    const logs = await request(app).get("/api/logs");
    expect(logs.status).toBe(200);
    expect(logs.body).toEqual([]);

    const targets = await request(app).get("/api/hop-targets");
    expect(targets.status).toBe(200);
    expect(targets.body).toEqual([]);

    const echo = await request(app).get("/api/echo");
    expect(echo.status).toBe(200);
    expect(echo.body).toEqual({});

    const crypto = await request(app).post("/api/crypto/encrypt").send({});
    expect(crypto.status).toBe(400);
    expect(crypto.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("round-trips an echo registration and lookup", async () => {
    const app = createApp();
    const seeded = await request(app)
      .post("/api/echo")
      .send({ url: "/x", data: { ok: 1 }, status_code: 201 });
    expect(seeded.status).toBe(201);
    expect(seeded.body).toEqual({ ok: 1 });

    const lookedUp = await request(app).get("/api/echo/x");
    expect(lookedUp.status).toBe(201);
    expect(lookedUp.body).toEqual({ ok: 1 });
  });

  it("returns 404 NOT_FOUND for unknown routes", async () => {
    const res = await request(createApp()).get("/nope");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
    expect(res.body.success).toBe(false);
  });

  it("returns 400 INVALID_JSON for malformed JSON", async () => {
    const res = await request(createApp())
      .post("/api/echo")
      .set("content-type", "application/json")
      .send("{ not json");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_JSON");
    expect(res.body.success).toBe(false);
  });

  it("sets CORS header on API responses", async () => {
    const res = await request(createApp()).get("/api/health");
    expect(res.headers["access-control-allow-origin"]).toBe("*");
  });
});
