import { afterEach, describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import {
  createSessionToken,
  verifyPasscode,
  verifySessionToken,
} from "@/lib/auth";

const origPasscode = process.env.APP_PASSCODE;
const origSecret = process.env.SESSION_SECRET;
const origEncKey = process.env.ENCRYPTION_KEY;

afterEach(() => {
  if (origPasscode === undefined) delete process.env.APP_PASSCODE;
  else process.env.APP_PASSCODE = origPasscode;
  if (origSecret === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = origSecret;
  if (origEncKey === undefined) delete process.env.ENCRYPTION_KEY;
  else process.env.ENCRYPTION_KEY = origEncKey;
});

describe("crypto & auth helpers", () => {
  it("encrypts and decrypts Google Drive refresh tokens with AES-256-GCM", () => {
    process.env.ENCRYPTION_KEY = "unit-test-encryption-key-secret";
    const original = "1//0gFakeRefreshToken-ConceptValidator-12345";
    const encrypted = encryptSecret(original);

    expect(encrypted).not.toContain(original);
    expect(encrypted.split(".")).toHaveLength(3);
    expect(decryptSecret(encrypted)).toBe(original);

    // Tampered ciphertext must fail authentication tag verification
    const parts = encrypted.split(".");
    const tampered = `${parts[0]}.${parts[1]}.${parts[2].slice(0, -2)}AA`;
    expect(() => decryptSecret(tampered)).toThrow();
  });

  it("verifies configured passcode and signs/verifies HMAC session tokens", () => {
    process.env.APP_PASSCODE = "super-secret-passcode";
    process.env.SESSION_SECRET = "hmac-signing-secret-for-test";

    expect(verifyPasscode("super-secret-passcode")).toBe(true);
    expect(verifyPasscode("wrong-passcode")).toBe(false);
    expect(verifyPasscode("short")).toBe(false);

    const token = createSessionToken();
    expect(verifySessionToken(token)).toBe(true);
    expect(verifySessionToken(`${token}tampered`)).toBe(false);
    expect(verifySessionToken("")).toBe(false);
    expect(verifySessionToken(null)).toBe(false);
  });
});
