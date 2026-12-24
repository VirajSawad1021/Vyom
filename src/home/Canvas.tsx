"use client";

import { useEffect, type RefObject } from "react";
import { stage, type Stage } from "./cards";
import { calm } from "./scroll";

/** Sets up a card stage on a canvas, and plays the shared footage only while it is near the screen. */
export function useStage(canvas: RefObject<HTMLCanvasElement | null>, outRef: RefObject<Stage | null>, page: [number, number, number]) {
  useEffect(() => {
    if (calm()) return;
    const el = canvas.current!, s = (outRef.current = stage(el, page));
    if (!s) return;
    let on = false;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting === on) return; on = e.isIntersecting; if (on) s.play(); else s.stop(); }, { rootMargin: "20% 0px" });
    io.observe(el);
    return () => { io.disconnect(); if (on) s.stop(); s.end(); outRef.current = null; };
    // Set up once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
