"use client";

import { COLS, film, ROWS } from "./film";

/** One card. Places and sizes are in pixels from the middle of the canvas; z comes towards you. */
export type Card = { x: number; y: number; z: number; w: number; h: number; roll: number; turn: number; tile: number; /** 0 is the clip, 1 is the flat colour. */ paint: number; color: readonly [number, number, number]; grey: number; alpha: number; /** Leans the card back, for floors and ceilings. */ tip?: number };
export type View = { yaw: number; pitch: number; x: number; y: number; zoom: number; fog: number; /** How far away the fog is complete. */ depth?: number };
export const FRONT: View = { yaw: 0, pitch: 0, x: 0, y: 0, zoom: 1, fog: 0 };
const D = 1500, SIZE = 15;

const VERT = `#version 300 es
precision highp float;
in vec2 a_q; in vec3 a_pos; in vec4 a_box; in vec4 a_col; in vec4 a_mix;
uniform vec2 u_size,u_at; uniform vec4 u_cam; uniform float u_zoom;
out vec2 v_uv; out vec2 v_px; flat out vec4 v_col; flat out vec4 v_mix; out float v_z;
void main(){
  vec2 q=(a_q-.5)*a_box.xy; float c=cos(a_box.z),s=sin(a_box.z);
  vec3 p=vec3(q.x*c-q.y*s,q.x*s+q.y*c,0.);
  float t=a_box.w; p=vec3(p.x*cos(t),p.y,-p.x*sin(t));
  float g=a_mix.w; p=vec3(p.x,p.y*cos(g)-p.z*sin(g),p.y*sin(g)+p.z*cos(g));
  p+=a_pos;
  p=vec3(p.x*u_cam.x+p.z*u_cam.y,p.y,p.z*u_cam.x-p.x*u_cam.y);
  p=vec3(p.x,p.y*u_cam.z-p.z*u_cam.w,p.y*u_cam.w+p.z*u_cam.z);
  p*=u_zoom; float w=(${D}.-p.z)/${D}.;
  gl_Position=vec4((p.x+u_at.x*w)*2./u_size.x,-(p.y+u_at.y*w)*2./u_size.y,0.,w);
  v_uv=a_q; v_px=a_box.xy; v_col=a_col; v_mix=a_mix; v_z=p.z;
}`;
const FRAG = `#version 300 es
precision highp float;
in vec2 v_uv; in vec2 v_px; flat in vec4 v_col; flat in vec4 v_mix; in float v_z;
uniform sampler2D u_tex; uniform vec3 u_page; uniform float u_fog,u_depth;
out vec4 o;
void main(){
  float a=v_px.x/v_px.y,A=16./9.; vec2 f=a<A?vec2(a/A,1.):vec2(1.,A/a);
  vec2 t=clamp(vec2(.5)+(v_uv-.5)*f,.006,.994),cell=vec2(mod(v_mix.x,${COLS}.),floor(v_mix.x/${COLS}.));
  vec3 c=texture(u_tex,(cell+t)/vec2(${COLS}.,${ROWS}.)).rgb;
  float l=dot(c,vec3(.3,.59,.11));
  c=mix(c,vec3(l*.55+.32),v_mix.z);
  c=mix(c,v_col.rgb*(.72+l*.5),v_mix.y);
  c=mix(c,u_page,clamp(-v_z/u_depth,0.,1.)*u_fog);
  float r=min(16.,min(v_px.x,v_px.y)*.13); vec2 q=abs((v_uv-.5)*v_px)-v_px*.5+r;
  float d=length(max(q,0.))+min(max(q.x,q.y),0.)-r,e=max(fwidth(d),.0001);
  float al=(1.-smoothstep(-e,0.,d))*v_col.a; o=vec4(c*al,al);
}`;

/** Where a point of the scene lands on screen, so real text can follow the cards. */
export function project(v: View, x: number, y: number, z: number) {
  const a = x * Math.cos(v.yaw) + z * Math.sin(v.yaw), b = z * Math.cos(v.yaw) - x * Math.sin(v.yaw);
  const c = y * Math.cos(v.pitch) - b * Math.sin(v.pitch), d = y * Math.sin(v.pitch) + b * Math.cos(v.pitch), w = Math.max(0.05, (D - d * v.zoom) / D);
  return { x: (a * v.zoom) / w + v.x, y: (c * v.zoom) / w + v.y, scale: v.zoom / w, z: d };
}

/** Draws any number of moving cards from the one shared video. Returns null where WebGL is missing. */
export function stage(canvas: HTMLCanvasElement, page: [number, number, number]) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;
  const prog = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);
  const q = gl.getAttribLocation(prog, "a_q");
  gl.enableVertexAttribArray(q); gl.vertexAttribPointer(q, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  let off = 0;
  for (const [n, size] of [["a_pos", 3], ["a_box", 4], ["a_col", 4], ["a_mix", 4]] as const) {
    const at = gl.getAttribLocation(prog, n);
    gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, SIZE * 4, off * 4); gl.vertexAttribDivisor(at, 1);
    off += size;
  }
  const u = (n: string) => gl.getUniformLocation(prog, n), U = { size: u("u_size"), at: u("u_at"), cam: u("u_cam"), zoom: u("u_zoom"), page: u("u_page"), fog: u("u_fog"), depth: u("u_depth") };
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform3f(U.page, ...page);

  const reel = film();
  let ready = false, seen = -1, data = new Float32Array(0), gone = false;
  const put = (src: TexImageSource) => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src); ready = true; };
  // The still stands in until the video has a frame.
  const still = new Image();
  still.onload = () => { if (!gone && seen < 0) put(still); };
  still.src = "/film/clips.jpg";
  return {
    play: reel.play, stop: reel.stop,
    draw(cards: Card[], v: View) {
      const k = Math.min(1.5, devicePixelRatio || 1), W = canvas.clientWidth, H = canvas.clientHeight;
      if (canvas.width !== Math.round(W * k) || canvas.height !== Math.round(H * k)) { canvas.width = Math.round(W * k); canvas.height = Math.round(H * k); gl.viewport(0, 0, canvas.width, canvas.height); }
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (reel.video.readyState >= 2 && reel.video.currentTime !== seen) { seen = reel.video.currentTime; try { put(reel.video); } catch { /* This frame can't be read. The last one stays. */ } }
      const live = cards.filter((c) => c.alpha > 0.004);
      if (!ready || !live.length) return;
      if (v.yaw || v.pitch) { const deep = new Map(live.map((c) => [c, project(v, c.x, c.y, c.z).z])); live.sort((a, b) => deep.get(a)! - deep.get(b)!); } else live.sort((a, b) => a.z - b.z);
      if (data.length < live.length * SIZE) data = new Float32Array(live.length * SIZE);
      live.forEach((c, i) => data.set([c.x, c.y, c.z, c.w, c.h, c.roll, c.turn, ...c.color, c.alpha, c.tile, c.paint, c.grey, c.tip ?? 0], i * SIZE));
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, live.length * SIZE), gl.DYNAMIC_DRAW);
      gl.uniform2f(U.size, W, H); gl.uniform2f(U.at, v.x, v.y); gl.uniform4f(U.cam, Math.cos(v.yaw), Math.sin(v.yaw), Math.cos(v.pitch), Math.sin(v.pitch)); gl.uniform1f(U.zoom, v.zoom); gl.uniform1f(U.fog, v.fog); gl.uniform1f(U.depth, v.depth ?? 1400);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, live.length);
    },
    end() { gone = true; },
  };
}
export type Stage = NonNullable<ReturnType<typeof stage>>;
