import { describe, expect, it } from "vitest";

import {
  buildUpstreamUrl,
  filterRequestHeaders,
  filterResponseHeaders,
} from "@/src/modules/hop/service";

describe("buildUpstreamUrl", () => {
  it("joins base and path, preserving query", () => {
    const url = buildUpstreamUrl("https://x.example.com", "/a/b", "?q=1&x=2");
    expect(url.toString()).toBe("https://x.example.com/a/b?q=1&x=2");
  });

  it("preserves a base path prefix", () => {
    const url = buildUpstreamUrl("https://x.example.com/v1", "/a", "?q=1");
    expect(url.toString()).toBe("https://x.example.com/v1/a?q=1");
  });

  it("handles base with trailing slash and empty remainder", () => {
    const url = buildUpstreamUrl("https://x.example.com/v1/", "", "");
    expect(url.toString()).toBe("https://x.example.com/v1/");
  });

  it("handles empty remainder without trailing slash base", () => {
    const url = buildUpstreamUrl("https://x.example.com/v1", "", "");
    expect(url.toString()).toBe("https://x.example.com/v1");
  });
});

describe("filterRequestHeaders", () => {
  it("drops hop-by-hop, host, content-length, accept-encoding and next internals", () => {
    const headers = new Headers({
      "content-type": "application/json",
      authorization: "Bearer t",
      cookie: "a=1",
      host: "local.test",
      "content-length": "10",
      "accept-encoding": "gzip",
      connection: "keep-alive",
      "x-middleware-prefetch": "1",
      "x-nextjs-data": "1",
      "next-url": "/x",
    });
    const out = filterRequestHeaders(headers);
    expect(out.get("content-type")).toBe("application/json");
    expect(out.get("authorization")).toBe("Bearer t");
    expect(out.get("cookie")).toBe("a=1");
    expect(out.get("host")).toBeNull();
    expect(out.get("content-length")).toBeNull();
    expect(out.get("accept-encoding")).toBeNull();
    expect(out.get("connection")).toBeNull();
    expect(out.get("x-middleware-prefetch")).toBeNull();
    expect(out.get("x-nextjs-data")).toBeNull();
    expect(out.get("next-url")).toBeNull();
  });
});

describe("filterResponseHeaders", () => {
  it("drops transfer/encoding/length/connection and keeps others including set-cookie", () => {
    const headers = new Headers();
    headers.append("set-cookie", "a=1; Path=/");
    headers.append("set-cookie", "b=2; Path=/");
    headers.set("content-type", "application/json");
    headers.set("content-encoding", "gzip");
    headers.set("content-length", "99");
    headers.set("transfer-encoding", "chunked");
    headers.set("connection", "keep-alive");
    headers.set("x-custom", "ok");

    const out = filterResponseHeaders(headers);
    expect(out.get("content-type")).toBe("application/json");
    expect(out.get("x-custom")).toBe("ok");
    expect(out.get("content-encoding")).toBeNull();
    expect(out.get("content-length")).toBeNull();
    expect(out.get("transfer-encoding")).toBeNull();
    expect(out.get("connection")).toBeNull();

    const getSetCookie = (out as unknown as { getSetCookie?: () => string[] }).getSetCookie;
    const cookies = typeof getSetCookie === "function" ? getSetCookie.call(out) : [];
    expect(cookies).toEqual(["a=1; Path=/", "b=2; Path=/"]);
  });
});
