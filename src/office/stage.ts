import { GLOW, type Dots, type Scene } from "@/lib/shapes";

/** Draws the dots and moves them from one shape to the next. It keeps its own clock, so React only hears about what changed. */
type Spot = { x: number; y: number; k: number };
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), mix = (a: number, b: number, t: number) => a + (b - a) * t, clamp = (v: number) => Math.max(0, Math.min(1, v));
const STILL = { yaw: 0, pitch: 0 }, ROOM = { space: { yaw: -0.62, pitch: 0.3 }, skyline: { yaw: -0.52, pitch: 0.5 } }, MOVE = 1500, NIGHT = "11,23,56";

function sprite(hue: string) {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, `${hue}70`); r.addColorStop(0.35, `${hue}26`); r.addColorStop(1, `${hue}00`);
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return c;
}

export class Stage {
  hover = -1; held = -1; until = Infinity;
  private g: CanvasRenderingContext2D; private w = 1; private h = 1; private inset = { top: 0, bottom: 0, side: 0 };
  private from = new Float32Array(0); private now = new Float32Array(0); private size = new Float32Array(0); private was = new Float32Array(0); private seen = new Float32Array(0); private flash = new Float32Array(0); private sx = new Float32Array(0); private sy = new Float32Array(0);
  private scene: Scene | null = null; private hues: Uint8Array = new Uint8Array(0); private day: Int32Array = new Int32Array(0); private began = -1e9; private raf = 0; private last = 0; private clock = 0;
  private yaw = 0; private pitch = 0; private turn = { yaw: 0, pitch: 0 }; private speed = 0; private drag: { x: number; y: number; yaw: number; pitch: number; far: number } | null = null; private touched = false;
  private glows = GLOW.map(sprite); private member: Uint8Array | null = null; private lit = -2; private family = "sans-serif";

  constructor(private canvas: HTMLCanvasElement, private still: boolean) { this.g = canvas.getContext("2d")!; this.raf = requestAnimationFrame(this.tick); }
  stop() { cancelAnimationFrame(this.raf); }

  resize(w: number, h: number, inset: { top: number; bottom: number; side: number }) {
    const d = Math.min(2, devicePixelRatio || 1); this.w = w; this.h = h; this.inset = inset;
    if (this.canvas.width !== Math.round(w * d) || this.canvas.height !== Math.round(h * d)) { this.canvas.width = Math.round(w * d); this.canvas.height = Math.round(h * d); }
    this.g.setTransform(d, 0, 0, d, 0, 0); this.family = getComputedStyle(this.canvas).fontFamily;
  }
  /** How wide the picture may be, when half its height is 1. */
  get wide() { return Math.max(0.62, Math.min(2.7, (this.w - this.inset.side * 2) / Math.max(1, this.h - this.inset.top - this.inset.bottom))); }

  show(scene: Scene, dots: Dots, hues: Uint8Array, day: Int32Array) {
    const n = dots.rows.length, fresh = this.now.length !== n * 3, shape = this.scene?.shape;
    if (fresh) {
      this.now = new Float32Array(n * 3); this.size = new Float32Array(n); this.seen = new Float32Array(n); this.flash = new Float32Array(n); this.sx = new Float32Array(n); this.sy = new Float32Array(n);
      // The first time, dots come in from a wide, loose cloud.
      for (let i = 0; i < n; i++) { const a = i * 2.39996, r = 1.2 + ((i * 7919) % 97) / 97; this.now[i * 3] = Math.cos(a) * r * 1.5; this.now[i * 3 + 1] = Math.sin(a) * r; this.now[i * 3 + 2] = (((i * 104729) % 101) / 101 - 0.5) * 2; }
    }
    this.from = this.now.slice(); this.was = this.size.slice(); this.scene = scene; this.hues = hues; this.day = day; this.began = this.still ? -1e9 : performance.now(); this.hover = -1; this.lit = -2;
    if (fresh || shape !== scene.shape) { this.held = -1; this.touched = false; this.speed = 0; this.turn = { ...(scene.shape === "space" || scene.shape === "skyline" ? ROOM[scene.shape] : STILL) }; if (Math.abs(this.yaw) > Math.PI) this.yaw %= Math.PI * 2; if (fresh || this.still) { this.yaw = this.turn.yaw; this.pitch = this.turn.pitch; } }
  }
  paint(hues: Uint8Array) { this.hues = hues; }

  private spot(x: number, y: number, z: number, out: Spot) {
    const lift = this.scene?.shape === "skyline" ? 0.16 : this.scene?.box ? 0.05 : 0, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), x1 = x * cy + z * sy, z1 = z * cy - x * sy, y1 = y * cp - z1 * sp, z2 = z1 * cp + y * sp, k = 4.4 / (4.4 - z2), s = (this.h - this.inset.top - this.inset.bottom) / 2;
    out.x = this.w / 2 + x1 * k * s; out.y = this.inset.top + s * (1 - lift) - y1 * k * s; out.k = k; return out;
  }
  private get solid() { return !!this.scene?.box; }

  private tick = (time: number) => {
    this.raf = requestAnimationFrame(this.tick);
    const s = this.scene, dt = Math.min(50, time - this.last || 16); this.last = time;
    if (!s) return;
    if (!this.still) this.clock += dt;
    const g = this.g, n = this.size.length, p: Spot = { x: 0, y: 0, k: 1 }, since = time - this.began, near = this.still ? 1 : 1 - 0.9 ** (dt / 16.7);
    // The room sways slowly until someone takes hold of it.
    if (this.solid && !this.drag) { if (Math.abs(this.speed) > 0.0001) { this.turn.yaw += this.speed * dt; this.speed *= 0.95 ** (dt / 16.7); } const sway = this.touched || this.still ? 0 : Math.sin(this.clock / 5200) * 0.42; this.yaw += (this.turn.yaw + sway - this.yaw) * near; } else this.yaw += (this.turn.yaw - this.yaw) * (this.drag ? 1 : near);
    this.pitch += (this.turn.pitch - this.pitch) * near;
    g.clearRect(0, 0, this.w, this.h);
    const settle = clamp((since - 500) / 900), focus = this.held >= 0 ? this.held : this.hover;
    this.back(s, settle, focus);
    if (focus !== this.lit) { this.lit = focus; this.member = focus < 0 ? null : this.members(focus); }

    const f = s.flow, legs = f ? f.xs.length - 1 : 0;
    for (let i = 0; i < n; i++) {
      const j = i * 3, on = s.on[i] === 1 && this.day[i] <= this.until, k = ease(clamp((since - (i % 97) * 6) / (MOVE - 582)));
      let tx = s.pos[j], ty = s.pos[j + 1], show = 1; const tz = s.pos[j + 2];
      if (f && legs > 0) {
        const at = ((i * 0.6180339887) % 1 + this.clock * 0.000052) % 1, u = at * legs, leg = Math.min(legs - 1, Math.floor(u)), v = u - leg, e = v * v * (3 - 2 * v);
        tx = mix(f.xs[leg], f.xs[leg + 1], v); ty = mix(f.out[leg][i], f.into[leg + 1][i], e); show = clamp(Math.min(at, 1 - at) * 40);
      }
      if (on && this.seen[i] < 0.02 && this.until !== Infinity) this.flash[i] = 1;
      this.seen[i] += ((on ? show : 0) - this.seen[i]) * (this.still ? 1 : 1 - 0.86 ** (dt / 16.7)); this.flash[i] *= 0.93 ** (dt / 16.7);
      // On the way, each dot swings out of the picture a little and back in.
      const out = Math.sin(k * Math.PI) * (((i * 31) % 17) / 17 - 0.3) * 0.7, x = mix(this.from[j], tx, k), y = mix(this.from[j + 1], ty, k), z = mix(this.from[j + 2], tz, k) + (k > 0 && k < 1 ? out : 0);
      this.now[j] = x; this.now[j + 1] = y; this.now[j + 2] = z; this.size[i] = mix(this.was[i], s.size[i], k);
      this.spot(x, y, z, p); this.sx[i] = p.x; this.sy[i] = p.y;
    }
    const unit = (this.h - this.inset.top - this.inset.bottom) / 2, faint = (i: number) => (this.member && !this.member[i] ? 0.13 : 1);
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < n; i++) { const a = this.seen[i] * faint(i); if (a < 0.03) continue; const r = Math.max(3, this.size[i] * unit * 3.1) * (1 + this.flash[i] * 1.6); g.globalAlpha = Math.min(1, a * 0.75 + this.flash[i] * 0.5); g.drawImage(this.glows[this.hues[i]], this.sx[i] - r, this.sy[i] - r, r * 2, r * 2); }
    g.globalCompositeOperation = "source-over";
    for (let h = 0; h < GLOW.length; h++) {
      g.fillStyle = GLOW[h];
      for (let i = 0; i < n; i++) { if (this.hues[i] !== h) continue; const a = this.seen[i] * faint(i); if (a < 0.03) continue; const r = Math.max(0.9, this.size[i] * unit * 0.92); g.globalAlpha = a; g.beginPath(); g.arc(this.sx[i], this.sy[i], r, 0, 6.2832); g.fill(); }
    }
    g.globalAlpha = 1;
    this.front(s, settle, focus);
  };

  private members(focus: number) {
    const s = this.scene!, m = new Uint8Array(s.of.length), g = s.groups[focus];
    if (!s.flow) { for (let i = 0; i < m.length; i++) m[i] = s.of[i] === focus ? 1 : 0; return m; }
    // In the flow a row passes through many places: it belongs to one if its line runs through it.
    const c = s.flow.xs.findIndex((x) => Math.abs(x - g.at[0]) < 1e-6), hi = g.at[1] + g.r + 1e-4, lo = g.at[1] - g.r - 1e-4, y = s.flow.out[c];
    for (let i = 0; i < m.length; i++) m[i] = s.on[i] && y[i] <= hi && y[i] >= lo ? 1 : 0;
    return m;
  }

  private back(s: Scene, a: number, focus: number) {
    const g = this.g, p: Spot = { x: 0, y: 0, k: 1 }, q: Spot = { x: 0, y: 0, k: 1 };
    if (s.box) {
      const [hx, hy, hz] = s.box.half, line = (x: number, y: number, z: number, u: number, v: number, w: number, o: number) => { this.spot(x, y, z, p); this.spot(u, v, w, q); g.strokeStyle = `rgba(150,180,255,${o * a})`; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); };
      g.lineWidth = 1;
      const steps = (axis: { ticks: { at: number }[] } | undefined, h: number) => (axis ? Array.from({ length: axis.ticks.length + 1 }, (_, i) => -h + (i * 2 * h) / axis.ticks.length) : [-h, h]);
      for (const x of steps(s.box.x, hx)) line(x, -hy, -hz, x, -hy, hz, 0.2);
      for (const z of steps(s.box.z, hz)) line(-hx, -hy, z, hx, -hy, z, 0.2);
      if (s.box.y) for (const y of steps(s.box.y, hy).slice(1)) { const [bx, bz] = this.far(hx, hz); line(bx, y, -hz, bx, y, hz, 0.1); line(-hx, y, bz, hx, y, bz, 0.1); }
      if (s.shape === "space") for (const [x, z] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]) line(x, -hy, z, x, hy, z, 0.16);
    }
    if (s.flow) {
      const lit = focus >= 0 ? s.groups[focus] : null;
      for (const e of s.flow.streams) {
        const touches = !lit || (Math.abs(e.x0 - lit.at[0]) < 1e-6 && Math.abs((e.a[0] + e.a[1]) / 2 - lit.at[1]) <= lit.r) || (Math.abs(e.x1 - lit.at[0]) < 1e-6 && Math.abs((e.b[0] + e.b[1]) / 2 - lit.at[1]) <= lit.r);
        const [a0, a1, b0, b1] = [[e.x0, e.a[0]], [e.x0, e.a[1]], [e.x1, e.b[0]], [e.x1, e.b[1]]].map(([x, y]) => ({ ...this.spot(x, y, 0, p) })), mid = (a0.x + b0.x) / 2;
        g.fillStyle = e.bad ? `rgba(240,138,60,${(touches ? 0.24 : 0.05) * a})` : `rgba(110,150,255,${(touches ? 0.15 : 0.04) * a})`;
        g.beginPath(); g.moveTo(a0.x, a0.y); g.bezierCurveTo(mid, a0.y, mid, b0.y, b0.x, b0.y); g.lineTo(b1.x, b1.y); g.bezierCurveTo(mid, b1.y, mid, a1.y, a1.x, a1.y); g.fill();
      }
      for (const n of s.groups) { this.spot(n.at[0], n.at[1] + n.r, 0, p); this.spot(n.at[0], n.at[1] - n.r, 0, q); g.fillStyle = `rgba(220,230,255,${0.9 * a})`; g.beginPath(); g.roundRect(p.x - 2.5, p.y, 5, Math.max(2, q.y - p.y), 2.5); g.fill(); }
    }
    for (const l of s.paths) { g.strokeStyle = `rgba(150,180,255,${0.2 * a})`; g.lineWidth = 1; g.beginPath(); for (let i = 0; i < l.length; i += 3) { this.spot(l[i], l[i + 1], l[i + 2], p); if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); } g.stroke(); }
    if (s.shape === "clusters") s.groups.forEach((c, i) => { this.spot(...c.at, p); const r = c.r * (this.h - this.inset.top - this.inset.bottom) / 2; g.strokeStyle = `rgba(150,180,255,${(i === focus ? 0.8 : 0.2) * a})`; g.lineWidth = i === focus ? 1.5 : 1; g.beginPath(); g.arc(p.x, p.y, r, 0, 6.2832); g.stroke(); });
  }
  /** The two walls at the back. */
  private far(hx: number, hz: number): [number, number] { const x = -Math.sin(this.yaw), z = Math.cos(this.yaw); return [x > 0 ? -hx : hx, z > 0 ? -hz : hz]; }

  private text(t: string, x: number, y: number, o: { align?: CanvasTextAlign; size?: number; weight?: number; alpha: number; halo?: boolean; hue?: string }) {
    const g = this.g; g.font = `${o.weight ?? 500} ${o.size ?? 13}px ${this.family}`; g.textAlign = o.align ?? "center"; g.textBaseline = "middle";
    const w = g.measureText(t).width, left = o.align === "left" ? 0 : o.align === "right" ? w : w / 2, at = Math.max(8 + left, Math.min(this.w - 8 - w + left, x));
    g.globalAlpha = o.alpha;
    if (o.halo !== false) { g.lineJoin = "round"; g.lineWidth = 5; g.strokeStyle = `rgba(${NIGHT},.86)`; g.strokeText(t, at, y); }
    g.fillStyle = o.hue ?? "#e8eeff"; g.fillText(t, at, y); g.globalAlpha = 1;
  }

  private front(s: Scene, a: number, focus: number) {
    const g = this.g, p: Spot = { x: 0, y: 0, k: 1 }, q: Spot = { x: 0, y: 0, k: 1 }, small = this.w < 560, size = small ? 11.5 : 13, cut = (t: string) => (small && t.length > 13 ? `${t.slice(0, 12)}…` : t);
    if (a <= 0) return;
    if (s.box) {
      const [hx, hy, hz] = s.box.half, [bx, bz] = this.far(hx, hz), fx = -bx, fz = -bz;
      // Names stand along the edges nearest the reader, whichever way the room is turned.
      const along = (axis: { name: string; ticks: { text: string; at: number }[] }, at: (v: number) => [number, number, number]) => {
        this.spot(...at(axis.ticks[0].at), p); this.spot(...at(axis.ticks.at(-1)!.at + 0.001), q); const flat = Math.hypot(q.x - p.x, q.y - p.y) / Math.max(1, axis.ticks.length - 1), every = Math.max(1, Math.ceil((small ? 19 : 22) / Math.max(1, flat))), mid = this.spot(0, -hy, 0, { x: 0, y: 0, k: 1 }).x;
        if (axis.ticks.length > 1 && flat < 7) return;
        axis.ticks.forEach((k, i) => { if (i % every) return; this.spot(...at(k.at), p); const right = p.x >= mid; this.text(cut(k.text), p.x + (right ? 9 : -9), p.y + 9, { align: right ? "left" : "right", size, alpha: a * 0.92 }); });
      };
      along(s.box.x, (v) => [v, -hy, fz]);
      if (s.box.z) along(s.box.z, (v) => [fx, -hy, v]);
      if (s.box.y) { const edge = ([[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]] as const).map(([x, z]) => ({ x, z, at: this.spot(x, 0, z, { x: 0, y: 0, k: 1 }).x })).sort((m, n) => m.at - n.at)[0]; for (const k of s.box.y.ticks) { this.spot(edge.x, k.at, edge.z, p); this.text(cut(k.text), p.x - 9, p.y, { align: "right", size, alpha: a * 0.92 }); } }
    }
    const mark = focus >= 0 ? focus : this.until === Infinity && s.box ? s.hot : -1;
    if (mark >= 0 && !s.flow && s.shape !== "clusters") {
      const c = s.groups[mark], unit = (this.h - this.inset.top - this.inset.bottom) / 2; this.spot(...c.at, p);
      if (s.shape !== "skyline") { const beat = this.still || focus >= 0 ? 0 : (Math.sin(this.clock / 420) + 1) * 2; g.strokeStyle = `rgba(255,255,255,${0.85 * a})`; g.lineWidth = 1.5; g.beginPath(); g.arc(p.x, p.y, c.r * unit * p.k + 5 + beat, 0, 6.2832); g.stroke(); }
      else { this.spot(c.at[0], -s.box!.half[1] + (c.at[1] + s.box!.half[1]) * 2, c.at[2], p); g.strokeStyle = `rgba(255,255,255,${0.85 * a})`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(p.x, p.y - 5); g.lineTo(p.x, p.y - 20); g.stroke(); this.text(c.n.toLocaleString("en-IN"), p.x, p.y - 30, { size: 15, weight: 600, alpha: a, hue: "#fff" }); }
    }
    for (const l of s.labels) {
      this.spot(...l.at, p); const c = l.group === undefined ? null : s.groups[l.group], dull = focus >= 0 && c && l.group !== focus && !s.flow ? 0.35 : 1;
      if (s.flow && c) {
        const end = Math.abs(c.at[0] - s.flow.xs.at(-1)!) < 1e-6 && s.flow.xs.length > 1, h = c.r * (this.h - this.inset.top - this.inset.bottom); if (h < 3 && l.group !== focus) continue;
        this.text(cut(l.text), p.x + (end ? -10 : 10), p.y - (h > 34 ? 8 : 0), { align: end ? "right" : "left", size: small ? 12 : 14, weight: 600, alpha: a }); if (h > 34) this.text(c.n.toLocaleString("en-IN"), p.x + (end ? -10 : 10), p.y + 9, { align: end ? "right" : "left", size, alpha: a * 0.8 });
      } else if (c) { const r = c.r * (this.h - this.inset.top - this.inset.bottom) / 2, share = s.groups.reduce((t, x) => t + x.value, 0) || 1; if (r > 15 || l.group === focus) { this.text(cut(l.text), p.x, p.y - (r > 30 ? 8 : 0), { size: r > 60 ? 17 : size, weight: 600, alpha: a * dull }); if (r > 30) this.text(`${Math.round((c.value / share) * 100)}%`, p.x, p.y + 11, { size, alpha: a * dull }); } }
      else this.text(small && s.shape === "spiral" && Math.hypot(l.at[0], l.at[1]) > 0.1 ? l.text.slice(0, 3) : l.text, p.x, p.y, { size, alpha: a * 0.92 });
    }
    if (s.flow) s.flow.heads.forEach((t, i) => { this.spot(s.flow!.xs[i], 0.96, 0, p); this.text(cut(t), p.x, p.y, { align: i === 0 ? "left" : i === s.flow!.xs.length - 1 ? "right" : "center", size, alpha: a * 0.75 }); });
  }

  /** Which group is under the pointer. */
  find(x: number, y: number) {
    const s = this.scene; if (!s) return -1;
    if (s.flow) { const p: Spot = { x: 0, y: 0, k: 1 }; let best = -1, near = 90; s.groups.forEach((g, i) => { this.spot(...g.at, p); const h = g.r * (this.h - this.inset.top - this.inset.bottom) / 2 + 8, d = Math.abs(p.x - x); if (d < near && Math.abs(p.y - y) < h) { near = d; best = i; } }); return best; }
    let best = -1, near = 26 ** 2;
    for (let i = 0; i < this.sx.length; i++) { if (this.seen[i] < 0.4 || s.of[i] < 0) continue; const d = (this.sx[i] - x) ** 2 + (this.sy[i] - y) ** 2; if (d < near) { near = d; best = s.of[i]; } }
    return best;
  }
  grab(x: number, y: number) { this.drag = { x, y, yaw: this.turn.yaw = this.yaw, pitch: this.turn.pitch, far: 0 }; this.speed = 0; }
  pull(x: number, y: number) {
    const d = this.drag; if (!d) return false;
    d.far = Math.max(d.far, Math.hypot(x - d.x, y - d.y));
    if (this.solid && d.far > 4) { const was = this.turn.yaw; this.touched = true; this.turn.yaw = d.yaw + (x - d.x) * 0.007; this.speed = Math.max(-0.004, Math.min(0.004, (this.turn.yaw - was) / 16)); this.turn.pitch = Math.max(0.05, Math.min(1.25, d.pitch + (y - d.y) * 0.005)); }
    return d.far > 4;
  }
  /** True when it was a press and not a drag. */
  drop() { const d = this.drag; this.drag = null; if (this.still) this.speed = 0; return !!d && d.far <= 4; }
  nudge(yaw: number, pitch: number) { if (!this.solid) return; if (!this.touched) this.turn.yaw = this.yaw; this.touched = true; this.turn.yaw += yaw; this.turn.pitch = Math.max(0.05, Math.min(1.25, this.turn.pitch + pitch)); }
}
