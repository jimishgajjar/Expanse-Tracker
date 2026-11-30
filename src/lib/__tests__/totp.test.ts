import { expect, it } from "vitest";
import {
  base32Decode, base32Encode, hashRecoveryCode, newRecoveryCodes, newTotpSecret, openSecret, sealSecret, stepAt, totpCode, verifyTotp,
} from "../totp";

// RFC 6238 appendix B: secret "12345678901234567890", SHA-1, 8 digits.
const RFC = base32Encode(Buffer.from("12345678901234567890"));

it("matches the RFC 6238 reference codes", () => {
  const cases: [number, string][] = [
    [59, "94287082"], [1111111109, "07081804"], [1111111111, "14050471"],
    [1234567890, "89005924"], [2000000000, "69279037"], [20000000000, "65353130"],
  ];
  for (const [seconds, code] of cases) expect(totpCode(RFC, stepAt(seconds * 1000), 8)).toBe(code);
});

it("round-trips base32", () => {
  const raw = Buffer.from("household money book");
  expect(base32Decode(base32Encode(raw)).equals(raw)).toBe(true);
  expect(newTotpSecret()).toMatch(/^[A-Z2-7]{32}$/);
});

it("accepts the current code and one step of drift, but never the same code twice", () => {
  const secret = newTotpSecret();
  const now = Date.UTC(2026, 10, 28, 12, 0, 10);
  const step = stepAt(now);
  expect(verifyTotp(secret, totpCode(secret, step), now)).toBe(step);
  expect(verifyTotp(secret, totpCode(secret, step - 1), now)).toBe(step - 1);
  expect(verifyTotp(secret, totpCode(secret, step - 3), now)).toBeNull();
  // Replay: once a step is used, that code and older ones are refused.
  expect(verifyTotp(secret, totpCode(secret, step), now, step)).toBeNull();
  expect(verifyTotp(secret, "12 34 5", now)).toBeNull();
});

it("seals secrets so the stored text is not the secret", () => {
  const secret = newTotpSecret();
  const sealed = sealSecret(secret);
  expect(sealed).not.toContain(secret);
  expect(openSecret(sealed)).toBe(secret);
  const parts = sealed.split(".");
  parts[3] = Buffer.from("tampered").toString("base64");
  expect(() => openSecret(parts.join("."))).toThrow();
});

it("hashes recovery codes regardless of case and dashes", () => {
  const [code] = newRecoveryCodes(1);
  expect(code).toMatch(/^[a-z2-7]{4}-[a-z2-7]{4}$/);
  expect(hashRecoveryCode(code.toUpperCase().replace("-", " "))).toBe(hashRecoveryCode(code));
});
