// The passwords tried first in every break-in attempt. Compared without case, digits or marks at the end,
// so "Password2026!" is caught as "password".
const COMMON = new Set(("password passwort passw0rd p@ssword p@ssw0rd qwerty qwertyuiop qwertz azerty asdfgh asdfghjkl zxcvbnm iloveyou welcome letmein " +
  "admin administrator login master dragon monkey football baseball sunshine princess superman batman trustno charlie shadow michael " +
  "whatever freedom starwars computer internet samsung google changeme secret default abc abcd abcdef abcdefgh money expense expensetracker").split(" "));

/** Why a new password isn't good enough, or null when it is. */
export function passwordProblem(password: string, email = ""): string | null {
  if (password.length < 8) return "Password must be at least 8 characters";
  if (password.length > 200) return "Use at most 200 characters for the password";
  const plain = password.toLowerCase(), core = plain.replace(/[\d\W_]+$/, "");
  const name = email.toLowerCase().split("@")[0];
  const run = [..."01234567890", ..."9876543210"].join("");
  if (COMMON.has(plain) || COMMON.has(core) || new Set(plain).size < 4 || run.includes(plain) || /^(\d{1,4})\1+$/.test(plain))
    return "That password is one of the first people guess. Choose a less common one";
  if (name.length > 3 && core === name.replace(/[\d\W_]+$/, "")) return "Choose a password that isn't your email address";
  return null;
}
