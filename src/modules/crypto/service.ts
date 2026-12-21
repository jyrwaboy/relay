import {
  createCipheriv,
  createDecipheriv,
  createPrivateKey,
  createPublicKey,
  privateDecrypt,
  publicEncrypt,
  randomBytes,
  constants as cryptoConstants,
} from "node:crypto";
import Fernet from "fernet";

import { ValidationError } from "@/src/shared/errors/http-errors";
import type { CryptoBody } from "@/src/modules/crypto/schema";

const AES_KEY_BYTES = 32;
const GCM_IV_BYTES = 12;
const GCM_TAG_BYTES = 16;
const CBC_IV_BYTES = 16;
const RSA_PADDING = cryptoConstants.RSA_PKCS1_OAEP_PADDING;
const RSA_OAEP_HASH = "sha256" as const;

/** Encrypts `body.data` with the algorithm/key in `body` and returns the result string. */
export function encrypt(body: CryptoBody): string {
  switch (body.algorithm) {
    case "aes-256-gcm":
      return encryptAesGcm(body.data, body.key);
    case "aes-256-cbc":
      return encryptAesCbc(body.data, body.key);
    case "fernet":
      return encryptFernet(body.data, body.key);
    case "pem":
      return encryptPem(body.data, body.pem);
  }
}

/** Decrypts `body.data` with the algorithm/key in `body` and returns plaintext. */
export function decrypt(body: CryptoBody): string {
  switch (body.algorithm) {
    case "aes-256-gcm":
      return decryptAesGcm(body.data, body.key);
    case "aes-256-cbc":
      return decryptAesCbc(body.data, body.key);
    case "fernet":
      return decryptFernet(body.data, body.key);
    case "pem":
      return decryptPem(body.data, body.pem);
  }
}

function parseAesKey(key: string): Buffer {
  const trimmed = key.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) return Buffer.from(trimmed, "hex");
  const normalized = trimmed.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(padded)) {
    throw new ValidationError("Invalid AES key: expected 32-byte hex or base64");
  }
  const buf = Buffer.from(padded, "base64");
  if (buf.length !== AES_KEY_BYTES) {
    throw new ValidationError(`Invalid AES key: expected ${AES_KEY_BYTES} bytes, got ${buf.length}`);
  }
  // Reject strings that weren't real base64 of the decoded bytes (e.g. garbage that decodes oddly).
  if (buf.toString("base64").replace(/=+$/, "") !== padded.replace(/=+$/, "")) {
    throw new ValidationError("Invalid AES key: expected 32-byte hex or base64");
  }
  return buf;
}

function decodeBase64(data: string, label: string): Buffer {
  const trimmed = data.trim();
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(trimmed)) {
    throw new ValidationError(`Invalid ${label}: expected base64`);
  }
  const buf = Buffer.from(trimmed, "base64");
  if (buf.toString("base64").replace(/=+$/, "") !== trimmed.replace(/=+$/, "")) {
    throw new ValidationError(`Invalid ${label}: expected base64`);
  }
  return buf;
}

function encryptAesGcm(plaintext: string, key: string): string {
  const keyBuf = parseAesKey(key);
  const iv = randomBytes(GCM_IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", keyBuf, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, ciphertext]).toString("base64");
}

function decryptAesGcm(data: string, key: string): string {
  const keyBuf = parseAesKey(key);
  const buf = decodeBase64(data, "ciphertext");
  const min = GCM_IV_BYTES + GCM_TAG_BYTES + 1;
  if (buf.length < min) throw new ValidationError("Invalid ciphertext: too short");
  const iv = buf.subarray(0, GCM_IV_BYTES);
  const tag = buf.subarray(GCM_IV_BYTES, GCM_IV_BYTES + GCM_TAG_BYTES);
  const ciphertext = buf.subarray(GCM_IV_BYTES + GCM_TAG_BYTES);
  try {
    const decipher = createDecipheriv("aes-256-gcm", keyBuf, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    throw new ValidationError("Decryption failed: invalid key or ciphertext");
  }
}

function encryptAesCbc(plaintext: string, key: string): string {
  const keyBuf = parseAesKey(key);
  const iv = randomBytes(CBC_IV_BYTES);
  const cipher = createCipheriv("aes-256-cbc", keyBuf, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return Buffer.concat([iv, ciphertext]).toString("base64");
}

function decryptAesCbc(data: string, key: string): string {
  const keyBuf = parseAesKey(key);
  const buf = decodeBase64(data, "ciphertext");
  const min = CBC_IV_BYTES + 1;
  if (buf.length < min) throw new ValidationError("Invalid ciphertext: too short");
  const iv = buf.subarray(0, CBC_IV_BYTES);
  const ciphertext = buf.subarray(CBC_IV_BYTES);
  try {
    const decipher = createDecipheriv("aes-256-cbc", keyBuf, iv);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    throw new ValidationError("Decryption failed: invalid key or ciphertext");
  }
}

function makeFernetSecret(key: string): Fernet.Secret {
  try {
    return new Fernet.Secret(key.trim());
  } catch {
    throw new ValidationError("Invalid Fernet key");
  }
}

function encryptFernet(plaintext: string, key: string): string {
  const secret = makeFernetSecret(key);
  try {
    const token = new Fernet.Token({ secret, ttl: 0 });
    return token.encode(plaintext);
  } catch (err) {
    if (err instanceof ValidationError) throw err;
    throw new ValidationError("Fernet encryption failed");
  }
}

function decryptFernet(data: string, key: string): string {
  const secret = makeFernetSecret(key);
  try {
    const token = new Fernet.Token({ secret, token: data.trim(), ttl: 0 });
    return token.decode();
  } catch (err) {
    if (err instanceof ValidationError) throw err;
    throw new ValidationError("Decryption failed: invalid Fernet key or token");
  }
}

function encryptPem(plaintext: string, pem: string): string {
  let key;
  try {
    key = createPublicKey(pem);
  } catch {
    throw new ValidationError("Invalid PEM public key");
  }
  try {
    return publicEncrypt(
      { key, padding: RSA_PADDING, oaepHash: RSA_OAEP_HASH },
      Buffer.from(plaintext, "utf8"),
    ).toString("base64");
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message.toLowerCase().includes("data too large")) {
      throw new ValidationError("Plaintext too long for RSA-OAEP key size");
    }
    throw new ValidationError("RSA encryption failed: invalid key or plaintext");
  }
}

function decryptPem(data: string, pem: string): string {
  let key;
  try {
    key = createPrivateKey(pem);
  } catch {
    throw new ValidationError("Invalid PEM private key");
  }
  const buf = decodeBase64(data, "ciphertext");
  try {
    return privateDecrypt(
      { key, padding: RSA_PADDING, oaepHash: RSA_OAEP_HASH },
      buf,
    ).toString("utf8");
  } catch {
    throw new ValidationError("Decryption failed: invalid key or ciphertext");
  }
}
