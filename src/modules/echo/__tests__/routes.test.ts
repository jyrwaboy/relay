import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Express } from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { echoRouter } from "@/src/modules/echo/routes";
import { MAX_CAPTURE_BYTES } from "@/src/modules/echo/service";
import { buildTestApp } from "@/src/shared/testing/app";

let registryDir: string;
let payloadDir: string;
let tempDirs: string[];
let app: Express;

beforeEach(() => {
  tempDirs = [];
  delete process.env.ECHO_REGISTRY_FILE;
  delete process.env.PAYLOAD_DATA_DIR;
  registryDir = mkdtempSync(path.join(tmpdir(), "echo-route-registry-"));
  payloadDir = mkdtempSync(path.join(tmpdir(), "echo-route-payload-"));
  tempDirs.push(registryDir, payloadDir);
  process.env.ECHO_REGISTRY_FILE = registryDir;
  process.env.PAYLOAD_DATA_DIR = payloadDir;
  app = buildTestApp([["/api/echo", echoRouter]]);
});

afterEach(() => {
  delete process.env.ECHO_REGISTRY_FILE;
  delete process.env.PAYLOAD_DATA_DIR;
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
  tempDirs = [];
});

/** Seeds the persisted registry directly, bypassing the endpoint under test. */
function seedRegistry(registry: Record<string, unknown>): void {
  writeFileSync(
    path.join(registryDir, "registry.json"),
    JSON.stringify(registry, null, 2),
    "utf8",
  );
}

/** Seeds the persisted payload store directly. */
function seedPayloads(registry: Record<string, unknown>): void {
  writeFileSync(
    path.join(payloadDir, "payload.json"),
    JSON.stringify(registry, null, 2),
    "utf8",
  );
}

describe("POST /api/echo (seed a mock)", () => {
  it("echoes the submitted data at 200 by default", async () => {
    const response = await request(app).post("/api/echo").send({ data: { ok: true } });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
  });

  it("echoes at the submitted status_code", async () => {
    const response = await request(app)
      .post("/api/echo")
      .send({ data: { ok: true }, status_code: 201 });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ ok: true });
  });

  it("registers the entry under its normalized url", async () => {
    await request(app)
      .post("/api/echo")
      .send({ url: "/seed/", data: { ok: true }, status_code: 201 });

    const response = await request(app).get("/api/echo").expect(200);

    expect(response.body).toEqual({
      "/seed": { data: { ok: true }, status_code: 201 },
    });
  });

  it("registers the fallback entry when url is omitted", async () => {
    await request(app).post("/api/echo").send({ data: { fallback: true } });

    const response = await request(app).get("/api/echo").expect(200);

    expect(response.body).toEqual({ "*": { data: { fallback: true } } });
  });

  it("rejects a body without data as 400", async () => {
    const response = await request(app).post("/api/echo").send({ url: "/seed" });

    expect(response.status).toBe(400);
  });

  it("rejects malformed JSON with 400", async () => {
    const response = await request(app)
      .post("/api/echo")
      .set("Content-Type", "application/json")
      .send("{ not json");

    expect(response.status).toBe(400);
  });

  it("rejects a body exceeding the byte cap with 413", async () => {
    const big = "x".repeat(MAX_CAPTURE_BYTES);

    const response = await request(app).post("/api/echo").send({ data: big });

    expect(response.status).toBe(413);
  });
});

describe("GET /api/echo", () => {
  it("returns an empty registry when nothing was seeded", async () => {
    const response = await request(app).get("/api/echo").expect(200);

    expect(response.body).toEqual({});
  });

  it("returns a JSON content type", async () => {
    const response = await request(app).get("/api/echo").expect(200);

    expect(response.headers["content-type"]).toContain("application/json");
  });
});

describe("DELETE /api/echo (clear registry)", () => {
  it("reports how many mocks were removed and empties the registry", async () => {
    seedRegistry({
      "/seed": { data: { ok: true } },
      "/other": { data: { ok: false } },
    });

    const response = await request(app).delete("/api/echo").expect(200);

    expect(response.body).toEqual({ cleared: 2 });
    expect((await request(app).get("/api/echo").expect(200)).body).toEqual({});
  });

  it("is idempotent, reporting zero on a repeat clear", async () => {
    const first = await request(app).delete("/api/echo").expect(200);
    const second = await request(app).delete("/api/echo").expect(200);

    expect(first.body).toEqual({ cleared: 0 });
    expect(second.body).toEqual({ cleared: 0 });
  });
});

describe("ALL /api/echo/*slug (lookup)", () => {
  it("returns the exact match with its status and data", async () => {
    await request(app)
      .post("/api/echo")
      .send({ url: "/articles/1", data: { id: 1 }, status_code: 201 });

    const response = await request(app).get("/api/echo/articles/1").expect(201);

    expect(response.body).toEqual({ id: 1 });
  });

  it("normalizes the request path before matching", async () => {
    await request(app)
      .post("/api/echo")
      .send({ url: "/articles/1", data: { id: 1 } });

    const response = await request(app).get("/api/echo/articles/1/").expect(200);

    expect(response.body).toEqual({ id: 1 });
  });

  it("falls back to the default entry on an unknown path", async () => {
    await request(app)
      .post("/api/echo")
      .send({ data: { fallback: true }, status_code: 202 });

    const response = await request(app).get("/api/echo/unknown").expect(202);

    expect(response.body).toEqual({ fallback: true });
  });

  it("returns 404 for an unknown path without a fallback", async () => {
    const response = await request(app).get("/api/echo/unknown").expect(404);

    expect(response.body.message).toBe('No mock registered for "/unknown"');
  });

  it("sends every HTTP method through the wildcard lookup", async () => {
    await request(app)
      .post("/api/echo")
      .send({ url: "/any", data: { method: "any" } });

    for (const method of ["get", "post", "put", "patch", "delete"] as const) {
      const response = await request(app)[method]("/api/echo/any").expect(200);
      expect(response.body).toEqual({ method: "any" });
    }
  });
});

describe("GET /api/echo/payload", () => {
  it("responds with 200 and a JSON content type", async () => {
    const response = await request(app).get("/api/echo/payload").expect(200);

    expect(response.headers["content-type"]).toContain("application/json");
  });

  it("returns a bare record keyed by path, not a wrapping envelope", async () => {
    seedPayloads({ "/facial_registration": { status: "ok" } });

    const response = await request(app).get("/api/echo/payload").expect(200);

    expect(Object.keys(response.body).sort()).toEqual(["/facial_registration"]);
    expect(response.body["/facial_registration"]).toEqual({ status: "ok" });
  });

  it("returns an empty object when no store file exists", async () => {
    const response = await request(app).get("/api/echo/payload").expect(200);

    expect(response.body).toEqual({});
  });

  it("returns stored values with their structure intact", async () => {
    const payload = {
      result: {
        registration_id: "reg_123",
        confidence: 0.98,
        tags: ["frontal", "smiling"],
      },
      captured_at: "2026-09-28T12:00:00.000Z",
    };
    seedPayloads({ "/facial_registration": payload });

    const response = await request(app).get("/api/echo/payload").expect(200);

    expect(response.body).toEqual({ "/facial_registration": payload });
  });

  it("captures a ?write=true body under the normalized request path", async () => {
    await request(app)
      .post("/api/echo")
      .send({ url: "/facial_registration", data: { ok: true } });

    await request(app)
      .post("/api/echo/facial_registration?write=true")
      .send({ status: "ok" })
      .expect(200);

    const response = await request(app).get("/api/echo/payload").expect(200);

    expect(response.body).toEqual({ "/facial_registration": { status: "ok" } });
  });
});

describe("DELETE /api/echo/payload", () => {
  it("responds with 200 and exposes no fields beyond cleared", async () => {
    const response = await request(app).delete("/api/echo/payload").expect(200);

    expect(response.headers["content-type"]).toContain("application/json");
    expect(Object.keys(response.body).sort()).toEqual(["cleared"]);
  });

  it("reports the number of payloads that existed before the clear", async () => {
    seedPayloads({
      "/facial_registration": { status: "ok" },
      "/face_verify": { status: "ok" },
      "/liveness": { status: "ok" },
    });

    const response = await request(app).delete("/api/echo/payload").expect(200);

    expect(response.body.cleared).toBe(3);
  });

  it("leaves the store empty", async () => {
    seedPayloads({
      "/facial_registration": { status: "ok" },
      "/face_verify": { status: "ok" },
    });

    await request(app).delete("/api/echo/payload").expect(200);

    const response = await request(app).get("/api/echo/payload").expect(200);
    expect(response.body).toEqual({});
  });

  it("is idempotent, reporting zero on a repeat clear", async () => {
    seedPayloads({ "/facial_registration": { status: "ok" } });
    await request(app).delete("/api/echo/payload").expect(200);

    const response = await request(app).delete("/api/echo/payload").expect(200);

    expect(response.body.cleared).toBe(0);
  });

  it("clears zero payloads when no store file exists", async () => {
    const response = await request(app).delete("/api/echo/payload").expect(200);

    expect(response.body.cleared).toBe(0);
  });
});
