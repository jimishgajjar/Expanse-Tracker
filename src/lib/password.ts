import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

// Salted scrypt password hashing (no external dependency). Stored as "salt:hash".
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

let decoy: string | undefined;
/** Checks a sign-in. An unknown email takes as long as a wrong password, so timing doesn't show who has an account. */
export function verifyLogin(password: string, stored: string | undefined): boolean {
  if (stored) return verifyPassword(password, stored);
  verifyPassword(password, (decoy ??= hashPassword(randomBytes(16).toString("hex"))));
  return false;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
