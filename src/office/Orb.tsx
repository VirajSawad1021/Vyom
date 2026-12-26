"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useShop } from "./store";
import { cx } from "./ui";
import { useVoice } from "./voice";

/** Vyom's face: a small ball of sky. Its eyes follow the pointer, and it shows when it is listening, thinking or talking. */
export function Face({ size, follow }: { size: number; follow?: boolean }) {
  const { log } = useShop(), voice = useVoice(), last = log.at(-1), mood = voice || (last && last.done <= last.got.steps.length ? "thinking" : ""), ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!follow || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const see = (e: PointerEvent) => { const el = ref.current; if (!el) return; const b = el.getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2, far = Math.max(1, Math.hypot(x, y)), pull = Math.min(1, far / 240) * size * 0.11; el.style.setProperty("--ex", `${(x / far) * pull}px`); el.style.setProperty("--ey", `${(y / far) * pull}px`); };
    addEventListener("pointermove", see);
    return () => removeEventListener("pointermove", see);
  }, [follow, size]);
  return <span ref={ref} aria-hidden data-mood={mood} className="orb" style={{ width: size, height: size }}><span className="orb-eyes"><i /><i /></span></span>;
}

const EDGE = 20, BALL = 64;
/** The orb sits over the page, out of the way. Press it to talk, or drag it to another place. `children` is the small chat beside it. */
export function Orb({ open, press, children }: { open: boolean; press: () => void; children: React.ReactNode }) {
  // On Dimensions the hint would cover what the colours mean.
  const crowded = usePathname() === "/shop/dimensions";
  // Where it sits, measured from the bottom right corner, and which way its chat has room to open.
  const [at, setAt] = useState<{ x: number; y: number; left: boolean; down: boolean; room?: number }>({ x: EDGE, y: EDGE, left: false, down: false }), grip = useRef<{ px: number; py: number; x: number; y: number; far: boolean } | null>(null), moved = useRef(false);
  const place = (x: number, y: number) => { const W = document.documentElement.clientWidth, H = innerHeight, nx = Math.min(W - BALL - EDGE, Math.max(EDGE, x)), ny = Math.min(H - BALL - 76, Math.max(EDGE, y)); const down = ny + BALL / 2 > H / 2; setAt({ x: nx, y: ny, left: nx + BALL / 2 > W / 2, down, room: (down ? ny : H - ny - BALL) - 24 }); };
  const keep = useRef(() => {});
  useEffect(() => { keep.current = () => place(at.x, at.y); });
  useEffect(() => { const f = () => keep.current(); addEventListener("resize", f); return () => removeEventListener("resize", f); }, []);
  return (
    <div className="fixed z-40" style={{ right: at.x, bottom: at.y, "--room": at.room ? `${at.room}px` : "calc(100dvh - 120px)" } as React.CSSProperties}>
      {open && <div className={cx("absolute max-sm:fixed max-sm:inset-x-3 max-sm:bottom-3", at.left ? "sm:left-0" : "sm:right-0", at.down ? "sm:top-[calc(100%+12px)]" : "sm:bottom-[calc(100%+12px)]")}>{children}</div>}
      <button type="button" aria-label={open ? "Close the chat" : "Ask Vyom"} aria-expanded={open} title="Press to ask. Drag to move." className={cx("orb-button relative block touch-none rounded-full", open && "max-sm:hidden")}
        onPointerDown={(e) => { if (e.button) return; moved.current = false; grip.current = { px: e.clientX, py: e.clientY, x: at.x, y: at.y, far: false }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { const g = grip.current; if (!g) return; const dx = e.clientX - g.px, dy = e.clientY - g.py; if (!g.far && Math.hypot(dx, dy) < 6) return; g.far = moved.current = true; place(g.x - dx, g.y - dy); }}
        onPointerUp={() => { grip.current = null; }} onPointerCancel={() => { grip.current = null; }}
        onClick={() => { if (moved.current) { moved.current = false; return; } press(); }}
        onKeyDown={(e) => { const k = { ArrowLeft: [24, 0], ArrowRight: [-24, 0], ArrowUp: [0, 24], ArrowDown: [0, -24] }[e.key]; if (k) { e.preventDefault(); place(at.x + k[0], at.y + k[1]); } }}>
        <Face size={BALL} follow />
        {!open && !crowded && <span aria-hidden className="orb-hint">Ask me anything</span>}
      </button>
    </div>
  );
}
