"use client";

/** Where a group of dots goes in the charts, in pixels from the top left of the stage. A ring slice has angles, in turns from the top. */
export type Shape = { x: number; y: number; w: number; h: number; hue: number; from?: number; to?: number };
export type Pose = { time: number; /** The river becomes the charts. */ gather: number; };

const VERT = `#version 300 es
precision highp float;
in vec2 a_cell; in vec4 a_luck; in vec4 a_chart; in vec2 a_kind;
uniform vec2 u_half,u_mouse; uniform float u_time,u_gather,u_grain,u_low,u_days,u_open;
uniform vec3 u_hues[6];
uniform sampler2D u_river;
out vec3 v_tint; out float v_seen;
float ease(float x){ x=clamp(x,0.,1.); return x*x*(3.-2.*x); }
float edge(float x,float k){ float d=x*(u_days-1.),i=floor(d),f=d-i; f=f*f*(3.-2.*f); return mix(texelFetch(u_river,ivec2(int(i),int(k)),0).r,texelFetch(u_river,ivec2(int(min(i+1.,u_days-1.)),int(k)),0).r,f); }
void main(){
  // 1. A river of sales, one band for each dish. It is wide on the days that sold more.
  float along=fract(a_cell.x+a_luck.x*.03+u_time*.006), x=(along-.5)*2.;
  float k=a_kind.x, lane=(floor(a_luck.y*13.)+.5)/13., spray=step(.9,a_luck.w);
  float lo=edge(along,k), hi=edge(along,k+1.), y=mix(lo,hi,mix(lane,a_luck.y,.25)+(a_luck.z-.5)*.05);
  float turn=x*2.3-u_time*.28, twist=.72+.28*cos(turn);
  y=y*twist*u_open+sin(x*2.6+u_time*.35)*.1+sin(x*5.1-u_time*.5)*.03;
  y+=spray*(a_luck.z-.5)*.62*(.4+hi-lo);
  vec3 p1=vec3(x*u_half.x*1.08,y*.86*u_half.y-u_half.y*u_low,sin(turn+lane*1.4)*.35);
  // 2. The charts.
  vec3 p2=vec3(a_chart.xy,0.);

  float g=ease(u_gather*1.6-a_luck.x*.35-abs(a_cell.x-.5)*.5), fly=sin(g*3.14159);
  vec3 p=mix(p1,p2,g)+vec3(sin(a_luck.y*40.)*.1,cos(a_luck.z*40.)*.14,0.)*fly;
  vec2 away=p.xy-u_mouse;
  p.xy+=normalize(away+1e-4)*exp(-dot(away,away)*18.)*.1*(1.-g*.75);
  float deep=1./(1.-p.z*.45);
  gl_Position=vec4(p.xy*deep/u_half,0.,1.);
  float small=u_grain*(.55+a_luck.w*a_luck.w*1.1)*deep;
  gl_PointSize=mix(small,u_grain*.92,g);

  vec3 river=u_hues[int(k)]*(.82+.36*a_luck.z), chart=u_hues[int(a_kind.y)];
  v_tint=mix(river,chart,g);
  // Only as many dots stay as the charts need.
  v_seen=mix(.94,a_chart.z,smoothstep(.3,1.,g));
  if(v_seen<.01) gl_Position=vec4(9.);
}`;
const FRAG = `#version 300 es
precision highp float;
in vec3 v_tint; in float v_seen; out vec4 o;
void main(){
  float a=(1.-smoothstep(.36,.5,length(gl_PointCoord-.5)))*v_seen;
  if(a<.01) discard;
  o=vec4(v_tint*a,a);
}`;

/** One cloud of dots that is a river and then three charts. `bands` holds, for each day, the edges between the groups. Returns null where WebGL is missing. */
export function dots(canvas: HTMLCanvasElement, bands: number[][], hues: string[], lost: () => void) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  const prog = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.error(gl.getProgramInfoLog(prog)); return null; }
  gl.useProgram(prog);
  const U = (n: string) => gl.getUniformLocation(prog, `u_${n}`), at = Object.fromEntries(["half", "mouse", "time", "gather", "grain", "low", "open"].map((n) => [n, U(n)]));
  const days = bands.length, edges = bands[0].length, groups = edges - 1;
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, days, edges, 0, gl.RED, gl.FLOAT, new Float32Array(Array.from({ length: edges }, (_, k) => bands.map((d) => d[k])).flat()));
  gl.uniform1f(U("days"), days);
  gl.uniform3fv(U("hues"), hues.flatMap((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)));
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const buffers = ([["cell", 2], ["luck", 4], ["chart", 4], ["kind", 2]] as const).map(([n, size]) => { const b = gl.createBuffer(), a = gl.getAttribLocation(prog, `a_${n}`); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, size, gl.FLOAT, false, 0, 0); return b; });
  const fill = (i: number, d: Float32Array) => { gl.bindBuffer(gl.ARRAY_BUFFER, buffers[i]); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); };

  let count = 0, wide = 1, still = false;
  canvas.addEventListener("webglcontextlost", lost);
  const goal = [9, 9], mouse = [9, 9];
  const move = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; const r = canvas.getBoundingClientRect(); goal[0] = (((e.clientX - r.left) / r.width) * 2 - 1) * wide; goal[1] = 1 - ((e.clientY - r.top) / r.height) * 2; };
  addEventListener("pointermove", move, { passive: true });

  return {
    /** Places every dot for this size of stage. */
    fit(W: number, H: number, shapes: Shape[]) {
      const k = Math.min(1.25, devicePixelRatio || 1), phone = W < 700, unit = phone ? 5.6 : Math.max(6.5, Math.sqrt((W * H) / 24000)), cols = Math.ceil(W / unit), rows = Math.ceil(H / unit), n = cols * rows, random = Math.random;
      canvas.width = Math.round(W * k); canvas.height = Math.round(H * k); gl.viewport(0, 0, canvas.width, canvas.height);
      count = n; wide = W / H; still = false;
      const cell = new Float32Array(n * 2), luck = new Float32Array(n * 4), chart = new Float32Array(n * 4), kind = new Float32Array(n * 2);
      const area = (s: Shape) => (s.from === undefined ? s.w * s.h : (Math.PI / 4) * s.w * s.w * (1 - 0.62 ** 2) * (s.to! - s.from)), sizes = shapes.map(area), all = sizes.reduce((a, b) => a + b, 0) || 1, ends = sizes.map(((sum) => (v: number) => (sum += v / all))(0));
      // Each dot covers about this many square pixels; the rest of the cloud isn't needed.
      const need = Math.min(1, all / 8.5 / n);
      for (let i = 0; i < n; i++) {
        cell[i * 2] = ((i % cols) + 0.5) / cols; cell[i * 2 + 1] = (Math.floor(i / cols) + 0.5) / rows;
        for (let j = 0; j < 4; j++) luck[i * 4 + j] = random();
        kind[i * 2] = Math.floor(random() * groups);
        const r = random(), s = shapes[Math.max(0, ends.findIndex((e) => r <= e))];
        if (!s) continue;
        let x = s.x + random() * s.w, y = s.y + random() * s.h;
        if (s.from !== undefined) { const a = (s.from + random() * (s.to! - s.from)) * Math.PI * 2, q = (s.w / 2) * Math.sqrt(0.62 ** 2 + random() * (1 - 0.62 ** 2)); x = s.x + s.w / 2 + Math.sin(a) * q; y = s.y + s.h / 2 - Math.cos(a) * q; }
        chart[i * 4] = ((x / W) * 2 - 1) * wide; chart[i * 4 + 1] = 1 - (y / H) * 2; chart[i * 4 + 2] = random() < need ? 1 : 0;
        kind[i * 2 + 1] = s.hue;
      }
      [cell, luck, chart, kind].forEach((d, i) => fill(i, d));
      gl.uniform2f(at.half, wide, 1);
      gl.uniform1f(at.grain, (phone ? 2.8 : 3.6) * k); gl.uniform1f(at.low, phone ? 0.08 : 0.2); gl.uniform1f(at.open, phone ? 0.62 : 0.86);
    },
    draw(v: Pose, steps: number) {
      // Once the charts have settled there is nothing left to draw, unless the pointer stirs them.
      const calm = v.gather >= 1 && Math.hypot(goal[0] - mouse[0], goal[1] - mouse[1]) < 0.002;
      if (calm && still) return;
      still = calm;
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (!count) return;
      for (const i of [0, 1]) mouse[i] += (goal[i] - mouse[i]) * (1 - 0.88 ** steps);
      gl.uniform2f(at.mouse, mouse[0], mouse[1]);
      for (const [name, x] of Object.entries(v)) gl.uniform1f(at[name], x);
      gl.drawArrays(gl.POINTS, 0, count);
    },
    end() { canvas.removeEventListener("webglcontextlost", lost); removeEventListener("pointermove", move); gl.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
export type Dots = NonNullable<ReturnType<typeof dots>>;
