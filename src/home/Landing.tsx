"use client";

import Link from "next/link";
import { useRef } from "react";
import type { Status } from "@/lib/engine";
import { rs, weekday } from "@/lib/format";
import { lower } from "@/lib/say";
import { cx, Split } from "@/office/ui";
import { useStage } from "./Canvas";
import { project, type Card, type Stage, type View } from "./cards";
import { TILE } from "./film";
import { BUY, CHANNELS, CLUE, LIST, NOW, PRODUCTS, STORE } from "./facts";
import { ease, mix, part, say, useScene } from "./scroll";

const CLOTH: Record<string, number> = { JKT: TILE.gold, JNS: TILE.denim, TEE: TILE.blue };
const SKUS = STORE.products.map((p) => p.sku), STATES: Status[] = ["kept", "returned", "cancelled"], WAYS = CHANNELS.map((c) => c.name);
const PALE = [0.93, 0.95, 1] as const, RED = [1, 0.36, 0.3] as const, WHITE = [1, 1, 1] as const;
const around = (i: number, k: number) => ((i * 0.618034 * k) % 1);
/** Scatter with no pattern in it, but the same on every visit. */
const chance = (i: number, k: number) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
/** The twelve edges of a cube: middle, and the direction each one runs. */
const EDGES = [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [[0, a, b, 0], [a, 0, b, 1], [a, b, 0, 2]]));
type Spot = { x: number; y: number; z: number; roll: number; s: number };

/** Counts each order's place within its group, so groups stack into columns. */
const rank = (key: (o: (typeof STORE.orders)[number]) => string, first?: (o: (typeof STORE.orders)[number]) => number) => {
  const at = new Map<string, number>(), out: number[] = [];
  STORE.orders.map((o, i) => ({ o, i })).sort((a, b) => (first ? first(a.o) - first(b.o) : 0) || a.i - b.i).forEach(({ o, i }) => { const n = at.get(key(o)) ?? 0; out[i] = n; at.set(key(o), n + 1); });
  return out;
};
const inProduct = rank((o) => o.sku), inCell = rank((o) => o.sku + o.status), inWay = rank((o) => o.channel, (o) => STATES.indexOf(o.status));
const bought = (() => { const n = new Map<string, number>(); return STORE.orders.map((o) => { const l = LIST.find((x) => x.product.sku === o.sku), k = n.get(o.sku) ?? 0; if (!l || o.status !== "kept" || k >= l.add) return -1; n.set(o.sku, k + 1); return k; }); })();
const share = (n: number, of: number) => `${Math.round((n / of) * 100)}%`;
const total = PRODUCTS.reduce((s, p) => s + p.ordered, 0), kept = PRODUCTS.reduce((s, p) => s + p.stayed_sold, 0), cancelled = PRODUCTS.reduce((s, p) => s + p.cancelled, 0), cod = CHANNELS[0];

const SAYS = [
  [`${PRODUCTS[0].name} look like the winner`, `${total} orders from one clothes shop. ${PRODUCTS[0].ordered} are ${lower(PRODUCTS[0].name)}, more than anything else.`],
  [`But only ${PRODUCTS[0].stayed_sold} of ${PRODUCTS[0].ordered} stayed sold`, "Look at what happened next, and the winner changes."],
  ["Now turn it", "Product, outcome and how it was sold, all at once. Each side answers a different question."],
  [cod.cancelled === cancelled ? "Every cancelled order was cash on delivery" : `${cod.cancelled} of ${cancelled} cancelled orders were ${lower(cod.name)}`, `${CLUE.where}: only ${CLUE.stays_sold_percent}% stay sold. Everything else, ${CLUE.everything_else_percent}%.`],
  [`So buy ${BUY}`, `${rs(NOW.add.spend)}, with ${weekday(STORE.bill.due)}'s bill already set aside. That is data turned into a decision.`],
];
const PARTS = ["Product", "What happened next", "How it was sold", "Your cash"];
const cellKey = (o: (typeof STORE.orders)[number]) => o.sku + o.status + o.channel, inBox = rank(cellKey);

/** The first thing a visitor sees: every order in one shop, one card each. The cloud sorts itself, becomes a cube, turns, and ends as one answer. */
export function Landing() {
  const root = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), words = useRef<HTMLDivElement>(null), tags = useRef<HTMLDivElement>(null), dims = useRef<HTMLUListElement>(null), key = useRef<HTMLParagraphElement>(null), draw3d = useRef<Stage | null>(null);
  useStage(canvas, draw3d, [0.043, 0.09, 0.22]);
  useScene(root, () => {
    const text = [...words.current!.children] as HTMLElement[], labels = [...tags.current!.children] as HTMLElement[], steps = [...dims.current!.children] as HTMLElement[], born = performance.now();
    const cards: Card[] = STORE.orders.map((o) => ({ x: 0, y: 0, z: 0, w: 1, h: 1, roll: 0, turn: 0, tile: CLOTH[o.sku], paint: 0, color: o.status === "cancelled" ? RED : o.status === "returned" ? PALE : WHITE, grey: 0, alpha: 1 }));
    const frame: Card[] = EDGES.map(() => ({ x: 0, y: 0, z: 0, w: 1, h: 1, roll: 0, turn: 0, tile: TILE.sky, paint: 1, color: [0.72, 0.82, 1], grey: 0, alpha: 0 }));
    return (p, now) => {
      const W = innerWidth, H = innerHeight, phone = W < 760, intro = 1 - (1 - part(performance.now() - born, 0, 1700)) ** 4;
      const cw = phone ? Math.min(W / 21, H / 26) : Math.min(W / 27, H / 24), ch = cw * 1.28, gx = cw * 1.12, gy = ch * 1.1, base = H * (phone ? 0.14 : 0.165), gap = phone ? gx * 6.3 : gx * 7.4, deep = phone ? cw * 4.4 : cw * 5;
      const move = [[0.05, 0.17], [0.27, 0.37], [0.46, 0.56], [0.66, 0.76], [0.85, 0.94]].map(([a, b]) => [a, b - 0.04]);
      const wayCols = phone ? 8 : 11, wayGap = phone ? gx * 4.9 : gx * 7, box = cw * 5.1, tiny = 0.92;
      STORE.orders.forEach((o, i) => {
        const c = cards[i], sku = SKUS.indexOf(o.sku), st = STATES.indexOf(o.status), way = WAYS.indexOf(o.channel);
        const grid = (n: number, cols: number) => [((n % cols) - (cols - 1) / 2) * gx, base - Math.floor(n / cols) * gy];
        const [bx, by] = grid(inProduct[i], 5), [cx, cy] = grid(inCell[i], 5), [dx, dy] = grid(inWay[i], wayCols);
        // The cloud drifts in a wide ring at many depths, so the words in the middle stay clear.
        const a = (i + chance(i, 1) * 0.9) * 2.39996 + now * 0.045, far = -1150 * chance(i, 2) + 280, push = (1500 - far) / 1500, r = mix(phone ? 0.84 : 0.76, 1.3, chance(i, 3)), sx = Math.cos(a) * W * 0.5 * r, sy = Math.sin(a) * H * (phone ? 0.52 : 0.5) * r + Math.sin(now * 0.5 + i) * 8;
        // Inside the cube each group is a small block, four wide, stacked back from its face.
        const n = inBox[i], lx = ((n % 4) - 1.5) * gx * tiny, ly = (1 - (Math.floor(n / 4) % 3)) * gy * tiny * 0.92, lz = -Math.floor(n / 12) * cw * 0.7;
        const spots: Spot[] = [
          { x: sx * push * mix(1.7, 1, intro), y: sy * push * mix(1.7, 1, intro) - H * 0.02, z: far, roll: (chance(i, 4) - 0.5) * 1.2 + Math.sin(now * 0.3 + i) * 0.1, s: phone ? 2.6 : mix(1.8, 3.4, chance(i, 5) ** 2) },
          { x: (sku - 1) * gap + bx, y: by, z: 0, roll: 0, s: 1 },
          { x: (sku - 1) * gap + cx, y: cy, z: (1 - st) * deep, roll: 0, s: 1 },
          { x: (sku - 1) * box + lx, y: (st - 1) * box * 0.88 + ly, z: (way ? -0.75 : 0.75) * box + cw * 0.35 + lz, roll: 0, s: tiny },
          { x: (way ? 1 : -1) * wayGap + dx + (way ? 0 : -gx * (phone ? 0 : 1)), y: dy, z: 0, roll: 0, s: 1 },
          bought[i] >= 0 ? { x: (bought[i] - (LIST[LIST.findIndex((l) => l.product.sku === o.sku)].add - 1) / 2) * cw * (phone ? 2.4 : 2.75), y: (sku ? 1 : -1) * cw * (phone ? 1.9 : 2.1), z: 0, roll: 0, s: phone ? 2.1 : 2.45 } : { x: Math.cos(a) * W * 0.9, y: -H * 0.9 + Math.sin(a) * H * 0.2, z: 300, roll: a, s: 1 },
        ];
        let s = spots[0], lift = 0;
        move.forEach(([from, to], k) => {
          const t = part(p, from + around(i, 11) * 0.04, to + around(i, 11) * 0.04), e = ease(t), n = spots[k + 1];
          if (t <= 0) return;
          lift = Math.sin(e * Math.PI) * 160 * (0.4 + around(i, 7));
          s = { x: mix(s.x, n.x, e), y: mix(s.y, n.y, e), z: mix(s.z, n.z, e), roll: mix(s.roll, n.roll, e), s: mix(s.s, n.s, e) };
        });
        c.x = s.x; c.y = s.y; c.z = s.z + lift; c.roll = s.roll; c.w = cw * s.s; c.h = ch * s.s;
        c.paint = st ? part(p, 0.29, 0.36) * 0.86 : 0;
        c.alpha = intro * (bought[i] < 0 ? 1 - part(p, 0.88, 0.92) : 1);
      });
      const b = ease(part(p, 0.05, 0.17)), c = ease(part(p, 0.27, 0.37)), q = ease(part(p, 0.46, 0.57)), d = ease(part(p, 0.64, 0.76));
      // In the cube the camera goes most of the way round and comes back to the front for the next answer.
      const turn = q * (1 - d), yaw = mix(mix(mix(0, -0.16, b), phone ? -0.42 : -0.52, c), mix(-0.6, 0.75, ease(part(p, 0.5, 0.66))), q) * (1 - d) + Math.sin(now * 0.25) * 0.03;
      const v: View = { yaw, pitch: mix(mix(mix(0, 0.06, b), phone ? 0.42 : 0.36, c), 0.34, q) * (1 - d), x: 0, y: mix(0, H * (phone ? 0.075 : 0.085), b) + turn * H * 0.01, zoom: mix(1, mix(phone ? 0.8 : 0.94, phone ? 0.68 : 0.7, turn), c * (1 - d)), fog: mix(0.62, 0.35, b), depth: 1400 };
      const line = turn * part(p, 0.5, 0.55) * 0.5;
      EDGES.forEach(([x, y, z, dir], i) => { const e = frame[i], hy = box * 1.36, hx = box * 1.52, w = 1.6 / v.zoom; e.x = x * hx; e.y = y * hy; e.z = z * hx; e.w = dir === 1 ? w : hx * 2; e.h = dir === 1 ? hy * 2 : w; e.turn = dir === 2 ? Math.PI / 2 : 0; e.alpha = line; });
      draw3d.current?.draw(line > 0.01 ? [...cards, ...frame] : cards, v);
      // Labels are real text, carried along by the same camera.
      labels.forEach((l, i) => {
        const product = i < SKUS.length, at = product ? project(v, (i - 1) * gap, base + ch * 1.15, c * (1 - d) * deep) : project(v, (i === SKUS.length ? -1 : 1) * wayGap - (i === SKUS.length && !phone ? gx : 0), base + ch * 1.15, 0);
        const on = product ? part(p, 0.13, 0.17) * (1 - part(p, 0.44, 0.47)) : part(p, 0.73, 0.76) * (1 - part(p, 0.83, 0.86));
        l.style.opacity = on.toFixed(3);
        l.style.transform = `translate(-50%, 0) translate(${(W / 2 + at.x).toFixed(1)}px, ${(H / 2 + at.y).toFixed(1)}px)`;
        if (product) { (l.children[1] as HTMLElement).style.opacity = (1 - part(p, 0.28, 0.31)).toFixed(2); (l.children[2] as HTMLElement).style.opacity = part(p, 0.32, 0.35).toFixed(2); }
      });
      dims.current!.style.opacity = part(p, 0.05, 0.1).toFixed(3);
      for (const [i, el] of steps.entries()) el.style.opacity = p > [0.07, 0.29, 0.48, 0.86][i] ? "1" : "0.38";
      key.current!.style.opacity = (part(p, 0.32, 0.37) * (1 - part(p, 0.83, 0.86))).toFixed(3);
      say(text[0], p, -1, -0.5, 0.03, 0.075);
      say(text[1], p, 0.12, 0.17, 0.25, 0.29);
      say(text[2], p, 0.31, 0.36, 0.44, 0.48);
      say(text[3], p, 0.5, 0.55, 0.62, 0.66);
      say(text[4], p, 0.71, 0.76, 0.83, 0.87);
      say(text[5], p, 0.9, 0.95);
    };
  });
  return (
    <section ref={root} id="top" data-dark="0" className="bg-night text-white motion-safe:h-[1000vh]">
      <div className="relative overflow-hidden motion-safe:sticky motion-safe:top-0 motion-safe:h-svh">
        <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full motion-reduce:hidden" />
        <div ref={words} className="relative z-10 motion-safe:h-full motion-reduce:mx-auto motion-reduce:max-w-[900px] motion-reduce:space-y-16 motion-reduce:px-5 motion-reduce:py-32">
          <div className="grid place-content-center justify-items-center px-6 text-center motion-safe:absolute motion-safe:inset-0">
            <h1 className="max-w-[12ch] t-hero">See your business from every side</h1>
            <p className="mt-6 max-w-[40ch] t-lead max-md:max-w-[29ch] !text-white/75">Vyom is an AI intelligence layer for small and medium businesses. It gives owners a clear view across every dimension, so they can decide with confidence.</p>
            <Link href="/shop?shop=clothes" className="mt-8 inline-flex h-13 items-center rounded-full bg-white px-7 text-[17px] font-semibold text-ink transition-transform active:scale-[0.98]">Open a sample business</Link>
          </div>
          {SAYS.map(([big, small], i) => <div key={big} className={cx("px-5 text-center motion-safe:invisible motion-safe:absolute motion-safe:inset-x-0 motion-safe:top-[max(84px,11%)]", i === 2 && "motion-reduce:hidden")}><h2 className="mx-auto max-w-[24ch] t-title text-balance">{big}</h2><p className="mx-auto mt-3 max-w-[64ch] t-lead !text-white/70">{small}</p>{i === 1 && <div className="mx-auto mt-6 hidden max-w-[560px] space-y-3 text-left motion-reduce:block">{PRODUCTS.map((g) => <div key={g.name}><p className="mb-1 flex justify-between"><span>{g.name}</span><span className="num">{share(g.stayed_sold, g.ordered)} stayed sold</span></p><Split of={{ kept: g.stayed_sold, returned: g.sent_back, cancelled: g.cancelled }} /></div>)}</div>}</div>)}
        </div>
        <div ref={tags} aria-hidden className="pointer-events-none absolute left-0 top-0 z-10 motion-reduce:hidden">{[...SKUS.map((s) => { const n = STORE.products.find((p) => p.sku === s)!.name, g = PRODUCTS.find((x) => x.name === n)!; return [n, String(g.ordered), share(g.stayed_sold, g.ordered)]; }), ...CHANNELS.map((c) => [c.name, String(c.ordered), ""])].map(([a, n, k]) => <p key={a} className="num absolute grid whitespace-nowrap rounded-[8px] bg-night/80 px-2.5 py-0.5 text-center opacity-0"><span className="text-[clamp(14px,1.3vw,20px)] font-medium text-white/75">{a}</span><b className="col-start-1 row-start-2 text-[clamp(24px,2.7vw,42px)] font-semibold leading-[1.1] tracking-[-0.02em]">{n}</b>{k && <b className="col-start-1 row-start-2 text-[clamp(24px,2.7vw,42px)] font-semibold leading-[1.1] tracking-[-0.02em] opacity-0">{k}</b>}</p>)}</div>
        <div className="absolute inset-x-0 bottom-[4.5%] z-10 px-4 motion-reduce:hidden">
          <p ref={key} className="mb-4 flex flex-wrap justify-center gap-x-6 gap-y-1 text-[15px] max-md:gap-x-3.5 max-md:text-[13px] text-white/80 opacity-0">{([["Stayed sold", `linear-gradient(120deg,#d99a3a,#5c8389 50%,#3f97bb)`, kept], ["Sent back", "#edf2ff", PRODUCTS.reduce((s, p) => s + p.sent_back, 0)], ["Cancelled", "#ff5c4d", cancelled]] as const).map(([n, look, q]) => <span key={n} className="flex items-center gap-2"><i className="h-3 w-3 rounded-[3px]" style={{ background: look }} />{n} <span className="num text-white/60">{q}</span></span>)}</p>
          <ul ref={dims} className="flex opacity-0 flex-wrap justify-center gap-x-[clamp(10px,2.6vw,40px)] gap-y-1 text-[clamp(12px,1.15vw,17px)] font-medium">{PARTS.map((d) => <li key={d} className="transition-opacity duration-300">{d}</li>)}</ul>
        </div>
      </div>
    </section>
  );
}
