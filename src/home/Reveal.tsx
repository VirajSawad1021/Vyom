"use client";

import { useEffect } from "react";
import { calm, gsap, ScrollTrigger, SplitText } from "./scroll";

/** Small moves the whole page shares: headings that rise line by line, rows that follow, and a header that reads on the dark room. */
export function Reveal() {
  useEffect(() => {
    let gone = false;
    const ctx = gsap.context(() => {});
    void document.fonts.ready.then(() => {
      if (gone) return;
      ctx.add(() => {
        for (const el of gsap.utils.toArray<HTMLElement>("[data-dark]")) {
          const into = () => (calm() ? 0 : ((Number(el.dataset.dark) || 0) / 100) * innerHeight);
          ScrollTrigger.create({ trigger: el, start: () => `top+=${into()} 34px`, end: "bottom 34px", invalidateOnRefresh: true, toggleClass: { targets: "[data-header]", className: "on-dark" } });
        }
        if (calm()) return;
        for (const el of gsap.utils.toArray<HTMLElement>("[data-split]"))
          SplitText.create(el, { type: "lines", mask: "lines", linesClass: "split-line", autoSplit: true, onSplit: (s) => gsap.from(s.lines, { yPercent: 115, rotate: 3, transformOrigin: "0 100%", duration: 1.1, stagger: 0.1, ease: "power4.out", scrollTrigger: { trigger: el, start: "top 86%", once: true } }) });
        for (const el of gsap.utils.toArray<HTMLElement>("[data-rows]"))
          gsap.from(el.children, { y: 60, autoAlpha: 0, duration: 0.9, stagger: 0.07, ease: "power3.out", scrollTrigger: { trigger: el, start: "top 82%", once: true } });
        for (const el of gsap.utils.toArray<HTMLElement>("[data-tilt]"))
          gsap.fromTo(el, { rotateX: 32, y: 90, scale: 0.9, transformPerspective: 1300, transformOrigin: "50% 100%" }, { rotateX: 0, y: 0, scale: 1, ease: "none", scrollTrigger: { trigger: el, start: "top 100%", end: "top 40%", scrub: 0.6 } });
      });
    });
    return () => { gone = true; ctx.revert(); };
  }, []);
  return null;
}
