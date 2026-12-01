import { SCOPE_CHECK_PATH, VIEW_HEADER } from "./lib/tracker-view";
import { waitForTracker } from "./lib/tracker-gate";

// Some browser extensions write their own attributes onto every <div> before React starts,
// which React then reports as a mismatch. Development only: take them off again before
// hydration. The app never uses these names.
if (process.env.NODE_ENV === "development") {
  const marks = ["bis_skin_checked", "bis_size", "bis_id", "bis_register"];
  const strip = (el: Element) => marks.forEach((name) => el.removeAttribute(name));
  document.querySelectorAll(marks.map((name) => `[${name}]`).join()).forEach(strip);
  const observer = new MutationObserver((changes) => changes.forEach((c) => strip(c.target as Element)));
  observer.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: marks });
  // Long enough for streamed sections to hydrate; after that the marks are harmless.
  setTimeout(() => observer.disconnect(), 30_000);
}

// Server Actions use Next's own fetch transport. Bind those and our API
// requests to the signed-in document before hydration can submit any form.
const transport = window.fetch.bind(window);
window.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input), location.href);
  if (url.origin !== location.origin || url.pathname === SCOPE_CHECK_PATH) return transport(input, init);
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  if (!headers.has("next-action") && !headers.has("rsc") && !url.pathname.startsWith("/api/")) return transport(input, init);
  const view = document.querySelector<HTMLElement>("[data-tracker-view]")?.dataset.trackerView;
  if (!view) return transport(input, init);
  const original = document.documentElement.dataset.trackerDocument;
  if (original && original !== view) {
    window.location.reload();
    return Promise.reject(new Error("The signed-in tracker changed."));
  }
  document.documentElement.dataset.trackerDocument = view;
  const method = init?.method ?? (input instanceof Request ? input.method : "GET");
  if (method !== "GET" && document.documentElement.hasAttribute("data-tracker-locked")) {
    const sameView = () => document.querySelector<HTMLElement>("[data-tracker-view]")?.dataset.trackerView === view
      && document.documentElement.dataset.trackerDocument === view;
    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    headers.set(VIEW_HEADER, view);
    return waitForTracker(document.documentElement, sameView, signal).then(() => transport(input, { ...init, headers }));
  }
  headers.set(VIEW_HEADER, view);
  return transport(input, { ...init, headers });
};
