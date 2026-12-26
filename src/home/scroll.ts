"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { useEffect, type RefObject } from "react";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger, SplitText);
export { gsap, ScrollTrigger, SplitText };

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const clamp = (v: number) => Math.max(0, Math.min(1, v));
export const part = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Words that come in between a and b, stay, and leave between c and d. */
export const say = (el: HTMLElement | null, p: number, a: number, b: number, c = 2, d = 3) => {
  if (!el) return;
  const come = part(p, a, b), go = part(p, c, d), o = Math.min(come, 1 - go);
  el.style.opacity = o.toFixed(3);
  el.style.visibility = o < 0.01 ? "hidden" : "visible";
  el.style.transform = `translateY(${((1 - ease(come)) * 26 - ease(go) * 26).toFixed(1)}px)`;
};

/**
 * Runs `draw` with how far the page has scrolled through a tall section, 0 to 1, smoothed so a mouse wheel doesn't step.
 * Only draws while the section is near the screen. With reduced motion it never runs, and the section keeps its resting look.
 */
export function useScene(root: RefObject<HTMLElement | null>, start: () => (p: number, now: number) => void) {
  useEffect(() => {
    if (calm()) return;
    const el = root.current!, draw = start();
    let at = -1, on = false;
    const tick = (time: number, delta: number) => {
      // Leaving the page empties the refs a moment before this stops.
      if (!on || !root.current) return;
      const box = el.getBoundingClientRect(), to = clamp(-box.top / Math.max(1, box.height - innerHeight));
      at = at < 0 ? to : at + (to - at) * (1 - 0.86 ** Math.min(6, delta / 16.7));
      if (Math.abs(to - at) < 0.00005) at = to;
      draw(at, time);
    };
    const io = new IntersectionObserver(([e]) => { on = e.isIntersecting; if (!on) at = -1; }, { rootMargin: "25% 0px" });
    io.observe(el);
    gsap.ticker.add(tick);
    return () => { gsap.ticker.remove(tick); io.disconnect(); };
    // The scene is set up once; it reads anything that changes from refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
