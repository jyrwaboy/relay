import { describe, expect, it } from "vitest";
import request from "supertest";
import { buildTestApp } from "@/src/shared/testing/app";
import { healthRouter } from "@/src/modules/health/routes";

describe("GET /api/health", () => {
  it("returns 200 with json content-type", async () => {
    const app = buildTestApp([["/api/health", healthRouter]]);

    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/application\/json/);
  });

  it("returns body with status ok, numeric uptime >= 0, and ISO timestamp", async () => {
    const app = buildTestApp([["/api/health", healthRouter]]);

    const res = await request(app).get("/api/health");
    const body = res.body as { status: string; uptime: number; timestamp: string };

    expect(body.status).toBe("ok");
    expect(typeof body.uptime).toBe("number");
    expect(body.uptime).toBeGreaterThanOrEqual(0);
    expect(body.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
  });

  it("returns only status, timestamp, and uptime keys", async () => {
    const app = buildTestApp([["/api/health", healthRouter]]);

    const res = await request(app).get("/api/health");

    expect(Object.keys(res.body).sort()).toEqual(["status", "timestamp", "uptime"]);
  });
});
