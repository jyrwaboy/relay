import { generateKeyPairSync, randomBytes } from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { cryptoRouter } from "@/src/modules/crypto/routes";
import { buildTestApp } from "@/src/shared/testing/app";

const AES_KEY = Buffer.alloc(32, 7).toString("hex");
const FERNET_KEY = randomBytes(32).toString("base64url");
const { publicKey, privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

function app() {
  return buildTestApp([["/api/crypto", cryptoRouter]]);
}

describe("POST /api/crypto/encrypt + /decrypt", () => {
  it("round-trips aes-256-gcm", async () => {
    const enc = await request(app()).post("/api/crypto/encrypt").send({ algorithm: "aes-256-gcm", data: "hello", key: AES_KEY });
    expect(enc.status).toBe(200);
    expect(enc.body.algorithm).toBe("aes-256-gcm");
    expect(typeof enc.body.result).toBe("string");
    expect(enc.body.result).not.toBe("hello");

    const dec = await request(app()).post("/api/crypto/decrypt").send({ algorithm: "aes-256-gcm", data: enc.body.result, key: AES_KEY });
    expect(dec.status).toBe(200);
    expect(dec.body).toEqual({ algorithm: "aes-256-gcm", result: "hello" });
  });

  it("round-trips aes-256-cbc", async () => {
    const enc = await request(app()).post("/api/crypto/encrypt").send({ algorithm: "aes-256-cbc", data: "hello", key: AES_KEY });
    expect(enc.status).toBe(200);
    const dec = await request(app()).post("/api/crypto/decrypt").send({ algorithm: "aes-256-cbc", data: enc.body.result, key: AES_KEY });
    expect(dec.body.result).toBe("hello");
  });

  it("round-trips fernet", async () => {
    const enc = await request(app()).post("/api/crypto/encrypt").send({ algorithm: "fernet", data: "hello", key: FERNET_KEY });
    expect(enc.status).toBe(200);
    const dec = await request(app()).post("/api/crypto/decrypt").send({ algorithm: "fernet", data: enc.body.result, key: FERNET_KEY });
    expect(dec.body).toEqual({ algorithm: "fernet", result: "hello" });
  });

  it("round-trips pem", async () => {
    const enc = await request(app()).post("/api/crypto/encrypt").send({ algorithm: "pem", data: "hello", pem: publicKey });
    expect(enc.status).toBe(200);
    const dec = await request(app()).post("/api/crypto/decrypt").send({ algorithm: "pem", data: enc.body.result, pem: privateKey });
    expect(dec.body).toEqual({ algorithm: "pem", result: "hello" });
  });

  it("rejects missing key for symmetric algorithm", async () => {
    const res = await request(app()).post("/api/crypto/encrypt").send({ algorithm: "aes-256-gcm", data: "hello" });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects missing pem for pem algorithm", async () => {
    const res = await request(app()).post("/api/crypto/encrypt").send({ algorithm: "pem", data: "hello" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects unknown algorithm", async () => {
    const res = await request(app()).post("/api/crypto/encrypt").send({ algorithm: "rot13", data: "hello", key: AES_KEY });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects empty data", async () => {
    const res = await request(app()).post("/api/crypto/encrypt").send({ algorithm: "aes-256-gcm", data: "", key: AES_KEY });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects malformed AES key", async () => {
    const res = await request(app()).post("/api/crypto/encrypt").send({ algorithm: "aes-256-gcm", data: "hello", key: "short" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects garbage ciphertext on decrypt", async () => {
    const res = await request(app()).post("/api/crypto/decrypt").send({ algorithm: "aes-256-gcm", data: "garbage", key: AES_KEY });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});
