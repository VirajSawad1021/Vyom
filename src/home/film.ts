"use client";

export const COLS = 6, ROWS = 3;
/** Where each clip sits in the one shared video, left to right, top to bottom. */
export const TILE = { grey: 0, denim: 1, red: 2, gold: 3, blue: 4, needle: 5, shop: 6, tape: 7, parcel: 8, rider: 9, tunnel: 10, city: 11, neon: 12, coins: 13, clouds: 14, sky: 15, peaks: 16, dawn: 17 };

let video: HTMLVideoElement | null = null, users = 0;
/** One small video holds every clip, so the page decodes a single file however many cards move. */
export function film() {
  if (!video) video = Object.assign(document.createElement("video"), { src: "/film/clips.mp4", muted: true, loop: true, playsInline: true, preload: "auto" });
  const v = video;
  return {
    video: v,
    play: () => { if (users++ === 0) void v.play().catch(() => {}); },
    stop: () => { if (--users <= 0) { users = 0; v.pause(); } },
  };
}
