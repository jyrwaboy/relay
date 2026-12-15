import http from "node:http";
import type { AddressInfo } from "node:net";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";

import { buildTestApp } from "@/src/shared/testing/app";
import { hopRouter, hopTargetsRouter } from "@/src/modules/hop/routes";

type UpstreamHit = {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
  body: string;
};

function startUpstream() {
  const hits: UpstreamHit[] = [];
  const server = http.createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const body = Buffer.concat(chunks).toString("utf8");
    hits.push({
      method: req.method ?? "",
      url: req.url ?? "",
      headers: req.headers,
      body,
    });

    if (req.url === "/boom") {
      res.statusCode = 500;
      res.setHeader("content-type", "text/plain");
      res.setHeader("x-up", "1");
      res.end("upstream-error");
      return;
    }
    if (req.url === "/cookies") {
      res.statusCode = 200;
      res.setHeader("set-cookie", ["a=1; Path=/", "b=2; Path=/"]);
      res.end("ok");
      return;
    }

    res.statusCode = 200;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ method: req.method, url: req.url, body }));
  });

  return new Promise<{ server: http.Server; port: number; hits: UpstreamHit[] }>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as AddressInfo;
      resolve({ server, port: addr.port, hits });
    });
  });
}

describe("hop routes", () => {
  let upstream: Awaited<ReturnType<typeof startUpstream>>;
  let prevDir: string | undefined;
  let dataDir: string;

  beforeAll(async () => {
    upstream = await startUpstream();
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => upstream.server.close(() => resolve()));
  });

  beforeEach(async () => {
    const { mkdtemp } = await import("node:fs/promises");
    const os = await import("node:os");
    const path = await import("node:path");
    dataDir = await mkdtemp(path.join(os.tmpdir(), "hop-routes-"));
    prevDir = process.env.HOP_DATA_DIR;
    process.env.HOP_DATA_DIR = dataDir;
    upstream.hits.length = 0;
  });

  afterEach(async () => {
    if (prevDir === undefined) delete process.env.HOP_DATA_DIR;
    else process.env.HOP_DATA_DIR = prevDir;
    const { rm } = await import("node:fs/promises");
    await rm(dataDir, { recursive: true, force: true });
  });

  function app() {
    return buildTestApp([
      ["/api/hop-targets", hopTargetsRouter],
      ["/api/hop", hopRouter],
    ]);
  }

  it("registers, lists, forwards, and deletes a target", async () => {
    const a = app();
    const baseUrl = `http://127.0.0.1:${upstream.port}`;

    const createRes = await request(a)
      .post("/api/hop-targets")
      .send({ alias: "mock", baseUrl });
    expect(createRes.status).toBe(200);
    expect(createRes.body).toEqual({ alias: "mock", baseUrl });

    const listRes = await request(a).get("/api/hop-targets");
    expect(listRes.status).toBe(200);
    expect(listRes.body).toEqual([{ alias: "mock", baseUrl }]);

    const proxied = await request(a)
      .get("/api/hop/mock/echo/hello?q=1")
      .set("x-custom", "yes");
    expect(proxied.status).toBe(200);
    expect(proxied.body.method).toBe("GET");
    expect(proxied.body.url).toBe("/echo/hello?q=1");

    const hit = upstream.hits.find((h) => h.url === "/echo/hello?q=1");
    expect(hit?.headers["x-custom"]).toBe("yes");
    // host must be upstream host, not client host
    expect(hit?.headers["host"]).toBe(`127.0.0.1:${upstream.port}`);

    const del = await request(a).delete("/api/hop-targets/mock");
    expect(del.status).toBe(200);
    expect(del.body).toEqual({ removed: true });

    const del2 = await request(a).delete("/api/hop-targets/mock");
    expect(del2.body).toEqual({ removed: false });
  });

  it("returns 404 NOT_FOUND for unknown alias", async () => {
    const res = await request(app()).get("/api/hop/nope/thing");
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("rejects invalid target body with 400", async () => {
    const res = await request(app())
      .post("/api/hop-targets")
      .send({ alias: "bad alias!", baseUrl: "ftp://nope" });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it("OPTIONS returns 204", async () => {
    const res = await request(app()).options("/api/hop/mock/anything");
    expect(res.status).toBe(204);
  });

  it("proxies POST body and preserves upstream status", async () => {
    const a = app();
    const baseUrl = `http://127.0.0.1:${upstream.port}`;
    await request(a).post("/api/hop-targets").send({ alias: "mock", baseUrl });

    const res = await request(a)
      .post("/api/hop/mock/boom")
      .send({ hi: "there" })
      .set("content-type", "application/json");
    expect(res.status).toBe(500);
    expect(res.text).toBe("upstream-error");
    expect(res.headers["x-up"]).toBe("1");
  });

  it("forwards multiple set-cookie headers", async () => {
    const a = app();
    const baseUrl = `http://127.0.0.1:${upstream.port}`;
    await request(a).post("/api/hop-targets").send({ alias: "mock", baseUrl });

    const res = await request(a).get("/api/hop/mock/cookies");
    expect(res.status).toBe(200);
    const setCookie = res.headers["set-cookie"];
    expect(setCookie).toEqual(["a=1; Path=/", "b=2; Path=/"]);
  });
});
