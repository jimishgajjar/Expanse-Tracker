"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, type ReactNode, type SyntheticEvent } from "react";
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { BrandMark } from "./brand-mark";

const root = () => document.documentElement;
function subscribe(update: () => void) {
  window.addEventListener("menu-change", update);
  return () => window.removeEventListener("menu-change", update);
}
function save(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* The choice still applies until the page is reloaded. */ }
  window.dispatchEvent(new Event("menu-change"));
}
function toggleMenu() {
  const next = root().dataset.menu === "slim" ? "open" : "slim";
  root().dataset.menu = next;
  save("menu", next);
}
function toggleGroup(id: string) {
  const closed = new Set((root().dataset.menuClosed ?? "").split(" ").filter(Boolean));
  if (!closed.delete(id)) closed.add(id);
  const value = [...closed].join(" ");
  root().dataset.menuClosed = value;
  save("menu-closed", value);
}

/** The computer menu: full names or icons only, with the links scrolling between a fixed top and bottom. */
export function SideMenu({ subtitle, action, footer, children }: { subtitle: string; action?: ReactNode; footer: ReactNode; children: ReactNode }) {
  const slim = useSyncExternalStore(subscribe, () => root().dataset.menu === "slim", () => false);
  const [tip, setTip] = useState<{ name: string; top: number; left: number } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "b" || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      if (!window.matchMedia("(min-width: 1024px)").matches) return;
      e.preventDefault();
      setTip(null);
      toggleMenu();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Icons alone need their name beside them when pointed at or reached by keyboard.
  const showTip = (e: SyntheticEvent) => {
    const item = root().dataset.menu === "slim" && (e.target as Element).closest<HTMLElement>(".nav-item, .nav-toggle");
    if (!item) return setTip(null);
    const name = item.dataset.tip ?? item.querySelector(".nav-rail-name")?.textContent ?? "";
    const box = item.getBoundingClientRect();
    setTip({ name, top: box.top + box.height / 2, left: box.right + 12 });
  };
  const hideTip = () => setTip(null);
  const label = slim ? "Open menu" : "Close menu";

  return (
    <aside className="nav-rail fixed inset-y-0 left-0 z-30 hidden flex-col lg:flex"
      onPointerOver={(e) => { if (e.pointerType !== "touch") showTip(e); }} onPointerLeave={hideTip}
      onFocus={(e) => { if (e.target.matches(":focus-visible")) showTip(e); }} onBlur={hideTip} onClick={hideTip}>
      <div className="nav-rail-head">
        <Link href="/" aria-label="Expense Tracker overview" className="flex min-w-0 items-center gap-3 rounded-lg">
          <BrandMark className="size-8 shrink-0 text-brand" />
          <span className="nav-rail-title min-w-0">
            <span className="block truncate text-base font-semibold tracking-tight text-foreground">Expense Tracker</span>
            <span className="block truncate text-xs text-muted-foreground">{subtitle}</span>
          </span>
        </Link>
        <button type="button" onClick={toggleMenu} aria-expanded={!slim} aria-controls="side-menu-links" aria-label={label}
          title={slim ? undefined : "Close menu (Ctrl+B)"} data-tip="Open menu (Ctrl+B)" className="nav-toggle">
          {slim ? <PanelLeftOpen aria-hidden /> : <PanelLeftClose aria-hidden />}
        </button>
      </div>
      {action && <div className="shrink-0 px-3 pb-3">{action}</div>}
      <div id="side-menu-links" className="nav-rail-scroll" onScroll={hideTip}>{children}</div>
      <div className="nav-rail-foot">{footer}</div>
      {tip && <span aria-hidden className="nav-tip" style={{ top: tip.top, left: tip.left }}>{tip.name}</span>}
    </aside>
  );
}

/** A named set of links that folds away. The page you are on stays visible even when its group is folded. */
export function SideMenuGroup({ id, name, children }: { id: string; name: string; children: ReactNode }) {
  const closed = useSyncExternalStore(subscribe, () => (root().dataset.menuClosed ?? "").split(" ").includes(id), () => false);
  return (
    <nav aria-label={name} className="nav-group" data-group={id}>
      <button type="button" className="nav-group-name" aria-expanded={!closed} aria-controls={`side-menu-${id}`} onClick={() => toggleGroup(id)}>
        {name}<ChevronDown aria-hidden />
      </button>
      <div id={`side-menu-${id}`} className="nav-group-links">{children}</div>
    </nav>
  );
}
