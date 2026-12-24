"use client";

import { useEffect, useRef } from "react";
import { calm } from "./scroll";

/** A full-size clip that only plays on screen, over its own still. */
export function Footage({ name, className, ref: out }: { name: "sky" | "dawn"; className?: string; ref?: React.Ref<HTMLDivElement> }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (calm()) return;
    const v = ref.current!, io = new IntersectionObserver(([e]) => { if (e.isIntersecting) void v.play().catch(() => {}); else v.pause(); });
    io.observe(v);
    return () => io.disconnect();
  }, []);
  return <div ref={out} aria-hidden className={className}><video ref={ref} src={`/film/${name}.mp4`} poster={`/film/${name}.jpg`} muted loop playsInline preload="none" className="h-full w-full object-cover" /></div>;
}
