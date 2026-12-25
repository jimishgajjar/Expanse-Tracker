// The only place that talks to Google. Read-only Gmail access, plain fetch, no SDK.
import { createHash } from "node:crypto";
import { openToken, sealToken } from "../plaid-sandbox/vault";

const SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const API = "https://gmail.googleapis.com/gmail/v1/users/me";

export class GmailError extends Error {
  constructor(readonly code: "not_configured" | "revoked" | "google", message: string) { super(message); }
}

/** Stored with the connection when only the member can fix it, by connecting again. */
export const RECONNECT = "Google no longer accepts this connection. Connect Gmail again.";

type Config = { id: string; secret: string; key: Buffer };
function config(): Config | null {
  const id = process.env.GOOGLE_CLIENT_ID, secret = process.env.GOOGLE_CLIENT_SECRET, raw = process.env.GMAIL_TOKEN_KEY;
  if (!id || !secret || !raw) return null;
  // Any long random text works as the key; it is hashed to the 32 bytes AES-256 needs.
  return raw.length < 32 ? null : { id, secret, key: createHash("sha256").update(raw).digest() };
}
export const gmailConfigured = () => config() !== null;
function need(): Config {
  const c = config();
  if (!c) throw new GmailError("not_configured", "Gmail is not set up on this server.");
  return c;
}
const scopeOf = (workspace: string, user: string) => JSON.stringify(["gmail", workspace, user]);
export const seal = (token: string, workspace: string, user: string) => sealToken(token, need().key, scopeOf(workspace, user));
const open = (blob: string, workspace: string, user: string) => openToken(blob, need().key, scopeOf(workspace, user));

export function consentUrl(redirect: string, state: string): string {
  const q = new URLSearchParams({
    client_id: need().id, redirect_uri: redirect, response_type: "code", scope: SCOPE,
    access_type: "offline", prompt: "select_account consent", include_granted_scopes: "false", state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

async function token(body: Record<string, string>): Promise<{ access_token: string; refresh_token?: string; scope?: string }> {
  const c = need();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: c.id, client_secret: c.secret, ...body }),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string; access_token?: string; refresh_token?: string; scope?: string };
  if (json.error === "invalid_grant") throw new GmailError("revoked", RECONNECT);
  if (!res.ok || !json.access_token) throw new GmailError("google", "Google did not answer. Try again in a minute.");
  return json as { access_token: string; refresh_token?: string; scope?: string };
}

/** Finish the consent screen: returns the long-lived token and the mailbox address. */
export async function exchangeCode(code: string, redirect: string): Promise<{ refresh: string; email: string }> {
  const t = await token({ grant_type: "authorization_code", code, redirect_uri: redirect });
  if (!t.refresh_token || !(t.scope ?? "").includes(SCOPE)) throw new GmailError("google", "Google did not grant permission to read mail. Tick the Gmail box and try again.");
  const profile = await call<{ emailAddress: string }>(t.access_token, "/profile");
  return { refresh: t.refresh_token, email: profile.emailAddress };
}

async function call<T>(access: string, path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${access}` } });
  if (res.status === 401 || res.status === 403) throw new GmailError("revoked", RECONNECT);
  if (!res.ok) throw new GmailError("google", "Gmail did not answer. Try again in a minute.");
  return res.json() as Promise<T>;
}

type Part = { mimeType?: string; headers?: { name: string; value: string }[]; body?: { data?: string }; parts?: Part[] };
type Raw = { id: string; internalDate: string; payload: Part };
export type FetchedMail = { id: string; from: string; subject: string; text: string; received: Date };

/** Many European banks still send Latin-1 instead of UTF-8, which would lose every accented letter. */
function decode(part: Part): string {
  if (!part.body?.data) return "";
  const bytes = Buffer.from(part.body.data, "base64url");
  const type = part.headers?.find((h) => h.name.toLowerCase() === "content-type")?.value ?? "";
  try { return new TextDecoder(/charset="?([\w.:-]+)/i.exec(type)?.[1] ?? "utf-8").decode(bytes); } catch { return bytes.toString("utf8"); }
}
const MARKS: Record<string, string> = { acute: "\u0301", grave: "\u0300", circ: "\u0302", uml: "\u0308", tilde: "\u0303", cedil: "\u0327" };
const SIGNS: Record<string, string> = { euro: "€", pound: "£", yen: "¥", szlig: "ß", rsquo: "’", lsquo: "‘" };
const char = (n: number) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : " ");
function collect(part: Part, type: string): string {
  if (part.mimeType === type) return decode(part);
  return (part.parts ?? []).map((p) => collect(p, type)).filter(Boolean).join("\n");
}
export function htmlToText(html: string): string {
  return html.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, " ").replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d|\/td)[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&#36;|&dollar;/gi, "$").replace(/&#(\d+);/g, (_, n) => char(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => char(parseInt(n, 16)))
    .replace(/&([a-z])(acute|grave|circ|uml|tilde|cedil);/gi, (_, l, m) => (l + MARKS[m.toLowerCase()]).normalize("NFC")).replace(/&(euro|pound|yen|szlig|rsquo|lsquo);/gi, (_, s) => SIGNS[s.toLowerCase()])
    .replace(/&[a-z]+;/gi, " ").replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n\s*\n+/g, "\n").trim();
}

/** Mail matching a Gmail search, newest first, as plain text. Never more than `limit` messages. */
export async function fetchMail(sealed: string, workspace: string, user: string, query: string, limit: number, skip: Set<string>): Promise<FetchedMail[]> {
  const { access_token } = await token({ grant_type: "refresh_token", refresh_token: open(sealed, workspace, user) });
  const list = await call<{ messages?: { id: string }[] }>(access_token, `/messages?${new URLSearchParams({ q: query, maxResults: String(limit) })}`);
  const out: FetchedMail[] = [];
  for (const { id } of (list.messages ?? []).filter((m) => !skip.has(m.id))) {
    const raw = await call<Raw>(access_token, `/messages/${encodeURIComponent(id)}?format=full`);
    const header = (name: string) => raw.payload.headers?.find((h) => h.name.toLowerCase() === name)?.value ?? "";
    out.push({
      id, from: header("from").slice(0, 200), subject: header("subject").slice(0, 200),
      text: collect(raw.payload, "text/plain") || htmlToText(collect(raw.payload, "text/html")),
      received: new Date(Number(raw.internalDate)),
    });
  }
  return out;
}

/** Tell Google to forget this connection. Failing here must not stop the local removal. */
export async function revoke(sealed: string, workspace: string, user: string): Promise<void> {
  try {
    await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: open(sealed, workspace, user) }),
    });
  } catch { /* the member can also remove access at myaccount.google.com/permissions */ }
}
