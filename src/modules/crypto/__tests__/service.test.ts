import { generateKeyPairSync, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";

import { ValidationError } from "@/src/shared/errors/http-errors";
import { decrypt, encrypt } from "@/src/modules/crypto/service";

const AES_KEY = Buffer.alloc(32, 7);
const AES_KEY_HEX = AES_KEY.toString("hex");
const AES_KEY_BASE64 = AES_KEY.toString("base64");
const FERNET_KEY = randomBytes(32).toString("base64url");
const { publicKey, privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

describe("crypto service", () => {
  it("round-trips aes-256-gcm with hex key", () => {
    const result = encrypt({ algorithm: "aes-256-gcm", data: "hello 💥", key: AES_KEY_HEX });
    expect(decrypt({ algorithm: "aes-256-gcm", data: result, key: AES_KEY_HEX })).toBe("hello 💥");
  });

  it("round-trips aes-256-gcm with base64 key", () => {
    const result = encrypt({ algorithm: "aes-256-gcm", data: "hello", key: AES_KEY_BASE64 });
    expect(decrypt({ algorithm: "aes-256-gcm", data: result, key: AES_KEY_BASE64 })).toBe("hello");
  });

  it("round-trips aes-256-cbc with hex and base64 keys", () => {
    const fromHex = encrypt({ algorithm: "aes-256-cbc", data: "hello", key: AES_KEY_HEX });
    expect(decrypt({ algorithm: "aes-256-cbc", data: fromHex, key: AES_KEY_HEX })).toBe("hello");
    const fromB64 = encrypt({ algorithm: "aes-256-cbc", data: "hello", key: AES_KEY_BASE64 });
    expect(decrypt({ algorithm: "aes-256-cbc", data: fromB64, key: AES_KEY_BASE64 })).toBe("hello");
  });

  it("round-trips fernet", () => {
    const result = encrypt({ algorithm: "fernet", data: "hello 💥", key: FERNET_KEY });
    expect(typeof result).toBe("string");
    expect(decrypt({ algorithm: "fernet", data: result, key: FERNET_KEY })).toBe("hello 💥");
  });

  it("round-trips pem (public encrypt, private decrypt)", () => {
    const result = encrypt({ algorithm: "pem", data: "hello 💥", pem: publicKey });
    expect(decrypt({ algorithm: "pem", data: result, pem: privateKey })).toBe("hello 💥");
  });

  it("pem encrypt accepts a private key (public derived)", () => {
    const result = encrypt({ algorithm: "pem", data: "hello", pem: privateKey });
    expect(decrypt({ algorithm: "pem", data: result, pem: privateKey })).toBe("hello");
  });

  it("produces different AES ciphertext for same plaintext (random IV)", () => {
    const a = encrypt({ algorithm: "aes-256-gcm", data: "same", key: AES_KEY_HEX });
    const b = encrypt({ algorithm: "aes-256-gcm", data: "same", key: AES_KEY_HEX });
    expect(a).not.toBe(b);
  });

  it("rejects wrong AES key on decrypt", () => {
    const result = encrypt({ algorithm: "aes-256-gcm", data: "secret", key: AES_KEY_HEX });
    const other = Buffer.alloc(32, 9).toString("hex");
    expect(() => decrypt({ algorithm: "aes-256-gcm", data: result, key: other })).toThrow(ValidationError);
  });

  it("rejects tampered AES-GCM ciphertext", () => {
    const result = encrypt({ algorithm: "aes-256-gcm", data: "secret", key: AES_KEY_HEX });
    const buf = Buffer.from(result, "base64");
    buf[buf.length - 1] ^= 1;
    expect(() => decrypt({ algorithm: "aes-256-gcm", data: buf.toString("base64"), key: AES_KEY_HEX })).toThrow(ValidationError);
  });

  it("rejects malformed AES key", () => {
    expect(() => encrypt({ algorithm: "aes-256-gcm", data: "x", key: "short" })).toThrow(ValidationError);
    expect(() => encrypt({ algorithm: "aes-256-cbc", data: "x", key: Buffer.alloc(16).toString("base64") })).toThrow(ValidationError);
  });

  it("rejects invalid fernet key", () => {
    expect(() => encrypt({ algorithm: "fernet", data: "x", key: "nope" })).toThrow(ValidationError);
  });

  it("rejects bad RSA inputs", () => {
    const result = encrypt({ algorithm: "pem", data: "hi", pem: publicKey });
    const other = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
    expect(() => decrypt({ algorithm: "pem", data: result, pem: other.privateKey })).toThrow(ValidationError);
    expect(() => encrypt({ algorithm: "pem", data: "hi", pem: "not-a-pem" })).toThrow(ValidationError);
    expect(() => decrypt({ algorithm: "pem", data: result, pem: "not-a-pem" })).toThrow(ValidationError);
    expect(() => decrypt({ algorithm: "pem", data: result, pem: publicKey })).toThrow(ValidationError);
    expect(() => encrypt({ algorithm: "pem", data: "x".repeat(300), pem: publicKey })).toThrow(ValidationError);
  });

  it("rejects garbage AES ciphertext", () => {
    expect(() => decrypt({ algorithm: "aes-256-gcm", data: "not-base64!", key: AES_KEY_HEX })).toThrow(ValidationError);
    expect(() => decrypt({ algorithm: "aes-256-cbc", data: "AAAA", key: AES_KEY_HEX })).toThrow(ValidationError);
  });
});
