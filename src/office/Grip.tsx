"use client";

import { useRef, useSyncExternalStore } from "react";
import { cx } from "./ui";

/** The edge between two parts of the page. Drag it, use the arrow keys, or press twice for the usual size. */
export function Grip({ label, value, min, max, to, done, nudge, reset, className }: { label: string; value: number; min: number; max: number; /** Follows the pointer, across the window. */ to: (x: number) => void; done: () => void; nudge: (way: 1 | -1) => void; reset: () => void; className?: string }) {
  const on = useRef(false), end = () => { if (!on.current) return; on.current = false; document.documentElement.removeAttribute("data-pulling"); done(); };
  return <div role="separator" tabIndex={0} aria-orientation="vertical" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={min} aria-valuemax={max} title="Drag to resize. Press twice to reset." className={cx("group/grip z-10 w-3 shrink-0 cursor-col-resize touch-none select-none outline-none", className)}
    onPointerDown={(e) => { if (e.button) return; on.current = true; e.currentTarget.setPointerCapture(e.pointerId); document.documentElement.setAttribute("data-pulling", ""); }} onPointerMove={(e) => { if (on.current) to(e.clientX); }} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
    onDoubleClick={reset} onKeyDown={(e) => { const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key] as 1 | -1 | undefined; if (way) { e.preventDefault(); nudge(way); } }}>
    <span className="mx-auto block h-full w-0.5 rounded-full bg-transparent transition-colors delay-75 group-hover/grip:bg-lit group-focus-visible/grip:bg-lit group-active/grip:bg-go" />
  </div>;
}

const told = new Set<() => void>(), here: Record<string, string> = {};
/** What was chosen, for use outside a page. */
export const kept = (key: string, usual: string) => { try { return here[key] ?? localStorage.getItem(key) ?? usual; } catch { return here[key] ?? usual; } };
/** A small choice about the layout, remembered in this browser. */
export function useKept(key: string, usual: string): [string, (v: string) => void] {
  const v = useSyncExternalStore((f) => { told.add(f); return () => { told.delete(f); }; }, () => kept(key, usual), () => usual);
  return [v, (x) => { here[key] = x; try { localStorage.setItem(key, x); } catch {} told.forEach((f) => f()); }];
}
