// Remembers that this browser tab has already been let in. The browser forgets it when the tab closes.
const KEY = "tab-opened";

export function tabOpened(): boolean {
  try { return sessionStorage.getItem(KEY) === "1"; } catch { return false; }
}
export function markTabOpened() {
  try { sessionStorage.setItem(KEY, "1"); } catch { /* Without storage every page load counts as a new tab. */ }
}
