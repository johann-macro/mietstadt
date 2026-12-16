// Renderer der isometrischen Stadt.
// Standard: WebGL2 (gl.ts) – Gebäude als Instanzen aus einem Texturatlas, Boden als Blocktexturen.
// Rückfallebene ohne WebGL: Canvas 2D mit vorgezeichneten Bildkacheln je Zoomstufe.
// Rahmen, Kräne und Markierungen liegen immer auf einer 2D-Ebene darüber.
import { GLScene, GroundTex, SpriteInst } from './gl';
import { Building, City, Ground, idx, isResidential } from '../city/types';
import { drawGroundRegion } from './ground';
import { TH, TW, ZH, hex, isoX, isoY } from './iso';
import { Painter, Sprite, buildingKey, drawBuilding, drawConstruction, drawTree } from './sprites';

export interface Camera { x: number; y: number; zoom: number }

export interface Marker { x: number; y: number; kind: 'lena' | 'apply' | 'reject' | 'home' | 'move' }

export interface MapStyle {
  // Farbe pro Gebäude (Kartenebene). null = ausgegraut. undefined-Funktion = Normalansicht
  colorOf?: (b: Building) => string | null;
  wash?: boolean; // Boden abschwächen, damit Farben lesbar sind
  showParcels?: boolean;
  parcelState?: (pid: number) => 'free' | 'zoned' | 'building' | 'built';
  construction?: Map<number, number>; // Gebäude-ID -> Fortschritt 0..1 (Baustelle)
  hidden?: Set<number>; // nicht (mehr) gezeigte Gebäude, z. B. noch nicht gebaut
  markers?: Marker[];
  selected?: number | null;
}

interface Item {
  kind: 0 | 1; // 0 Gebäude, 1 Baum
  ref: number;
  wx: number; // Welt-Ankerpunkt
  wy: number;
  sprite: Sprite;
  key: string;
  // Grundriss (Kacheln)
  x0: number; y0: number; x1: number; y1: number;
}

const CH = 8;
const LODS = [0.5, 1, 2];
// Zoomstufen der Kacheln (Bildschirmpixel je Weltpixel), Faktor 2^(1/4)
const LEVELS = Array.from({ length: 19 }, (_, k) => +(0.25 * Math.pow(2, k / 4)).toFixed(4));
const TILE = 256;
const MAX_TILES = 420;
const FRAME_BUDGET = 9; // ms pro Bild für das Nachzeichnen von Kacheln
const BG = '#1c2125';

interface Tile { canvas: HTMLCanvasElement; level: number; tx: number; ty: number; stale: boolean; used: number }

function alphaOf(s: Sprite): Uint8Array {
  if (!s.alpha) {
    const d = s.canvas.getContext('2d')!.getImageData(0, 0, s.canvas.width, s.canvas.height).data;
    s.alpha = new Uint8Array(d.length / 4);
    for (let i = 0; i < s.alpha.length; i++) s.alpha[i] = d[i * 4 + 3];
  }
  return s.alpha;
}
export const MIN_ZOOM = 0.22;
export const MAX_ZOOM = 3;

export class CityRenderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  city: City;
  cam: Camera;
  style: MapStyle = {};
  hover: number | null = null;
  private dpr = 1;
  private chunks = new Map<string, { canvas: HTMLCanvasElement; x: number; y: number; s: number }>();
  private sprites = new Map<string, Sprite>();
  private tinted = new Map<string, HTMLCanvasElement>();
  private items: Item[] = [];
  private dirty = true;
  private raf = 0;
  private styleVer = 0;
  onAfterDraw?: () => void;
  onCamera?: () => void; // wird bei Kamerabewegungen durch Animation (weiches Zoomen, Schwung) gerufen
  time = 0;
  // Kachel-Cache: die Stadt wird in vorgezeichnete Bildkacheln zerlegt (je Zoomstufe).
  // Verschieben/Zoomen kopiert nur Kacheln; neu gezeichnet wird nur, was sich ändert.
  private tiles = new Map<string, Tile>();
  private mode = '';
  private vis: string[] = []; // sichtbarer Zustand je Gebäude (für gezielte Neuzeichnung)
  private itemOfBuilding: number[] = [];
  private lastLevel = -1;
  private pendingWork = false;
  private useTick = 0;
  // Weiches Zoomen und Schwung
  private zoomTarget: number | null = null;
  private zoomAnchor: [number, number] = [0, 0];
  vel: [number, number] = [0, 0]; // px pro ms
  private lastT = 0;
  // WebGL-Weg (Grafikkarte); null = Kachel-Renderer als Rückfallebene
  private gls: GLScene | null = null;
  private glCanvas: HTMLCanvasElement | null = null;
  private instDirty = true;
  private groundGL = new Map<string, GroundTex & { used: number; s: number }>();
  private colorCache = new Map<string, [number, number, number]>();
  get mode3() { return this.gls ? 'webgl' : 'canvas'; }

  constructor(canvas: HTMLCanvasElement, city: City, cam?: Camera) {
    this.canvas = canvas;
    const q = typeof location !== 'undefined' ? location.search : '';
    const noGL = /[?&]gl=0/.test(q), forceGL = /[?&]gl=1/.test(q);
    if (!noGL && canvas.parentElement) {
      try {
        const glc = document.createElement('canvas');
        glc.className = 'map-canvas map-gl';
        glc.setAttribute('aria-hidden', 'true');
        glc.style.pointerEvents = 'none';
        canvas.parentElement.insertBefore(glc, canvas);
        try { this.gls = new GLScene(glc, forceGL); this.glCanvas = glc; } catch { glc.remove(); }
      } catch { this.gls = null; }
    }
    this.ctx = canvas.getContext('2d', { alpha: !!this.gls })!;
    this.city = city;
    this.cam = cam ?? { x: 0, y: isoY(city.n / 2, city.n / 2), zoom: 0.5 };
    this.buildItems();
    if (this.gls) {
      try { this.initGL(); } catch { this.dropGL(); }
    }
    this.vis = this.computeVis(this.style);
    this.mode = this.modeOf(this.style);
    const loop = (t: number) => {
      const dt = this.lastT ? Math.min(50, t - this.lastT) : 16;
      this.lastT = t;
      this.time = t;
      this.animate(dt);
      const cranes = !!(this.style.construction && this.style.construction.size > 0 && this.cam.zoom > 0.3);
      if (this.dirty || this.pendingWork || cranes) {
        this.dirty = false;
        this.draw();
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    if (this.gls) { this.gls.release(); this.glCanvas?.remove(); this.gls = null; }
  }
  private dropGL() {
    // Rückfall auf den Kachel-Renderer (z. B. wenn die Grafikkarte den Kontext verliert)
    this.glCanvas?.remove();
    this.gls = null; this.glCanvas = null; this.groundGL.clear();
    for (const t of this.tiles.values()) t.stale = true;
    this.dirty = true;
  }
  invalidate() { this.dirty = true; }
  setStyle(s: MapStyle) {
    this.style = s; this.styleVer++; this.dirty = true; this.instDirty = true;
    const mode = this.modeOf(s);
    const vis = this.computeVis(s);
    if (mode !== this.mode) {
      for (const t of this.tiles.values()) t.stale = true;
    } else {
      // Nur Kacheln neu zeichnen, in denen sich ein Gebäude sichtbar verändert hat
      const rects: number[][] = [];
      for (let id = 0; id < vis.length; id++) {
        if (vis[id] === this.vis[id]) continue;
        const it = this.items[this.itemOfBuilding[id]];
        if (!it) continue;
        const m = 40;
        rects.push([it.wx + it.sprite.dx - m, it.wy + it.sprite.dy - m, it.wx + it.sprite.dx + it.sprite.w + m, it.wy + it.sprite.dy + it.sprite.h + m]);
      }
      if (rects.length) for (const t of this.tiles.values()) {
        if (t.stale) continue;
        const W = TILE / t.level, x0 = t.tx * W, y0 = t.ty * W, x1 = x0 + W, y1 = y0 + W;
        for (const r of rects) if (r[0] < x1 && r[2] > x0 && r[1] < y1 && r[3] > y0) { t.stale = true; break; }
      }
    }
    this.mode = mode; this.vis = vis;
  }

  private modeOf(s: MapStyle) { return `${s.colorOf ? 1 : 0}|${s.wash ? 1 : 0}`; }
  private computeVis(s: MapStyle): string[] {
    const out: string[] = new Array(this.city.buildings.length);
    for (const b of this.city.buildings) {
      let v: string;
      const prog = s.construction?.get(b.id);
      if (s.hidden?.has(b.id)) v = 'h';
      else if (prog !== undefined) v = 'c' + Math.round(prog * 6);
      else if (s.colorOf) v = isResidential(b.type) ? (s.colorOf(b) ?? 'dim') : 'dim';
      else v = 'n';
      out[b.id] = v;
    }
    return out;
  }

  // Weiches Zoomen: Ziel setzen, die Animation läuft im Zeichentakt
  zoomSmooth(sx: number, sy: number, factor: number) {
    const base = this.zoomTarget ?? this.cam.zoom;
    this.zoomTarget = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, base * factor));
    this.zoomAnchor = [sx, sy];
    this.vel = [0, 0];
    this.dirty = true;
  }
  stopMotion() { this.zoomTarget = null; this.vel = [0, 0]; }
  private animate(dt: number) {
    let moved = false;
    if (this.zoomTarget !== null) {
      const cur = Math.log(this.cam.zoom), tgt = Math.log(this.zoomTarget);
      const k = 1 - Math.pow(0.001, dt / 260); // rund 260 ms bis fast am Ziel
      const next = Math.abs(tgt - cur) < 0.002 ? tgt : cur + (tgt - cur) * k;
      if (next === tgt) this.zoomTarget = null;
      this.zoomAt(this.zoomAnchor[0], this.zoomAnchor[1], Math.exp(next - cur));
      moved = true;
    }
    if (this.vel[0] || this.vel[1]) {
      this.pan(this.vel[0] * dt, this.vel[1] * dt);
      const f = Math.pow(0.9, dt / 16);
      this.vel = [this.vel[0] * f, this.vel[1] * f];
      if (Math.hypot(this.vel[0], this.vel[1]) < 0.02) this.vel = [0, 0];
      moved = true;
    }
    if (moved) this.onCamera?.();
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.round(r.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * this.dpr));
    this.gls?.resize(this.canvas.width, this.canvas.height);
    this.dirty = true;
  }

  get viewW() { return this.canvas.width / this.dpr; }
  get viewH() { return this.canvas.height / this.dpr; }

  // --- Sprites ---
  private spriteFor(b: Building): [Sprite, string] {
    const k = buildingKey(b);
    let s = this.sprites.get(k);
    if (!s) { s = drawBuilding(b); this.sprites.set(k, s); }
    return [s, k];
  }
  private treeSprite(kind: number, v: number): [Sprite, string] {
    const k = `tree|${kind}|${v}`;
    let s = this.sprites.get(k);
    if (!s) { s = drawTree(kind, v); this.sprites.set(k, s); }
    return [s, k];
  }
  private constructionSprite(b: Building, prog: number): Sprite {
    const step = Math.round(prog * 6) / 6;
    const k = `bau|${b.w}|${b.d}|${step}`;
    let s = this.sprites.get(k);
    if (!s) { s = drawConstruction(b.w, b.d, step); this.sprites.set(k, s); }
    return s;
  }

  private tint(s: Sprite, key: string, color: string | null): HTMLCanvasElement {
    const k = key + '#' + (color ?? 'dim');
    let t = this.tinted.get(k);
    if (t) return t;
    t = document.createElement('canvas');
    t.width = s.canvas.width; t.height = s.canvas.height;
    const c = t.getContext('2d')!;
    c.filter = 'grayscale(1) brightness(1.25) contrast(0.9)';
    c.drawImage(s.canvas, 0, 0);
    c.filter = 'none';
    if (color) {
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = color;
      c.fillRect(0, 0, t.width, t.height);
      c.globalCompositeOperation = 'destination-in';
      c.drawImage(s.canvas, 0, 0);
    } else {
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = 'rgba(236,233,226,0.55)';
      c.fillRect(0, 0, t.width, t.height);
    }
    this.tinted.set(k, t);
    return t;
  }

  // --- Zeichenreihenfolge (topologische Sortierung nach Grundriss) ---
  buildItems() {
    const c = this.city;
    const items: Item[] = [];
    for (const b of c.buildings) {
      const [s, k] = this.spriteFor(b);
      const bx = b.x + b.ox, by = b.y + b.oy;
      const h = c.height[idx(b.x, b.y, c.n)] * ZH;
      items.push({ kind: 0, ref: b.id, wx: isoX(bx, by), wy: isoY(bx, by, h), sprite: s, key: k, x0: bx, y0: by, x1: bx + b.w, y1: by + b.d });
    }
    c.trees.forEach((t, ti) => {
      const [s, k] = this.treeSprite(t.kind, ti % 6);
      const h = c.height[idx(Math.floor(t.x), Math.floor(t.y), c.n)] * ZH;
      items.push({ kind: 1, ref: ti, wx: isoX(t.x, t.y), wy: isoY(t.x, t.y, h), sprite: s, key: k, x0: t.x - 0.05, y0: t.y - 0.05, x1: t.x + 0.05, y1: t.y + 0.05 });
    });
    this.items = topoSort(items);
    this.itemOfBuilding = [];
    this.items.forEach((it, i) => { if (it.kind === 0) this.itemOfBuilding[it.ref] = i; });
    for (const it of this.items) if (it.kind === 0) alphaOf(it.sprite);
    for (const t of this.tiles.values()) t.stale = true;
    this.dirty = true; this.instDirty = true;
  }

  // --- WebGL ---
  private initGL() {
    const gls = this.gls!;
    const all: Sprite[] = this.items.map((it) => it.sprite);
    // Baustellen-Grafiken für alle vorkommenden Grundrisse gleich mit in den Atlas
    const dims = new Set<string>();
    for (const b of this.city.buildings) dims.add(`${b.w}|${b.d}`);
    for (const k of dims) {
      const [w, d] = k.split('|').map(Number);
      for (let st = 0; st <= 6; st++) all.push(this.constructionSprite({ w, d } as Building, st / 6));
    }
    gls.initAtlas(all, 1);
    this.instDirty = true;
  }

  private rgbOf(c: string): [number, number, number] {
    let v = this.colorCache.get(c);
    if (!v) { const h = hex(c); v = [h[0] / 255, h[1] / 255, h[2] / 255]; this.colorCache.set(c, v); }
    return v;
  }

  private buildInstances(): SpriteInst[] {
    const st = this.style, col = st.colorOf, cons = st.construction;
    const out: SpriteInst[] = [];
    for (const it of this.items) {
      const s0 = it.sprite;
      if (it.kind === 1) {
        out.push({ x: it.wx + s0.dx, y: it.wy + s0.dy, w: s0.w, h: s0.h, sprite: s0, mode: 0, r: 0, g: 0, b: 0, alpha: col ? 0.55 : 1 });
        continue;
      }
      if (st.hidden?.has(it.ref)) continue;
      const b = this.city.buildings[it.ref];
      const prog = cons?.get(it.ref);
      if (prog !== undefined) {
        const s = this.constructionSprite(b, prog);
        out.push({ x: it.wx + s.dx, y: it.wy + s.dy, w: s.w, h: s.h, sprite: s, mode: 0, r: 0, g: 0, b: 0, alpha: 1 });
        continue;
      }
      if (col) {
        const c = isResidential(b.type) ? col(b) : null;
        const [r, g, bb] = c ? this.rgbOf(c) : [0, 0, 0];
        out.push({ x: it.wx + s0.dx, y: it.wy + s0.dy, w: s0.w, h: s0.h, sprite: s0, mode: c ? 1 : 2, r, g, b: bb, alpha: 1 });
      } else out.push({ x: it.wx + s0.dx, y: it.wy + s0.dy, w: s0.w, h: s0.h, sprite: s0, mode: 0, r: 0, g: 0, b: 0, alpha: 1 });
    }
    return out;
  }

  // Bodenblock als Textur (ohne Abschwächung: die macht der Shader)
  private groundTex(cx: number, cy: number, s: number) {
    const ch = this.drawChunk(cx, cy, s, false);
    const t = this.gls!.groundTexture(ch.canvas, ch.x, ch.y, ch.canvas.width / s, ch.canvas.height / s);
    const g = Object.assign(t, { used: this.useTick, s });
    this.groundGL.set(`${cx},${cy},${s}`, g);
    return g;
  }

  private drawGL() {
    const gls = this.gls!;
    if (gls.lost) { this.dropGL(); this.draw(); return; }
    const z = this.cam.zoom, dpr = this.dpr, eff = z * dpr;
    const tick = ++this.useTick;
    const ox = Math.round((this.viewW / 2 - this.cam.x * z) * dpr), oy = Math.round((this.viewH / 2 - this.cam.y * z) * dpr);
    if (this.instDirty) { gls.setInstances(this.buildInstances()); this.instDirty = false; }
    // Sichtbare Bodenblöcke in Zeichenreihenfolge; fehlende Detailstufen werden im Zeitbudget nachgeladen
    const want = LODS.find((l) => l >= eff * 0.9) ?? LODS[LODS.length - 1];
    const W = this.canvas.width, H = this.canvas.height;
    const vx0 = -ox / eff, vy0 = -oy / eff, vx1 = (W - ox) / eff, vy1 = (H - oy) / eff;
    const mx = (vx1 - vx0) * 0.25, my = (vy1 - vy0) * 0.25;
    const nc = Math.ceil(this.city.n / CH);
    const ground: GroundTex[] = [];
    const work: [number, number, number][] = [], pre: [number, number, number][] = [];
    const ccx = (vx0 + vx1) / 2, ccy = (vy0 + vy1) / 2;
    for (let d = 0; d <= 2 * (nc - 1); d++) for (let cx = 0; cx < nc; cx++) {
      const cy = d - cx; if (cy < 0 || cy >= nc) continue;
      const x0 = isoX(cx * CH, cy * CH + CH), x1 = isoX(cx * CH + CH, cy * CH);
      const y0 = isoY(cx * CH, cy * CH, 6 * ZH), y1 = isoY(cx * CH + CH, cy * CH + CH) + 24;
      const dist = Math.hypot((x0 + x1) / 2 - ccx, (y0 + y1) / 2 - ccy);
      if (x0 > vx1 || x1 < vx0 || y0 > vy1 || y1 < vy0) {
        // knapp außerhalb: vorab laden, damit beim Verschieben nichts fehlt
        if (!(x0 > vx1 + mx || x1 < vx0 - mx || y0 > vy1 + my || y1 < vy0 - my)) {
          const g = this.groundGL.get(`${cx},${cy},${want}`);
          if (g) g.used = tick; else pre.push([cx, cy, dist]);
        }
        continue;
      }
      let g = this.groundGL.get(`${cx},${cy},${want}`);
      if (!g) {
        work.push([cx, cy, dist]);
        for (const s of [...LODS].reverse()) { const o = this.groundGL.get(`${cx},${cy},${s}`); if (o) { g = o; break; } }
      }
      if (g) { g.used = tick; ground.push(g); }
    }
    // Ohne irgendeine Fassung: sofort die grobe Stufe zeichnen (geht schnell)
    let missingAny = false;
    for (const [cx, cy] of work) if (!LODS.some((s) => this.groundGL.has(`${cx},${cy},${s}`))) { this.groundTex(cx, cy, LODS[0]); missingAny = true; }
    if (missingAny) { this.dirty = true; }
    gls.resize(W, H);
    gls.draw(eff, ox, oy, ground, !!this.style.wash);
    // Nachladen im Zeitbudget (nach dem Zeichnen, damit dieses Bild sofort erscheint)
    const t0 = performance.now();
    const queue = [...work.sort((a, b) => a[2] - b[2]), ...(work.length ? [] : pre.sort((a, b) => a[2] - b[2]))];
    let done = 0;
    for (const [cx, cy] of queue) {
      if (done > 0 && performance.now() - t0 > 6) break;
      if (!this.groundGL.has(`${cx},${cy},${want}`)) { this.groundTex(cx, cy, want).used = tick; done++; }
    }
    this.pendingWork = done > 0 || queue.length > done;
    if (done) {
      this.dirty = true;
      // Speicher begrenzen: hochaufgelöste Blöcke, die lange nicht gebraucht wurden, freigeben
      const hi = [...this.groundGL.entries()].filter(([, g]) => g.s > 1).sort((a, b) => a[1].used - b[1].used);
      while (hi.length > 28) { const [k, g] = hi.shift()!; if (g.used === tick) break; gls.freeGround(g); this.groundGL.delete(k); }
    }
    // Überlagerungen (Rahmen, Kräne, Markierungen, Flurstücke) auf der durchsichtigen 2D-Ebene
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.setTransform(eff, 0, 0, eff, ox, oy);
    this.drawOverlays(ctx);
    this.onAfterDraw?.();
  }

  // --- Boden ---
  private chunk(cx: number, cy: number, s: number) {
    const wash = !!this.style.wash;
    const key = `${cx},${cy},${s},${wash ? 1 : 0}`;
    let ch = this.chunks.get(key);
    if (ch) { this.chunks.delete(key); this.chunks.set(key, ch); return ch; } // zuletzt benutzt nach hinten
    ch = this.drawChunk(cx, cy, s, wash);
    this.chunks.set(key, ch);
    // Speicher begrenzen: am längsten unbenutzte hochaufgelöste Blöcke verwerfen
    while (this.chunks.size > 150) {
      let victim: string | null = null;
      for (const [k, c] of this.chunks) if (c.s > 0.5) { victim = k; break; }
      if (!victim) break;
      this.chunks.delete(victim);
    }
    return ch;
  }
  private drawChunk(cx: number, cy: number, s: number, wash: boolean) {
    const x0 = cx * CH, y0 = cy * CH, x1 = x0 + CH, y1 = y0 + CH;
    const minX = isoX(x0, y1), maxX = isoX(x1, y0);
    const minY = isoY(x0, y0, 6 * ZH), maxY = isoY(x1, y1) + 24;
    const cv = document.createElement('canvas');
    cv.width = Math.ceil((maxX - minX) * s);
    cv.height = Math.ceil((maxY - minY) * s);
    const ctx = cv.getContext('2d')!;
    ctx.lineJoin = 'round';
    const p = new Painter(ctx, -minX * s, -minY * s, s);
    drawGroundRegion(p, this.city, x0, y0, x1, y1);
    if (wash) {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(232,230,224,0.55)';
      ctx.fillRect(0, 0, cv.width, cv.height);
    }
    return { canvas: cv, x: minX, y: minY, s };
  }

  // --- Kamera ---
  worldToScreen(wx: number, wy: number): [number, number] {
    return [(wx - this.cam.x) * this.cam.zoom + this.viewW / 2, (wy - this.cam.y) * this.cam.zoom + this.viewH / 2];
  }
  screenToWorld(sx: number, sy: number): [number, number] {
    return [(sx - this.viewW / 2) / this.cam.zoom + this.cam.x, (sy - this.viewH / 2) / this.cam.zoom + this.cam.y];
  }
  tileAt(sx: number, sy: number): [number, number] | null {
    const [wx, wy] = this.screenToWorld(sx, sy);
    // Höhenstufen berücksichtigen: von oben nach unten probieren
    for (let h = 5; h >= 0; h--) {
      const yy = wy + h * ZH;
      const fx = (wx / (TW / 2) + yy / (TH / 2)) / 2;
      const fy = (yy / (TH / 2) - wx / (TW / 2)) / 2;
      const x = Math.floor(fx), y = Math.floor(fy);
      if (x < 0 || y < 0 || x >= this.city.n || y >= this.city.n) continue;
      if (this.city.height[idx(x, y, this.city.n)] === h) return [x, y];
    }
    return null;
  }
  clampCam() {
    const n = this.city.n;
    this.cam.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.cam.zoom));
    const minX = isoX(0, n), maxX = isoX(n, 0);
    this.cam.x = Math.max(minX * 0.85, Math.min(maxX * 0.85, this.cam.x));
    this.cam.y = Math.max(isoY(0, 0) - 100, Math.min(isoY(n, n) + 40, this.cam.y));
  }
  zoomAt(sx: number, sy: number, factor: number) {
    const [wx, wy] = this.screenToWorld(sx, sy);
    this.cam.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.cam.zoom * factor));
    this.cam.x = wx - (sx - this.viewW / 2) / this.cam.zoom;
    this.cam.y = wy - (sy - this.viewH / 2) / this.cam.zoom;
    this.clampCam();
    this.dirty = true;
  }
  pan(dx: number, dy: number) {
    this.cam.x -= dx / this.cam.zoom;
    this.cam.y -= dy / this.cam.zoom;
    this.clampCam();
    this.dirty = true;
  }

  // --- Treffertest ---
  pick(sx: number, sy: number): number | null {
    const [wx, wy] = this.screenToWorld(sx, sy);
    for (let k = this.items.length - 1; k >= 0; k--) {
      const it = this.items[k];
      if (it.kind !== 0) continue;
      if (this.style.hidden?.has(it.ref)) continue;
      const s = it.sprite;
      const lx = wx - (it.wx + s.dx), ly = wy - (it.wy + s.dy);
      if (lx < 0 || ly < 0 || lx >= s.w || ly >= s.h) continue;
      const sc = s.canvas.width / s.w;
      const a = alphaOf(s)[Math.floor(ly * sc) * s.canvas.width + Math.floor(lx * sc)];
      if (a > 120) {
        // Schatten ausschließen: Schattenpixel sind halbtransparent
        return it.ref;
      }
    }
    return null;
  }

  // --- Zeichnen ---
  private drawItems(ctx: CanvasRenderingContext2D, view: { x0: number; y0: number; x1: number; y1: number } | null, lowDetail: boolean) {
    const st = this.style;
    const col = st.colorOf;
    const cons = st.construction;
    for (const it of this.items) {
      const s0 = it.sprite;
      const x = it.wx + s0.dx, y = it.wy + s0.dy;
      if (view && (x > view.x1 || y > view.y1 || x + s0.w < view.x0 || y + s0.h < view.y0)) continue;
      if (it.kind === 1) {
        if (lowDetail && it.ref % 2) continue;
        if (col) { ctx.globalAlpha = 0.55; ctx.drawImage(s0.canvas, x, y, s0.w, s0.h); ctx.globalAlpha = 1; }
        else ctx.drawImage(s0.canvas, x, y, s0.w, s0.h);
        continue;
      }
      if (st.hidden?.has(it.ref)) continue;
      const b = this.city.buildings[it.ref];
      const prog = cons?.get(it.ref);
      if (prog !== undefined) {
        const s = this.constructionSprite(b, prog);
        ctx.drawImage(s.canvas, it.wx + s.dx, it.wy + s.dy, s.w, s.h);
        continue;
      }
      if (col) {
        const c = isResidential(b.type) ? col(b) : null;
        ctx.drawImage(this.tint(s0, it.key, c), x, y, s0.w, s0.h);
      } else ctx.drawImage(s0.canvas, x, y, s0.w, s0.h);
    }
  }

  // --- Kacheln ---
  private levelFor(eff: number) {
    for (const l of LEVELS) if (l >= eff * 0.98) return l;
    return LEVELS[LEVELS.length - 1];
  }

  private renderTile(level: number, tx: number, ty: number, old?: Tile): Tile {
    const cv = old?.canvas ?? document.createElement('canvas');
    cv.width = TILE + 2; cv.height = TILE + 2;
    const ctx = cv.getContext('2d', { alpha: false })!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = level < 0.8 ? 'medium' : 'low';
    // 1 Pixel Rand rundherum, damit zwischen Kacheln keine Nähte entstehen
    ctx.setTransform(level, 0, 0, level, -tx * TILE + 1, -ty * TILE + 1);
    const W = TILE / level, m = 2 / level;
    const r = { x0: tx * W - m, y0: ty * W - m, x1: tx * W + W + m, y1: ty * W + W + m };
    const s = LODS.find((l) => l >= level) ?? LODS[LODS.length - 1];
    const nc = Math.ceil(this.city.n / CH);
    for (let d = 0; d <= 2 * (nc - 1); d++) for (let cx = 0; cx < nc; cx++) {
      const cy = d - cx; if (cy < 0 || cy >= nc) continue;
      const x0 = isoX(cx * CH, cy * CH + CH), x1 = isoX(cx * CH + CH, cy * CH);
      const y0 = isoY(cx * CH, cy * CH, 6 * ZH), y1 = isoY(cx * CH + CH, cy * CH + CH) + 24;
      if (x0 > r.x1 || x1 < r.x0 || y0 > r.y1 || y1 < r.y0) continue;
      const ch = this.chunk(cx, cy, s);
      ctx.drawImage(ch.canvas, ch.x, ch.y, ch.canvas.width / ch.s, ch.canvas.height / ch.s);
    }
    this.drawItems(ctx, r, level < 0.8);
    const t: Tile = old ?? { canvas: cv, level, tx, ty, stale: false, used: 0 };
    t.stale = false;
    return t;
  }

  private evict(keep: Set<string>) {
    if (this.tiles.size <= MAX_TILES) return;
    const list = [...this.tiles.entries()].filter(([k, t]) => !keep.has(k) && t.level !== LEVELS[0]).sort((a, b) => a[1].used - b[1].used);
    for (const [k] of list) { if (this.tiles.size <= MAX_TILES) break; this.tiles.delete(k); }
  }

  // Zeichnet die ganze Stadt in die kleinste Stufe (Rückfallebene, z. B. beim schnellen Herauszoomen)
  prepareOverview() {
    if (this.gls) {
      // Alle Bodenblöcke in grober Stufe vorab als Textur
      const nc = Math.ceil(this.city.n / CH);
      for (let cy = 0; cy < nc; cy++) for (let cx = 0; cx < nc; cx++) if (!this.groundGL.has(`${cx},${cy},${LODS[0]}`)) this.groundTex(cx, cy, LODS[0]);
      return;
    }
    const L = LEVELS[0], W = TILE / L, n = this.city.n;
    const minX = isoX(0, n), maxX = isoX(n, 0), minY = isoY(0, 0, 160), maxY = isoY(n, n) + 40;
    for (let ty = Math.floor(minY / W); ty <= Math.floor(maxY / W); ty++)
      for (let tx = Math.floor(minX / W); tx <= Math.floor(maxX / W); tx++) {
        const k = `${L}|${tx}|${ty}`;
        if (!this.tiles.has(k)) this.tiles.set(k, this.renderTile(L, tx, ty));
      }
  }

  private blit(ctx: CanvasRenderingContext2D, t: Tile) {
    const W = TILE / t.level, px = 1 / t.level;
    // Quelle mit halbem Pixel Überlappung, damit keine Nähte sichtbar sind
    ctx.drawImage(t.canvas, 0.5, 0.5, TILE + 1, TILE + 1, t.tx * W - px / 2, t.ty * W - px / 2, W + px, W + px);
  }

  draw() {
    if (this.gls) { this.drawGL(); return; }
    const ctx = this.ctx;
    const z = this.cam.zoom, dpr = this.dpr;
    const eff = z * dpr;
    const level = this.levelFor(eff);
    const tick = ++this.useTick;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    // Verschiebung auf ganze Bildschirmpixel runden: Kacheln bleiben scharf
    const ox = Math.round((this.viewW / 2 - this.cam.x * z) * dpr), oy = Math.round((this.viewH / 2 - this.cam.y * z) * dpr);
    ctx.setTransform(eff, 0, 0, eff, ox, oy);
    const vx0 = -ox / eff, vy0 = -oy / eff, vx1 = (this.canvas.width - ox) / eff, vy1 = (this.canvas.height - oy) / eff;
    const W = TILE / level;
    const tx0 = Math.floor(vx0 / W), tx1 = Math.floor(vx1 / W), ty0 = Math.floor(vy0 / W), ty1 = Math.floor(vy1 / W);
    const keep = new Set<string>();
    const missing: [number, number, number][] = [], stale: [number, number, number][] = [];
    const present: Tile[] = [];
    const cx = (tx0 + tx1) / 2, cy = (ty0 + ty1) / 2;
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const k = `${level}|${tx}|${ty}`;
      keep.add(k);
      const t = this.tiles.get(k);
      const dist = Math.hypot(tx - cx, ty - cy);
      if (!t) missing.push([tx, ty, dist]);
      else { t.used = tick; present.push(t); if (t.stale) stale.push([tx, ty, dist]); }
    }
    // Rückfallebenen unter fehlende Kacheln: Übersicht und zuletzt benutzte Zoomstufe
    if (missing.length) {
      for (const t of this.tiles.values()) if (t.level === LEVELS[0]) this.blit(ctx, t);
      if (this.lastLevel !== level && this.lastLevel > 0) {
        const L = this.lastLevel, WL = TILE / L;
        for (let ty = Math.floor(vy0 / WL); ty <= Math.floor(vy1 / WL); ty++) for (let tx = Math.floor(vx0 / WL); tx <= Math.floor(vx1 / WL); tx++) {
          const t = this.tiles.get(`${L}|${tx}|${ty}`);
          if (t) { t.used = tick; keep.add(`${L}|${tx}|${ty}`); this.blit(ctx, t); }
        }
      }
    }
    for (const t of present) this.blit(ctx, t);
    if (!missing.length) this.lastLevel = level;

    // Kacheln nachzeichnen: erst fehlende in der Mitte, dann veraltete, dann ein Rand für das Verschieben
    const t0 = performance.now();
    const work = [...missing.sort((a, b) => a[2] - b[2]), ...stale.sort((a, b) => a[2] - b[2])];
    if (!work.length) {
      for (let ty = ty0 - 1; ty <= ty1 + 1; ty++) for (let tx = tx0 - 1; tx <= tx1 + 1; tx++) {
        if (ty >= ty0 && ty <= ty1 && tx >= tx0 && tx <= tx1) continue;
        const k = `${level}|${tx}|${ty}`; keep.add(k);
        const t = this.tiles.get(k);
        if (!t || t.stale) work.push([tx, ty, 0]); else t.used = tick;
      }
      if (!work.length) for (const t of this.tiles.values()) if (t.level === LEVELS[0] && t.stale) { work.push([t.tx, t.ty, -1]); break; }
    }
    let done = 0;
    for (const [tx, ty, flag] of work) {
      if (done > 0 && performance.now() - t0 > FRAME_BUDGET) break;
      const L = flag === -1 ? LEVELS[0] : level;
      const k = `${L}|${tx}|${ty}`;
      const t = this.renderTile(L, tx, ty, this.tiles.get(k));
      t.used = tick;
      this.tiles.set(k, t);
      done++;
    }
    this.pendingWork = done < work.length || done > 0;
    if (done) this.evict(keep);

    ctx.setTransform(eff, 0, 0, eff, ox, oy);
    this.drawOverlays(ctx);
    this.onAfterDraw?.();
  }

  private tileDiamond(ctx: CanvasRenderingContext2D, x: number, y: number, z = 0) {
    ctx.moveTo(isoX(x, y), isoY(x, y, z));
    ctx.lineTo(isoX(x + 1, y), isoY(x + 1, y, z));
    ctx.lineTo(isoX(x + 1, y + 1), isoY(x + 1, y + 1, z));
    ctx.lineTo(isoX(x, y + 1), isoY(x, y + 1, z));
    ctx.closePath();
  }

  private drawOverlays(ctx: CanvasRenderingContext2D) {
    const st = this.style, c = this.city, z = this.cam.zoom;
    if (st.showParcels) {
      for (const p of c.parcels) {
        const state = st.parcelState?.(p.id) ?? 'free';
        const fill = state === 'zoned' ? 'rgba(214,140,40,0.38)' : state === 'building' ? 'rgba(214,140,40,0.2)' : state === 'built' ? 'rgba(0,0,0,0)' : 'rgba(255,255,255,0.22)';
        const stroke = state === 'free' ? 'rgba(255,255,255,0.9)' : '#d68c28';
        ctx.beginPath();
        for (const t of p.tiles) if (c.ground[t] === Ground.Free || state !== 'free') this.tileDiamond(ctx, t % c.n, Math.floor(t / c.n));
        ctx.fillStyle = fill; ctx.fill();
        ctx.strokeStyle = stroke; ctx.lineWidth = 1.2 / z;
        ctx.setLineDash(state === 'free' ? [4 / z, 3 / z] : []);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    // Auswahl/Hover-Rahmen
    const outline = (id: number, color: string, w: number) => {
      const b = c.buildings[id];
      if (!b) return;
      const h = c.height[idx(b.x, b.y, c.n)] * ZH;
      const x0 = b.x + b.ox, y0 = b.y + b.oy;
      ctx.beginPath();
      ctx.moveTo(isoX(x0, y0), isoY(x0, y0, h));
      ctx.lineTo(isoX(x0 + b.w, y0), isoY(x0 + b.w, y0, h));
      ctx.lineTo(isoX(x0 + b.w, y0 + b.d), isoY(x0 + b.w, y0 + b.d, h));
      ctx.lineTo(isoX(x0, y0 + b.d), isoY(x0, y0 + b.d, h));
      ctx.closePath();
      ctx.strokeStyle = color; ctx.lineWidth = w / z; ctx.stroke();
    };
    if (this.hover !== null && this.hover !== st.selected) outline(this.hover, 'rgba(255,255,255,0.85)', 1.5);
    if (st.selected != null) outline(st.selected, '#f2a93b', 2.5);
    // Kräne auf Baustellen (leicht animiert)
    if (st.construction && z > 0.3) {
      for (const [id, prog] of st.construction) {
        const b = c.buildings[id];
        const bx = b.x + b.ox + b.w * 0.8, by = b.y + b.oy + 0.2;
        const h = c.height[idx(b.x, b.y, c.n)] * ZH;
        const top = 60 + b.floors * 2;
        const X = isoX(bx, by), Y = isoY(bx, by, h);
        const ang = Math.sin(this.time / 2500 + id) * 0.6 + (prog - 0.5);
        ctx.strokeStyle = '#d9a12b'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X, Y - top); ctx.stroke();
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(X - Math.cos(ang) * 10, Y - top + Math.sin(ang) * 3); ctx.lineTo(X + Math.cos(ang) * 34, Y - top - Math.sin(ang) * 10); ctx.stroke();
        ctx.strokeStyle = 'rgba(60,60,60,0.7)'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(X + Math.cos(ang) * 26, Y - top - Math.sin(ang) * 8); ctx.lineTo(X + Math.cos(ang) * 26, Y - top * 0.45); ctx.stroke();
      }
    }
    // Markierungen (Lena, Bewerbungen)
    if (st.markers) {
      for (const m of st.markers) {
        const h = c.height[idx(Math.floor(m.x), Math.floor(m.y), c.n)] * ZH;
        const X = isoX(m.x + 0.5, m.y + 0.5), Y = isoY(m.x + 0.5, m.y + 0.5, h) - 34;
        const r = 7 / Math.max(0.6, z);
        const color = m.kind === 'lena' || m.kind === 'home' ? '#f2a93b' : m.kind === 'apply' ? '#e6e2d6' : m.kind === 'move' ? '#5fa0d6' : '#c4473a';
        ctx.fillStyle = color; ctx.strokeStyle = '#1c2125'; ctx.lineWidth = 1.5 / Math.max(0.6, z);
        ctx.beginPath();
        ctx.moveTo(X, Y + r * 2.2);
        ctx.arc(X, Y, r, Math.PI * 0.8, Math.PI * 0.2);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#1c2125';
        ctx.beginPath(); ctx.arc(X, Y, r * 0.38, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

function topoSort(items: Item[]): Item[] {
  // Räumliches Raster über die Bildschirm-Rechtecke, Kanten nur zwischen überlappenden Objekten
  const n = items.length;
  const G = 96;
  const buckets = new Map<number, number[]>();
  const rect = items.map((it) => [it.wx + it.sprite.dx, it.wy + it.sprite.dy, it.wx + it.sprite.dx + it.sprite.w, it.wy + it.sprite.dy + it.sprite.h]);
  rect.forEach((r, i) => {
    for (let gx = Math.floor(r[0] / G); gx <= Math.floor(r[2] / G); gx++)
      for (let gy = Math.floor(r[1] / G); gy <= Math.floor(r[3] / G); gy++) {
        const k = gx * 100000 + gy;
        let b = buckets.get(k); if (!b) { b = []; buckets.set(k, b); } b.push(i);
      }
  });
  const behind: number[][] = Array.from({ length: n }, () => []); // behind[i] = Objekte, die vor i gezeichnet werden müssen
  const seen = new Set<number>();
  const centerKey = (it: Item) => (it.x0 + it.x1) / 2 + (it.y0 + it.y1) / 2;
  for (const list of buckets.values()) {
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
      const i = list[a], j = list[b];
      const pk = i < j ? i * n + j : j * n + i;
      if (seen.has(pk)) continue;
      seen.add(pk);
      const A = items[i], B = items[j];
      const ri = rect[i], rj = rect[j];
      if (ri[0] >= rj[2] || rj[0] >= ri[2] || ri[1] >= rj[3] || rj[1] >= ri[3]) continue;
      // A liegt hinter B, wenn A vollständig auf der -x- oder -y-Seite von B liegt
      const aBehind = A.x1 <= B.x0 + 1e-6 || A.y1 <= B.y0 + 1e-6;
      const bBehind = B.x1 <= A.x0 + 1e-6 || B.y1 <= A.y0 + 1e-6;
      if (aBehind && !bBehind) behind[j].push(i);
      else if (bBehind && !aBehind) behind[i].push(j);
      else if (centerKey(A) <= centerKey(B)) behind[j].push(i);
      else behind[i].push(j);
    }
  }
  const order: Item[] = [];
  const state = new Uint8Array(n);
  // Iterative Tiefensuche, Startreihenfolge nach Tiefe
  const start = items.map((_, i) => i).sort((a, b) => centerKey(items[a]) - centerKey(items[b]));
  for (const s of start) {
    if (state[s]) continue;
    const stack: [number, number][] = [[s, 0]];
    state[s] = 1;
    while (stack.length) {
      const top = stack[stack.length - 1];
      const [v, k] = top;
      if (k < behind[v].length) {
        top[1]++;
        const w = behind[v][k];
        if (!state[w]) { state[w] = 1; stack.push([w, 0]); }
      } else {
        stack.pop();
        state[v] = 2;
        order.push(items[v]);
      }
    }
  }
  return order;
}
