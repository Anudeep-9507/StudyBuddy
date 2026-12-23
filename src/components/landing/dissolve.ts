/**
 * Text that crumbles into dust and comes back, drawn with plain WebGL over the real heading.
 * One quad draws the letters and hides the parts that have been forgotten; a cloud of points, sampled from the same
 * letters, carries those parts away. Both use one noise field, so each grain leaves from where its letter breaks.
 */
export interface Dissolve {
  /** Read the heading's place and font again. */
  layout(): void;
  /** forget: 0 whole, 1 gone. flash: 0 to 1, a lit-up moment. time in seconds. */
  draw(forget: number, flash: number, time: number): void;
  dispose(): void;
}

const NOISE = `
uniform float unit;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }
/* When the letter at p goes: higher lasts longer. The wind blows right, so the right side goes first. */
float lasts(vec2 at, vec2 size){
  vec2 p = at / unit;
  mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
  float n = noise(turn * p / 80.0) * 0.5 + noise(turn * turn * p / 27.0) * 0.3 + noise(turn * turn * turn * p / 7.0) * 0.14 + noise(p / 2.3) * 0.06;
  n = smoothstep(0.18, 0.82, n);
  return clamp(n * 0.72 + (1.0 - at.x / size.x) * 0.32, 0.02, 0.98);
}`;

const TEXT_VS = `attribute vec2 a; varying vec2 v; void main(){ v = a; gl_Position = vec4(a.x * 2.0 - 1.0, 1.0 - a.y * 2.0, 0, 1); }`;
const TEXT_FS = `precision highp float; varying vec2 v; uniform sampler2D tex; uniform vec2 size; uniform float forget, flash;
uniform vec3 ink, glow; ${NOISE}
void main(){
  float a = texture2D(tex, v).a;
  float left = lasts(v * size, size) - forget;
  float keep = forget <= 0.0 ? 1.0 : smoothstep(-0.012, 0.012, left);
  float edge = forget <= 0.0 ? 0.0 : 1.0 - smoothstep(0.0, 0.07, left);
  vec3 c = mix(ink, glow, max(edge * 0.9, flash));
  a *= keep;
  gl_FragColor = vec4(c * a, a);
}`;
const DUST_VS = `precision highp float; attribute vec3 a; uniform vec2 size; uniform float forget, time, grain; varying float o; ${NOISE}
void main(){
  float t = (forget - lasts(a.xy, size)) / 0.42;
  o = 0.0; gl_Position = vec4(2, 2, 0, 1); gl_PointSize = 1.0;
  if (t > 0.0 && forget > 0.0) {
    t = min(t, 1.0);
    float far = t * (0.35 + a.z * 1.3);
    vec2 p = a.xy;
    p.x += far * 260.0 * unit;
    p.y -= far * 70.0 * unit * (0.4 + noise(a.xy / 90.0) * 1.6);
    p += vec2(sin(time * 1.1 + a.z * 40.0), cos(time * 1.4 + a.z * 70.0)) * (4.0 + 22.0 * t);
    /* A slow gust over all of it, and half the grains keep blowing away and starting again, so the air never stands still. */
    p += vec2(sin(time * 0.8 + a.y / (60.0 * unit)), cos(time * 0.6 + a.x / (110.0 * unit))) * 12.0 * unit * (0.3 + t);
    float trip = fract(time * (0.12 + 0.1 * a.z) + a.z * 7.0);
    float blown = step(0.5, fract(a.z * 13.0));
    p += vec2(1.0, -0.28) * blown * trip * 130.0 * unit * (0.4 + a.z);
    o = (1.0 - t) * (0.35 + 0.65 * a.z) * mix(1.0, sin(trip * 3.1416), blown);
    gl_PointSize = grain * (1.0 + a.z * 1.6) * (1.0 - 0.45 * t);
    gl_Position = vec4(p.x / size.x * 2.0 - 1.0, 1.0 - p.y / size.y * 2.0, 0, 1);
  }
}`;
const DUST_FS = `precision mediump float; varying float o; uniform vec3 glow;
void main(){ float d = length(gl_PointCoord - 0.5); float a = o * smoothstep(0.5, 0.32, d); gl_FragColor = vec4(glow * a, a); }`;

const MAX_GRAINS = 15000;

type RGB = [number, number, number];

export function createDissolve(canvas: HTMLCanvasElement, lines: HTMLElement[], ink: RGB, glow: RGB): Dissolve | null {
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;

  const program = (vs: string, fs: string): WebGLProgram | null => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
  };
  const text = program(TEXT_VS, TEXT_FS);
  const dust = program(DUST_VS, DUST_FS);
  if (!text || !dust) return null;

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const grains = gl.createBuffer();
  const tex = gl.createTexture();
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  let count = 0;
  let size: [number, number] = [1, 1];
  let dpr = 1;
  /** The pattern and the drift grow with the letters: 1 at a 240px font. */
  let unit = 1;

  const layout = () => {
    const at = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    size = [at.width, at.height];
    canvas.width = Math.round(at.width * dpr);
    canvas.height = Math.round(at.height * dpr);
    const page = document.createElement("canvas");
    page.width = canvas.width;
    page.height = canvas.height;
    const c = page.getContext("2d", { willReadFrequently: true });
    if (!c || !page.width || !page.height) return;
    c.scale(dpr, dpr);
    for (const line of lines) {
      const style = getComputedStyle(line);
      unit = Math.max(0.3, parseFloat(style.fontSize) / 240);
      c.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      c.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
      const r = line.getBoundingClientRect();
      const m = c.measureText(line.textContent ?? "");
      // An inline box is exactly the font's ascent plus descent, so its middle fixes the baseline.
      const baseline = r.top + (r.height + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
      c.fillText(line.textContent ?? "", r.left - at.left, baseline - at.top);
    }
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, page);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);

    const { data } = c.getImageData(0, 0, page.width, page.height);
    const spots: number[] = [];
    const step = Math.max(2, Math.round(2.6 * dpr));
    for (let y = 0; y < page.height; y += step)
      for (let x = 0; x < page.width; x += step) if (data[(y * page.width + x) * 4 + 3] > 128) spots.push(x / dpr, y / dpr);
    const total = spots.length / 2;
    count = Math.min(MAX_GRAINS, total);
    const points = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const from = Math.floor((i * total) / count) * 2;
      points.set([spots[from], spots[from + 1], Math.random()], i * 3);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, grains);
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
  };

  const bind = (p: WebGLProgram, buffer: WebGLBuffer | null, width: number) => {
    gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const a = gl.getAttribLocation(p, "a");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, width, gl.FLOAT, false, 0, 0);
    return (name: string) => gl.getUniformLocation(p, name);
  };

  return {
    layout,
    draw(forget, flash, time) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      let u = bind(text, quad, 2);
      gl.uniform2f(u("size"), size[0], size[1]);
      gl.uniform1f(u("forget"), forget);
      gl.uniform1f(u("unit"), unit);
      gl.uniform1f(u("flash"), flash);
      gl.uniform3f(u("ink"), ...ink);
      gl.uniform3f(u("glow"), ...glow);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (forget <= 0) return;
      u = bind(dust, grains, 3);
      gl.uniform2f(u("size"), size[0], size[1]);
      gl.uniform1f(u("forget"), forget);
      gl.uniform1f(u("unit"), unit);
      gl.uniform1f(u("time"), time);
      gl.uniform1f(u("grain"), 1.7 * dpr);
      gl.uniform3f(u("glow"), ...glow);
      gl.drawArrays(gl.POINTS, 0, count);
    },
    dispose() {
      gl.deleteTexture(tex);
      gl.deleteBuffer(quad);
      gl.deleteBuffer(grains);
      gl.deleteProgram(text);
      gl.deleteProgram(dust);
    },
  };
}
