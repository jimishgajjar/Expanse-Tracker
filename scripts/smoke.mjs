// Opens every main screen in a real browser and fails if any of them is broken.
//
//   node scripts/smoke.mjs                      signed in, against the local demo (npm run dev:preview)
//   node scripts/smoke.mjs --public <url>       public pages only, no sign-in: safe against the live site
//   node scripts/smoke.mjs --shots <folder>     also save a screenshot of every screen
//
// Each screen is opened at desktop and phone size, in light and dark. A screen fails on an
// uncaught error, a console error, a failed request, a "couldn't load" message, a page wider
// than the window, or text that is hard to read against its background.
// No dependencies: it drives Chrome directly. Set CHROME_PATH if Chrome isn't found.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
const publicBase = flag("--public");
const base = (publicBase ?? flag("--base") ?? "http://127.0.0.1:3107").replace(/\/$/, "");
const shots = flag("--shots");
// The demo sign-in from src/lib/db/seed.ts. Never point the signed-in run at real accounts.
const email = process.env.SMOKE_EMAIL ?? "demo@demo.com";
const password = process.env.SMOKE_PASSWORD ?? "password";
if (!publicBase && !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(base)) {
  console.error("The signed-in check only runs against this computer. Use --public <url> for a deployed site.");
  process.exit(2);
}

const SIGNED_IN = ["overview", "transactions", "accounts", "cards", "planning", "review", "analytics", "categories", "recurring", "goals", "split", "members", "settings", "more"]
  .map((tab) => ({ name: tab, path: `/?tab=${tab}` }));
const PUBLIC = ["/", "/login", "/signup", "/forgot", "/help"].map((path) => ({ name: path === "/" ? "landing" : path.slice(1), path }));
const VIEWS = [
  { name: "desktop", width: 1280, height: 900, dark: false }, { name: "desktop-dark", width: 1280, height: 900, dark: true },
  { name: "phone", width: 390, height: 844, dark: false }, { name: "phone-dark", width: 390, height: 844, dark: true },
];

const chromePath = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium-browser", "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && existsSync(p));
if (!chromePath) { console.error("Chrome wasn't found. Set CHROME_PATH to its location."); process.exit(2); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9400 + Math.floor(Math.random() * 400);
const profile = mkdtempSync(join(tmpdir(), "smoke-"));
const chrome = spawn(chromePath, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "--disable-extensions", "--no-sandbox",
  // Shared build machines have little shared memory and no graphics card; without these Chrome can fail to start there.
  "--disable-dev-shm-usage", "--disable-gpu", "about:blank"], { stdio: "ignore" });
const finish = (code) => { try { chrome.kill(); } catch { /* already gone */ } try { rmSync(profile, { recursive: true, force: true }); } catch { /* still locked */ } process.exit(code); };

let targets;
// Up to a minute: a busy build machine can take that long to bring Chrome up.
for (let i = 0; i < 300 && !targets; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await sleep(200); } }
if (!targets) { console.error("Chrome didn't start."); finish(2); }
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));

let id = 0, problems = [];
const pending = new Map(), requests = new Map();
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === "Runtime.exceptionThrown") problems.push(`error: ${(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).split("\n")[0].slice(0, 200)}`);
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") problems.push(`console: ${m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").split("\n")[0].slice(0, 200)}`);
  if (m.method === "Network.requestWillBeSent") requests.set(m.params.requestId, m.params.request.url);
  if (m.method === "Network.responseReceived" && m.params.response.status >= 500) problems.push(`request failed (${m.params.response.status}): ${m.params.response.url.slice(0, 120)}`);
  // A request the page gave up on is normal when moving between screens; a refused one is not.
  if (m.method === "Network.loadingFailed" && !m.params.canceled && !/ERR_ABORTED/.test(m.params.errorText)) problems.push(`request failed (${m.params.errorText}): ${(requests.get(m.params.requestId) ?? "").slice(0, 120)}`);
});
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;

await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
await send("Emulation.setFocusEmulationEnabled", { enabled: true });

/** Wait until the screen has finished loading: drawn, and no "Loading" left, twice in a row. */
async function settle(limit = 120_000) {
  const until = Date.now() + limit;
  let calm = 0;
  while (Date.now() < until) {
    await sleep(700);
    const busy = await evaluate(`document.readyState !== "complete" || !document.body || document.body.innerText.trim().length < 20 || /Loading/.test(document.querySelector("main")?.innerText ?? "")`);
    calm = busy === false ? calm + 1 : 0;
    if (calm >= 3) return true;
  }
  return false;
}

// What is wrong with the screen as a person would see it.
const INSPECT = `(() => {
  const found = [];
  if (document.documentElement.scrollWidth > innerWidth + 1) found.push("the page is wider than the window by " + (document.documentElement.scrollWidth - innerWidth) + "px");
  const text = document.body.innerText;
  const bad = text.match(/Couldn't load[^.\\n]*|Something went wrong[^.\\n]*|needs a database update[^.\\n]*|Application error[^.\\n]*|Reopen the tracker[^.\\n]*/);
  if (bad) found.push('shows "' + bad[0].slice(0, 90) + '"');
  // Text that is hard to read: contrast below 3 to 1 against the nearest solid background.
  // Colours come in many notations (rgb, oklch, color-mix), so the browser paints each one and the pixel is read back.
  const ink = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const seen = new Map();
  const parse = (c) => {
    if (!seen.has(c)) {
      ink.clearRect(0, 0, 1, 1); ink.fillStyle = "#000"; ink.fillStyle = c; ink.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ink.getImageData(0, 0, 1, 1).data;
      seen.set(c, a ? { r: (r * 255) / a, g: (g * 255) / a, b: (b * 255) / a, a: a / 255 } : { r: 0, g: 0, b: 0, a: 0 });
    }
    return seen.get(c);
  };
  const lum = ({ r, g, b }) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ground = (el) => { for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.backgroundImage !== "none") return null; const c = parse(s.backgroundColor); if (c && c.a > 0.9) return c; } return parse(getComputedStyle(document.body).backgroundColor); };
  const faint = new Set();
  const walker = document.createTreeWalker(document.querySelector("main") ?? document.body, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode());) {
    const words = node.textContent.trim(); const el = node.parentElement;
    if (words.length < 3 || !el || el.closest("[aria-hidden=true],[disabled],svg,[role=img]")) continue;
    const s = getComputedStyle(el); const box = el.getBoundingClientRect();
    if (s.visibility === "hidden" || s.display === "none" || Number(s.opacity) < 0.9 || !box.width || !box.height) continue;
    const fg = parse(s.color), bg = ground(el);
    if (!fg || !bg || fg.a < 0.9) continue;
    const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a);
    if ((hi + 0.05) / (lo + 0.05) < 3) faint.add(words.slice(0, 30));
  }
  if (faint.size) found.push("hard to read: " + [...faint].slice(0, 4).map((t) => '"' + t + '"').join(", ") + (faint.size > 4 ? " and " + (faint.size - 4) + " more" : ""));
  return found;
})()`;

async function open(view, page) {
  await send("Emulation.setDeviceMetricsOverride", { width: view.width, height: view.height, deviceScaleFactor: 1, mobile: view.width < 700 });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: view.dark ? "dark" : "light" }, { name: "prefers-reduced-motion", value: "reduce" }] });
  problems = [];
  await send("Page.navigate", { url: base + page.path });
  const ready = await settle();
  const found = [...new Set(problems), ...(ready ? [] : ["never finished loading"]), ...((await evaluate(INSPECT)) ?? ["couldn't be inspected"])];
  if (shots) {
    mkdirSync(shots, { recursive: true });
    writeFileSync(join(shots, `${page.name}-${view.name}.png`), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
  }
  return found;
}

const pages = publicBase ? PUBLIC : SIGNED_IN;
console.log(`Checking ${pages.length} screens in ${VIEWS.length} views at ${base}${publicBase ? " (public pages only)" : ""}`);
if (!publicBase) {
  await send("Page.navigate", { url: `${base}/login` });
  if (!(await settle())) { console.error("The sign-in page never loaded. Is the demo running? Start it with: npm run dev:preview"); finish(2); }
  await evaluate(`(() => { const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); };
    set(document.querySelector("[name=email]"), ${JSON.stringify(email)}); set(document.querySelector("[name=password]"), ${JSON.stringify(password)}); document.querySelector("[type=submit]").click(); })()`);
  for (let i = 0; i < 120 && /\/login/.test(await evaluate("location.pathname")); i++) await sleep(500);
  if (/\/login/.test(await evaluate("location.pathname"))) { console.error("Couldn't sign in to the demo."); finish(2); }
}

let failed = 0;
for (const view of VIEWS) {
  // The app remembers the chosen theme, so it is set the way a person's choice would be.
  await evaluate(`localStorage.setItem("theme", ${JSON.stringify(view.dark ? "dark" : "light")})`);
  for (const page of pages) {
    const found = await open(view, page);
    if (found.length) { failed++; console.log(`FAIL  ${page.name} (${view.name})`); for (const f of found) console.log(`        ${f}`); }
    else console.log(`ok    ${page.name} (${view.name})`);
  }
}
console.log(failed ? `\n${failed} of ${pages.length * VIEWS.length} checks failed.` : `\nAll ${pages.length * VIEWS.length} checks passed.`);
ws.close();
finish(failed ? 1 : 0);
