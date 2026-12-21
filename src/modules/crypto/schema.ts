import { z } from "zod";

/** Supported crypto algorithm identifiers. */
export const CRYPTO_ALGORITHMS = ["aes-256-gcm", "aes-256-cbc", "fernet", "pem"] as const;

/** Union of supported crypto algorithm identifiers. */
export type CryptoAlgorithm = (typeof CRYPTO_ALGORITHMS)[number];

const SymmetricCryptoBodySchema = z.object({
  /** Encryption algorithm to use. */
  algorithm: z.enum(["aes-256-gcm", "aes-256-cbc", "fernet"]),
  /** Plaintext to encrypt, or encrypted result to decrypt. */
  data: z.string().min(1),
  /** Symmetric key material (format depends on algorithm). */
  key: z.string().min(1),
});

const PemCryptoBodySchema = z.object({
  /** Encryption algorithm to use. */
  algorithm: z.literal("pem"),
  /** Plaintext to encrypt, or encrypted result to decrypt. */
  data: z.string().min(1),
  /** PEM-encoded public key (encrypt) or private key (decrypt). */
  pem: z.string().min(1),
});

/**
 * Zod schema for `POST /api/crypto/encrypt` and `/api/crypto/decrypt` bodies.
 * Discriminates on `algorithm` to require `key` for symmetric modes or `pem`
 * for RSA-OAEP. Unknown keys are stripped.
 */
export const CryptoBodySchema = z.discriminatedUnion("algorithm", [
  SymmetricCryptoBodySchema,
  PemCryptoBodySchema,
]);

/** Inferred type of a valid crypto request body. */
export type CryptoBody = z.infer<typeof CryptoBodySchema>;
