// Canvas-2D-Renderer der isometrischen Stadt.
// Boden wird in Blöcken (16×16 Kacheln) je Detailstufe vorgerendert; Gebäude und Bäume
// sind gecachte Sprites, die pro Bild nur kopiert werden. Gezeichnet wird nur bei Änderungen.
import { Building, City, Ground, idx, isResidential } from '../city/types';
import { drawGroundRegion } from './ground';
import { TH, TW, ZH, isoX, isoY } from './iso';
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

const CH = 16;
const LODS = [0.5, 1, 2];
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
  private far: { canvas: HTMLCanvasElement; x: number; y: number; ver: string } | null = null;
  private styleVer = 0;
  onAfterDraw?: () => void;
  time = 0;

  constructor(canvas: HTMLCanvasElement, city: City, cam?: Camera) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.city = city;
    this.cam = cam ?? { x: 0, y: isoY(city.n / 2, city.n / 2), zoom: 0.5 };
    this.buildItems();
    const loop = (t: number) => {
      this.time = t;
      if (this.dirty || (this.style.construction && this.style.construction.size > 0 && this.cam.zoom > 0.45)) {
        this.draw();
        this.dirty = false;
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy() { cancelAnimationFrame(this.raf); }
  invalidate() { this.dirty = true; }
  setStyle(s: MapStyle) { this.style = s; this.styleVer++; this.far = null; this.dirty = true; }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.round(r.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * this.dpr));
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
    this.far = null;
    this.dirty = true;
  }

  // --- Boden ---
  private chunk(cx: number, cy: number, s: number) {
    const wash = !!this.style.wash;
    const key = `${cx},${cy},${s},${wash ? 1 : 0}`;
    let ch = this.chunks.get(key);
    if (ch) return ch;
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
    ch = { canvas: cv, x: minX, y: minY, s };
    this.chunks.set(key, ch);
    // Speicher begrenzen: hochaufgelöste Blöcke verwerfen, wenn zu viele
    if (this.chunks.size > 60) {
      for (const k of this.chunks.keys()) { if (k.includes(',2,')) { this.chunks.delete(k); break; } }
    }
    return ch;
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
      if (!s.alpha) {
        const d = s.canvas.getContext('2d')!.getImageData(0, 0, s.canvas.width, s.canvas.height).data;
        s.alpha = new Uint8Array(d.length / 4);
        for (let i = 0; i < s.alpha.length; i++) s.alpha[i] = d[i * 4 + 3];
      }
      const sc = s.canvas.width / s.w;
      const a = s.alpha[Math.floor(ly * sc) * s.canvas.width + Math.floor(lx * sc)];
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

  private buildFar() {
    const n = this.city.n, s = 0.5;
    const minX = isoX(0, n), maxX = isoX(n, 0), minY = isoY(0, 0, 160), maxY = isoY(n, n) + 30;
    const cv = document.createElement('canvas');
    cv.width = Math.ceil((maxX - minX) * s); cv.height = Math.ceil((maxY - minY) * s);
    const ctx = cv.getContext('2d')!;
    ctx.scale(s, s);
    ctx.translate(-minX, -minY);
    const nc = Math.ceil(n / CH);
    for (let d = 0; d <= 2 * (nc - 1); d++) for (let cx = 0; cx < nc; cx++) {
      const cy = d - cx; if (cy < 0 || cy >= nc) continue;
      const ch = this.chunk(cx, cy, 0.5);
      ctx.drawImage(ch.canvas, ch.x, ch.y, ch.canvas.width / ch.s, ch.canvas.height / ch.s);
    }
    this.drawItems(ctx, null, false);
    this.far = { canvas: cv, x: minX, y: minY, ver: '' };
  }

  draw() {
    const ctx = this.ctx;
    const z = this.cam.zoom, dpr = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1c2125';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = z * dpr < 0.8 ? 'medium' : 'low';
    ctx.setTransform(z * dpr, 0, 0, z * dpr, (this.viewW / 2 - this.cam.x * z) * dpr, (this.viewH / 2 - this.cam.y * z) * dpr);
    const [vx0, vy0] = this.screenToWorld(0, 0);
    const [vx1, vy1] = this.screenToWorld(this.viewW, this.viewH);
    const view = { x0: vx0, y0: vy0, x1: vx1, y1: vy1 };
    const eff = z * dpr;
    if (eff < 0.55) {
      if (!this.far) this.buildFar();
      const f = this.far!;
      ctx.drawImage(f.canvas, f.x, f.y, f.canvas.width / 0.5, f.canvas.height / 0.5);
    } else {
      const s = LODS.find((l) => l >= eff) ?? 2;
      const n = this.city.n, nc = Math.ceil(n / CH);
      for (let d = 0; d <= 2 * (nc - 1); d++) for (let cx = 0; cx < nc; cx++) {
        const cy = d - cx; if (cy < 0 || cy >= nc) continue;
        const x0 = isoX(cx * CH, cy * CH + CH), x1 = isoX(cx * CH + CH, cy * CH);
        const y0 = isoY(cx * CH, cy * CH, 6 * ZH), y1 = isoY(cx * CH + CH, cy * CH + CH) + 24;
        if (x0 > view.x1 || x1 < view.x0 || y0 > view.y1 || y1 < view.y0) continue;
        const ch = this.chunk(cx, cy, s);
        ctx.drawImage(ch.canvas, ch.x, ch.y, ch.canvas.width / ch.s, ch.canvas.height / ch.s);
      }
      this.drawItems(ctx, view, eff < 0.8);
    }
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
