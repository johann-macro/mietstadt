// Zeichnen auf der Grafikkarte (WebGL2): alle Gebäude- und Baumgrafiken liegen in einem
// Texturatlas, die ganze Stadt ist ein einziger Zeichenbefehl. Verschieben und Zoomen ändern
// nur zwei Zahlen (Kamera) – es wird nichts neu gerendert. Der Boden liegt in Blöcken als Texturen.
import { Sprite } from './sprites';

const PAGE = 2048;
const PAD = 16; // Abstand zwischen Grafiken im Atlas (gegen Farbsäume in kleinen Mipmap-Stufen)

export interface SpriteInst {
  x: number; y: number; w: number; h: number; // Weltpixel
  sprite: Sprite;
  mode: 0 | 1 | 2; // 0 normal, 1 eingefärbt, 2 abgeblendet
  r: number; g: number; b: number; // Farbe für mode 1 (0..1)
  alpha: number;
}

interface Slot { layer: number; x: number; y: number }

const SPRITE_VS = `#version 300 es
layout(location=0) in vec4 a_rect;
layout(location=1) in vec4 a_uv;
layout(location=2) in vec4 a_tint;
layout(location=3) in vec2 a_misc;
uniform vec4 u_cam;
out vec2 v_uv;
flat out float v_layer;
flat out vec4 v_tint;
flat out float v_alpha;
void main() {
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vec2 p = a_rect.xy + c * a_rect.zw;
  gl_Position = vec4(p * u_cam.xy + u_cam.zw, 0.0, 1.0);
  v_uv = mix(a_uv.xy, a_uv.zw, c);
  v_layer = a_misc.x;
  v_alpha = a_misc.y;
  v_tint = a_tint;
}`;

const SPRITE_FS = `#version 300 es
precision mediump float;
precision mediump sampler2DArray;
uniform sampler2DArray u_tex;
in vec2 v_uv;
flat in float v_layer;
flat in vec4 v_tint;
flat in float v_alpha;
out vec4 o;
void main() {
  vec4 t = texture(u_tex, vec3(v_uv, v_layer), -0.4);
  if (v_tint.w > 0.5 && t.a > 0.0) {
    vec3 c = t.rgb / t.a;
    float g = min(1.0, dot(c, vec3(0.2126, 0.7152, 0.0722)) * 1.25);
    g = clamp((g - 0.5) * 0.9 + 0.5, 0.0, 1.0);
    vec3 r = v_tint.w > 1.5 ? mix(vec3(g), vec3(0.9255, 0.9137, 0.8863), 0.55) : g * v_tint.rgb;
    t = vec4(r * t.a, t.a);
  }
  o = t * v_alpha;
}`;

const GROUND_VS = `#version 300 es
uniform vec4 u_cam;
uniform vec4 u_rect;
out vec2 v_uv;
void main() {
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  gl_Position = vec4((u_rect.xy + c * u_rect.zw) * u_cam.xy + u_cam.zw, 0.0, 1.0);
  v_uv = c;
}`;

const GROUND_FS = `#version 300 es
precision mediump float;
uniform sampler2D u_tex;
uniform float u_wash;
in vec2 v_uv;
out vec4 o;
void main() {
  vec4 t = texture(u_tex, v_uv, -0.4);
  if (u_wash > 0.0 && t.a > 0.0) {
    vec3 c = mix(t.rgb / t.a, vec3(0.9098, 0.902, 0.8784), 0.55 * u_wash);
    t = vec4(c * t.a, t.a);
  }
  o = t;
}`;

function compile(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
  return p;
}

export interface GroundTex { tex: WebGLTexture; x: number; y: number; w: number; h: number; bytes: number }

export class GLScene {
  gl: WebGL2RenderingContext;
  canvas: HTMLCanvasElement;
  lost = false;
  private sp: WebGLProgram;
  private gp: WebGLProgram;
  private vao: WebGLVertexArrayObject;
  private emptyVao: WebGLVertexArrayObject;
  private buf: WebGLBuffer;
  private atlas: WebGLTexture | null = null;
  private layers = 0;
  private slots = new Map<HTMLCanvasElement, Slot>();
  // Regal-Packen: je Seite eine aktuelle Regalzeile
  private shelf = { layer: 0, x: 0, y: 0, h: 0 };
  private mipDirty = false;
  private count = 0;
  private data = new Float32Array(0);
  private u: { sCam: WebGLUniformLocation; sTex: WebGLUniformLocation; gCam: WebGLUniformLocation; gRect: WebGLUniformLocation; gTex: WebGLUniformLocation; gWash: WebGLUniformLocation };

  constructor(canvas: HTMLCanvasElement, force = false) {
    this.canvas = canvas;
    // Nur mit echter Grafikbeschleunigung: reines Software-WebGL wäre langsamer als der 2D-Renderer
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !force });
    if (!gl) throw new Error('kein WebGL2');
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const name = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    if (!force && /swiftshader|llvmpipe|software|basic render/i.test(name)) { gl.getExtension('WEBGL_lose_context')?.loseContext(); throw new Error('nur Software-WebGL'); }
    this.gl = gl;
    this.sp = compile(gl, SPRITE_VS, SPRITE_FS);
    this.gp = compile(gl, GROUND_VS, GROUND_FS);
    this.u = {
      sCam: gl.getUniformLocation(this.sp, 'u_cam')!, sTex: gl.getUniformLocation(this.sp, 'u_tex')!,
      gCam: gl.getUniformLocation(this.gp, 'u_cam')!, gRect: gl.getUniformLocation(this.gp, 'u_rect')!,
      gTex: gl.getUniformLocation(this.gp, 'u_tex')!, gWash: gl.getUniformLocation(this.gp, 'u_wash')!,
    };
    this.buf = gl.createBuffer()!;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    const stride = 14 * 4;
    const attr = (loc: number, size: number, off: number) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off * 4);
      gl.vertexAttribDivisor(loc, 1);
    };
    attr(0, 4, 0); attr(1, 4, 4); attr(2, 4, 8); attr(3, 2, 12);
    gl.bindVertexArray(null);
    this.emptyVao = gl.createVertexArray()!;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
  }

  // Atlas einmal für alle bekannten Grafiken anlegen; Reserve für später hinzukommende (Baustellen)
  initAtlas(sprites: Sprite[], reserveLayers = 1) {
    const gl = this.gl;
    const uniq = [...new Set(sprites.map((s) => s.canvas))].sort((a, b) => b.height - a.height || b.width - a.width);
    // Seitenzahl bestimmen (Probelauf)
    const plan = this.pack(uniq);
    this.layers = Math.min(gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS), plan + reserveLayers);
    const levels = Math.floor(Math.log2(PAGE)) + 1;
    this.atlas = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.atlas);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, PAGE, PAGE, this.layers);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // (WebGL legt neue Texturen leer, also durchsichtig an)
    this.slots.clear();
    this.shelf = { layer: 0, x: 0, y: 0, h: 0 };
    for (const c of uniq) this.upload(c);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    this.mipDirty = false;
  }

  private pack(list: HTMLCanvasElement[]) {
    const s = { layer: 0, x: 0, y: 0, h: 0 };
    for (const c of list) this.place(s, c.width, c.height);
    return s.layer + 1;
  }
  private place(s: { layer: number; x: number; y: number; h: number }, w: number, h: number): Slot {
    if (s.x + w + PAD > PAGE) { s.x = 0; s.y += s.h + PAD; s.h = 0; }
    if (s.y + h + PAD > PAGE) { s.layer++; s.x = 0; s.y = 0; s.h = 0; }
    const slot = { layer: s.layer, x: s.x + PAD / 2, y: s.y + PAD / 2 };
    s.x += w + PAD; s.h = Math.max(s.h, h);
    return slot;
  }
  private upload(c: HTMLCanvasElement): Slot | null {
    const slot = this.place(this.shelf, c.width, c.height);
    if (slot.layer >= this.layers) return null;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.atlas);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, slot.x, slot.y, slot.layer, c.width, c.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, c);
    this.slots.set(c, slot);
    this.mipDirty = true;
    return slot;
  }

  // Instanzen in Zeichenreihenfolge übergeben (nur bei Änderungen nötig)
  setInstances(list: SpriteInst[]) {
    const n = list.length;
    if (this.data.length < n * 14) this.data = new Float32Array(Math.ceil(n * 1.25) * 14);
    const d = this.data;
    let k = 0, cnt = 0;
    for (const it of list) {
      const c = it.sprite.canvas;
      const slot = this.slots.get(c) ?? this.upload(c);
      if (!slot) continue;
      d[k++] = it.x; d[k++] = it.y; d[k++] = it.w; d[k++] = it.h;
      d[k++] = slot.x / PAGE; d[k++] = slot.y / PAGE; d[k++] = (slot.x + c.width) / PAGE; d[k++] = (slot.y + c.height) / PAGE;
      d[k++] = it.r; d[k++] = it.g; d[k++] = it.b; d[k++] = it.mode;
      d[k++] = slot.layer; d[k++] = it.alpha;
      cnt++;
    }
    this.count = cnt;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, d.subarray(0, k), gl.DYNAMIC_DRAW);
    if (this.mipDirty) {
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.atlas);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      this.mipDirty = false;
    }
  }

  groundTexture(canvas: HTMLCanvasElement, x: number, y: number, w: number, h: number): GroundTex {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { tex, x, y, w, h, bytes: canvas.width * canvas.height * 5.4 };
  }
  freeGround(t: GroundTex) { this.gl.deleteTexture(t.tex); }
  release() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }

  resize(w: number, h: number) {
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }

  // eff = Weltpixel -> Gerätepixel, (ox, oy) = Bildschirmposition des Weltursprungs in Gerätepixeln
  draw(eff: number, ox: number, oy: number, ground: GroundTex[], wash: boolean) {
    const gl = this.gl;
    const W = this.canvas.width, H = this.canvas.height;
    gl.viewport(0, 0, W, H);
    gl.clearColor(0x1c / 255, 0x21 / 255, 0x25 / 255, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const cam = [2 * eff / W, -2 * eff / H, 2 * ox / W - 1, 1 - 2 * oy / H];
    // Boden
    gl.useProgram(this.gp);
    gl.bindVertexArray(this.emptyVao);
    gl.uniform4fv(this.u.gCam, cam);
    gl.uniform1i(this.u.gTex, 0);
    gl.uniform1f(this.u.gWash, wash ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    for (const g of ground) {
      gl.bindTexture(gl.TEXTURE_2D, g.tex);
      gl.uniform4f(this.u.gRect, g.x, g.y, g.w, g.h);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    // Gebäude und Bäume
    if (this.count && this.atlas) {
      gl.useProgram(this.sp);
      gl.bindVertexArray(this.vao);
      gl.uniform4fv(this.u.sCam, cam);
      gl.uniform1i(this.u.sTex, 0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.atlas);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    }
    gl.bindVertexArray(null);
  }
}
