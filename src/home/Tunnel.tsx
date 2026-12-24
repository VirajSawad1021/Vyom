"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Mark } from "@/office/icons";
import { COLS, film, ROWS, TILE } from "./film";
import { calm, ease, mix, part, useScene } from "./scroll";

const DEEP = 20;
/** Screens on each ring: two high on both sides, four across the ceiling and the floor. */
const RING = 12;
/** Ordered so warm sits next to cool. Plain cloth is left out: from the inside it reads as a blank wall. */
const SHOW = [TILE.neon, TILE.peaks, TILE.needle, TILE.rider, TILE.gold, TILE.city, TILE.coins, TILE.dawn, TILE.shop, TILE.tunnel, TILE.clouds, TILE.parcel, TILE.denim, TILE.tape];

const VERT = `#version 300 es
precision highp float;
in vec2 a_uv; in vec2 a_id;
uniform float u_cam,u_wide,u_focal,u_bend; uniform vec2 u_sway; uniform float u_show[${SHOW.length}];
out vec2 v_uv; flat out float v_tile; out float v_z; flat out float v_on;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){
  float slot = a_id.y, ring = a_id.x + floor(u_cam), gap = .035;
  float along = a_uv.x*(1.-gap*1.2)+gap*.6, across = a_uv.y*(1.-gap*2.)+gap;
  float z = (a_id.x + along - fract(u_cam))*1.6;
  vec2 p;
  if (slot<2.) p = vec2(-1.8*u_wide, .9-(slot+across)*.9);
  else if (slot<4.) p = vec2(1.8*u_wide, .9-(slot-2.+across)*.9);
  else p = vec2(((mod(slot,4.)+across)*.9-1.8)*u_wide, slot<8. ? .9 : -.9);
  float w = z+u_cam*1.6, roll = u_bend*(sin(w*.05)*.5+z*.012);
  p = mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*p;
  p += vec2(sin(w*.17)-sin(u_cam*.272), cos(w*.13)-cos(u_cam*.208))*z*.055*u_bend;
  p -= u_sway*(.35+z*.02);
  float n = .04, f = 60.;
  gl_Position = vec4(p*vec2(u_focal,1.35), (f+n)/(f-n)*z-2.*f*n/(f-n), z);
  // The right wall runs the other way, so signs read correctly on both.
  v_uv = vec2(slot>=2. && slot<4. ? 1.-a_uv.x : a_uv.x, a_uv.y);
  v_tile = u_show[int(mod(ring*5.+slot*3.+floor(ring/6.)*3., ${SHOW.length}.))];
  v_on = step(.14, hash(vec2(slot*3.1,ring*1.7)));
  v_z = z;
}`;
const FRAG = `#version 300 es
precision highp float;
in vec2 v_uv; flat in float v_tile; in float v_z; flat in float v_on;
uniform sampler2D u_tex; uniform float u_speed,u_alpha,u_hole;
out vec4 o;
vec3 tap(vec2 uv){ return texture(u_tex,(vec2(mod(v_tile,${COLS}.),floor(v_tile/${COLS}.))+clamp(uv,.01,.99))/vec2(${COLS}.,${ROWS}.)).rgb; }
void main(){
  if (v_on<.5) discard;
  vec3 c = vec3(0.);
  // Fast scrolling smears the pictures along the tunnel, and pulls their colours slightly apart.
  for (int i=0;i<9;i++){ vec2 d = vec2((float(i)/8.-.5)*u_speed*.32,0.); c += vec3(tap(v_uv+d*1.3).r, tap(v_uv+d).g, tap(v_uv+d*.7).b); }
  c /= 9.;
  c = mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.12)*1.12;
  vec2 k = max(vec2(.05)-min(v_uv,1.-v_uv)*vec2(1.6,.9),0.);
  float edge = 1.-smoothstep(.044,.05,length(k));
  float fog = exp(-v_z*.1)*smoothstep(${(DEEP * 1.6).toFixed(1)},${(DEEP * 1.05).toFixed(1)},v_z)*smoothstep(0.,.7,v_z)*(1.-u_hole*smoothstep(1.6,8.,v_z));
  float a = fog*edge*u_alpha;
  o = vec4(c*a,a);
}`;

function tunnel(cv: HTMLCanvasElement) {
  const gl = cv.getContext("webgl2", { alpha: false, antialias: true });
  if (!gl) return null;
  const prog = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(prog)); return null; }
  gl.useProgram(prog);
  // Each screen is cut along its depth, so it bends with the tunnel.
  const quad = Array.from({ length: 10 }, (_, i) => [i / 10, 0, (i + 1) / 10, 0, i / 10, 1, i / 10, 1, (i + 1) / 10, 0, (i + 1) / 10, 1]).flat();
  // Far screens first, so near ones cover them.
  const ids = Array.from({ length: DEEP * RING }, (_, i) => [DEEP - 1 - Math.floor(i / RING), i % RING]).flat();
  for (const [name, data, every] of [["a_uv", quad, 0], ["a_id", ids, 1]] as const) {
    const at = gl.getAttribLocation(prog, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(at, every);
  }
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.clearColor(0.024, 0.043, 0.106, 1);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const spot = Object.fromEntries(["u_cam", "u_wide", "u_focal", "u_bend", "u_sway", "u_speed", "u_alpha", "u_hole"].map((n) => [n, gl.getUniformLocation(prog, n)]));
  gl.uniform1fv(gl.getUniformLocation(prog, "u_show"), SHOW);
  let ready = false;
  return {
    picture(src: TexImageSource) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src); ready = true; },
    draw(v: { cam: number; bend: number; speed: number; alpha: number; hole: number }, sway: number[]) {
      const w = cv.clientWidth, h = cv.clientHeight, k = Math.min(1.5, devicePixelRatio || 1), W = Math.round(w * k), H = Math.round(h * k);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; gl.viewport(0, 0, W, H); }
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!ready) return;
      gl.uniform1f(spot.u_wide, Math.max(0.5, Math.min(1, w / h / 1.6)));
      gl.uniform1f(spot.u_focal, (1.35 * h) / w);
      gl.uniform2f(spot.u_sway, sway[0], sway[1]);
      for (const [n, x] of Object.entries(v)) gl.uniform1f(spot[`u_${n}`], x);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 60, DEEP * RING);
    },
    end: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
}

/** The last flight: down a winding tunnel of the shop's day, until it straightens and the invitation comes out of the dark. */
export function Tunnel() {
  const root = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), words = useRef<HTMLDivElement>(null), viewRef = useRef<ReturnType<typeof tunnel>>(null), aim = useRef([0, 0]);

  useEffect(() => {
    if (calm()) return;
    // A canvas can only be set up once, so each mount gets a fresh one.
    const holder = canvas.current!, cv = holder.cloneNode() as HTMLCanvasElement;
    cv.style.display = "block";
    holder.after(cv);
    const view = (viewRef.current = tunnel(cv)), clips = film(), still = new Image();
    still.onload = () => { if (clips.video.readyState < 2) view?.picture(still); };
    still.src = "/film/clips.jpg";
    let on = false;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting === on) return; on = e.isIntersecting; if (on) clips.play(); else clips.stop(); }, { rootMargin: "20% 0px" });
    io.observe(cv);
    const move = (e: PointerEvent) => { if (e.pointerType === "mouse") aim.current = [e.clientX / innerWidth - 0.5, 0.5 - e.clientY / innerHeight]; };
    addEventListener("pointermove", move, { passive: true });
    return () => { still.onload = null; removeEventListener("pointermove", move); io.disconnect(); if (on) clips.stop(); view?.end(); cv.remove(); viewRef.current = null; };
  }, []);

  useScene(root, () => {
    const clips = film().video, sway = [0, 0];
    let shown = -1, quick = 0, lastP = -1, lastT = 0;
    return (p, now) => {
      const view = viewRef.current, dt = now - lastT, steps = Math.max(0.5, Math.min(6, dt * 60));
      const speed = lastP < 0 || dt > 0.3 ? 0 : (p - lastP) / steps;
      lastP = p; lastT = now;
      if (view && clips.readyState >= 2 && clips.currentTime !== shown) { shown = clips.currentTime; view.picture(clips); }
      quick += (speed * 60 - quick) * (1 - 0.8 ** steps);
      for (const i of [0, 1]) sway[i] += (aim.current[i] - sway[i]) * (1 - 0.95 ** steps);
      const end = ease(part(p, 0.62, 0.92)), w = words.current!;
      view?.draw({ cam: 40 + p * 34 + now * 0.35, bend: 1 - end * 0.75, speed: Math.max(-0.6, Math.min(0.6, quick * 1.2)), alpha: 0.8 + part(p, 0, 0.04) * 0.2, hole: end }, sway);
      w.style.opacity = part(p, 0.6, 0.84).toFixed(3);
      w.style.visibility = p < 0.6 ? "hidden" : "visible";
      w.style.transform = `scale(${mix(0.12, 1, end).toFixed(4)})`;
    };
  });

  return (
    <section ref={root} data-dark="0" className="bg-[#060b1b] text-white motion-safe:h-[480vh]">
      <div className="relative grid min-h-[80svh] place-items-center overflow-hidden motion-safe:sticky motion-safe:top-0 motion-safe:h-svh">
        <canvas ref={canvas} aria-hidden style={{ display: "none" }} className="absolute inset-0 h-full w-full" />
        <div ref={words} className="relative z-10 grid justify-items-center px-5 text-center motion-safe:invisible">
          <Mark size={84} />
          <h2 className="mt-6 t-hero">Bring your business</h2>
          <Link href="/shop" className="mt-9 inline-flex h-14 items-center rounded-full bg-white px-8 text-[18px] font-semibold text-ink transition-transform active:scale-[0.98]">Open a sample business</Link>
        </div>
      </div>
    </section>
  );
}
