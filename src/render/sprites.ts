// Prozedural gezeichnete isometrische Gebäude- und Baum-Sprites.
// Jedes Sprite wird einmal in ein Offscreen-Canvas gezeichnet und danach nur noch kopiert.
import { BType, Building } from '../city/types';
import { FH, SPRITE_SCALE as S, TH, TW, shade } from './iso';

export interface Sprite {
  canvas: HTMLCanvasElement;
  // Versatz der linken oberen Sprite-Ecke relativ zum Bildpunkt der Grundriss-Ursprungsecke (Weltpixel)
  dx: number;
  dy: number;
  w: number; // Weltpixel
  h: number;
  alpha?: Uint8Array; // für Treffertests (lazy)
}

type P3 = [number, number, number];

export class Painter {
  ctx: CanvasRenderingContext2D;
  ox: number;
  oy: number;
  s: number;
  constructor(ctx: CanvasRenderingContext2D, ox: number, oy: number, s = S) {
    this.ctx = ctx; this.ox = ox; this.oy = oy; this.s = s;
  }
  p(x: number, y: number, z: number): [number, number] {
    return [((x - y) * (TW / 2)) * this.s + this.ox, ((x + y) * (TH / 2) - z) * this.s + this.oy];
  }
  poly(pts: P3[], fill: string, stroke?: string, lw = 1) {
    const c = this.ctx;
    c.beginPath();
    pts.forEach((q, i) => { const [a, b] = this.p(q[0], q[1], q[2]); if (i) c.lineTo(a, b); else c.moveTo(a, b); });
    c.closePath();
    c.fillStyle = fill; c.fill();
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
  }
  line(a: P3, b: P3, color: string, lw = 1) {
    const c = this.ctx;
    const [x1, y1] = this.p(...a), [x2, y2] = this.p(...b);
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.strokeStyle = color; c.lineWidth = lw; c.stroke();
  }
  // Quader: sichtbar sind Oberseite, linke Front (y = y1) und rechte Front (x = x1)
  box(x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, wall: string, top: string, edge = true) {
    const L = shade(wall, 0.74), Rr = shade(wall, 0.9);
    this.poly([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], L);
    this.poly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], Rr);
    this.poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], top);
    if (edge) {
      const e = 'rgba(40,35,30,0.35)';
      this.line([x1, y1, z0], [x1, y1, z1], e, 1);
      this.line([x0, y1, z1], [x1, y1, z1], 'rgba(255,255,255,0.25)', 1);
      this.line([x1, y0, z1], [x1, y1, z1], 'rgba(255,255,255,0.25)', 1);
    }
  }
  // Fensterraster auf beiden sichtbaren Fronten
  windows(x0: number, y0: number, x1: number, y1: number, zBase: number, floors: number, opt: {
    spacing?: number; ww?: number; wh?: number; color?: string; frame?: string; firstFloor?: number; skipGround?: boolean; fh?: number;
  } = {}) {
    const sp = opt.spacing ?? 0.16, ww = opt.ww ?? 0.07, fh = opt.fh ?? FH, wh = opt.wh ?? fh * 0.5;
    const glassL = opt.color ?? '#3f4d5c', glassR = shade(opt.color ?? '#3f4d5c', 1.25);
    for (let f = opt.skipGround ? 1 : 0; f < floors; f++) {
      const z = zBase + f * fh + (fh - wh) * 0.55;
      // linke Front entlang x
      const nL = Math.max(1, Math.floor((x1 - x0 - 0.04) / sp));
      const offL = (x1 - x0 - nL * sp) / 2 + (sp - ww) / 2;
      for (let k = 0; k < nL; k++) {
        const u = x0 + offL + k * sp;
        this.poly([[u, y1, z], [u + ww, y1, z], [u + ww, y1, z + wh], [u, y1, z + wh]], glassL);
      }
      const nR = Math.max(1, Math.floor((y1 - y0 - 0.04) / sp));
      const offR = (y1 - y0 - nR * sp) / 2 + (sp - ww) / 2;
      for (let k = 0; k < nR; k++) {
        const u = y0 + offR + k * sp;
        this.poly([[x1, u, z], [x1, u + ww, z], [x1, u + ww, z + wh], [x1, u, z + wh]], glassR);
      }
    }
  }
  // Satteldach; ridgeX = First parallel zur x-Achse
  gable(x0: number, y0: number, x1: number, y1: number, z: number, rh: number, roof: string, wall: string, ridgeX: boolean) {
    if (ridgeX) {
      const ym = (y0 + y1) / 2, zr = z + rh;
      this.poly([[x0, y0, z], [x1, y0, z], [x1, ym, zr], [x0, ym, zr]], shade(roof, 1.08));
      this.poly([[x1, y0, z], [x1, y1, z], [x1, ym, zr]], shade(wall, 0.9));
      this.poly([[x0, y1, z], [x1, y1, z], [x1, ym, zr], [x0, ym, zr]], shade(roof, 0.82));
      this.line([x0, ym, zr], [x1, ym, zr], shade(roof, 0.6), 1);
    } else {
      const xm = (x0 + x1) / 2, zr = z + rh;
      this.poly([[x0, y0, z], [x0, y1, z], [xm, y1, zr], [xm, y0, zr]], shade(roof, 1.05));
      this.poly([[x0, y1, z], [x1, y1, z], [xm, y1, zr]], shade(wall, 0.74));
      this.poly([[x1, y0, z], [x1, y1, z], [xm, y1, zr], [xm, y0, zr]], shade(roof, 0.95));
      this.line([xm, y0, zr], [xm, y1, zr], shade(roof, 0.6), 1);
    }
  }
  // Walmdach
  hip(x0: number, y0: number, x1: number, y1: number, z: number, rh: number, roof: string) {
    const zr = z + rh;
    if (x1 - x0 >= y1 - y0) {
      const ins = (y1 - y0) / 2, ym = (y0 + y1) / 2;
      const r0: P3 = [x0 + ins, ym, zr], r1: P3 = [x1 - ins, ym, zr];
      this.poly([[x0, y0, z], [x1, y0, z], r1, r0], shade(roof, 1.08));
      this.poly([[x0, y0, z], [x0, y1, z], r0], shade(roof, 1.02));
      this.poly([[x1, y0, z], [x1, y1, z], r1], shade(roof, 0.95));
      this.poly([[x0, y1, z], [x1, y1, z], r1, r0], shade(roof, 0.8));
    } else {
      const ins = (x1 - x0) / 2, xm = (x0 + x1) / 2;
      const r0: P3 = [xm, y0 + ins, zr], r1: P3 = [xm, y1 - ins, zr];
      this.poly([[x0, y0, z], [x0, y1, z], r1, r0], shade(roof, 1.04));
      this.poly([[x0, y0, z], [x1, y0, z], r0], shade(roof, 1.08));
      this.poly([[x1, y0, z], [x1, y1, z], r1, r0], shade(roof, 0.95));
      this.poly([[x0, y1, z], [x1, y1, z], r1], shade(roof, 0.8));
    }
  }
  shadow(x0: number, y0: number, x1: number, y1: number, h: number) {
    const len = Math.min(1.1, h / 60);
    this.poly([[x0, y1, 0], [x1, y1, 0], [x1 - len * 0.35, y1 + len, 0], [x0 - len * 0.35, y1 + len, 0]], 'rgba(30,40,30,0.18)');
  }
}

function makeSprite(fw: number, fd: number, height: number, draw: (p: Painter) => void, pad = 0.6): Sprite {
  // Weltpixel-Umriss: x von -(fd+pad)*TW/2 bis (fw+pad)*TW/2
  const minX = -(fd + pad) * TW / 2, maxX = (fw + pad) * TW / 2;
  const minY = -height - 24, maxY = (fw + fd + pad * 2) * TH / 2;
  const w = maxX - minX, h = maxY - minY;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w * S); cv.height = Math.ceil(h * S);
  const ctx = cv.getContext('2d')!;
  ctx.lineJoin = 'round';
  draw(new Painter(ctx, -minX * S, -minY * S));
  return { canvas: cv, dx: minX, dy: minY, w: cv.width / S, h: cv.height / S };
}

// --- Farbpaletten (natürlich, warm, nicht knallig) ---
const PLASTER = ['#e9dcc0', '#e6c99a', '#d9b28c', '#e8e2d2', '#cfd3c2', '#e3c4a8', '#d8cbb0'];
const ROOF_RED = ['#b0553b', '#a24a35', '#bd6446', '#93462f'];
const ROOF_DARK = ['#5b5a5e', '#4c4f55', '#6a5a52'];
const BRICK = ['#a35a3f', '#94503a', '#b06a48'];
const CONCRETE = ['#d8d6cf', '#cfcdc4', '#e2ded3'];

const pick = <T,>(arr: T[], k: number) => arr[((k % arr.length) + arr.length) % arr.length];

export function buildingKey(b: Building) {
  return `${b.type}|${b.variant}|${b.floors}|${b.w}|${b.d}`;
}

export function drawBuilding(b: Building): Sprite {
  const W = b.w, D = b.d, v = b.variant, F = b.floors;
  switch (b.type) {
    case BType.EFH: {
      const ins = W < 1 || D < 1 ? 0.08 : 0.2;
      const x0 = ins, y0 = ins, x1 = W - ins, y1 = D - ins;
      const hgt = F * FH + 2;
      const wall = pick(['#f0e8d8', '#ece0c6', '#e8d8bd', '#f2ede2', '#dcd3c0', '#e9d6c3'], v);
      const roof = v % 3 === 2 ? pick(ROOF_DARK, v) : pick(ROOF_RED, v);
      // Varianten: 0–5 Satteldachhaus, 6 Bungalow, 7 Stadtvilla, 8 moderner Kubus, 9 Holzhaus
      if (v === 6) {
        const h1 = FH + 2;
        return makeSprite(W, D, h1 + 8, (p) => {
          p.shadow(x0, y0, x1, y1, h1 + 4);
          p.box(x0, y0, x1, y1, 0, h1, '#e9e4d8', '#e9e4d8');
          p.windows(x0, y0, x1, y1, 1, 1, { spacing: 0.2, ww: 0.12, color: '#4a5866' });
          p.box(x0 - 0.04, y0 - 0.04, x1 + 0.04, y1 + 0.04, h1, h1 + 1.5, '#8c8a84', '#a3a09a', false);
        });
      }
      if (v === 7) {
        const h2 = 2 * FH + 3;
        return makeSprite(W, D, h2 + 14, (p) => {
          p.shadow(x0, y0, x1, y1, h2 + 8);
          p.box(x0, y0, x1, y1, 0, h2, '#efe6d2', '#efe6d2');
          p.windows(x0, y0, x1, y1, 1, 2, { spacing: 0.15, ww: 0.06, fh: FH + 1.5, color: '#465363' });
          p.hip(x0 - 0.04, y0 - 0.04, x1 + 0.04, y1 + 0.04, h2, 10, pick(ROOF_DARK, 1));
        });
      }
      if (v === 8) {
        const h2 = F * FH + 2;
        return makeSprite(W, D, h2 + 8, (p) => {
          p.shadow(x0, y0, x1, y1, h2 + 4);
          p.box(x0, y0, x1, y1, 0, h2, '#f4f3ef', '#f4f3ef');
          p.windows(x0, y0, x1, y1, 1, F, { spacing: 0.26, ww: 0.18, wh: FH * 0.7, color: '#56677a' });
          p.box(x0 + 0.05, y0 + 0.05, x1 - 0.05, y1 - 0.05, h2, h2 + 1, '#9a978f', '#b0ada5', false);
          if (W >= 1 && D >= 1) p.poly([[x1 + 0.02, y0 + 0.15, 0.5], [x1 + 0.12, y0 + 0.15, 0.5], [x1 + 0.12, y0 + 0.4, 0.5], [x1 + 0.02, y0 + 0.4, 0.5]], '#6fb4cf');
        });
      }
      const wall2 = v === 9 ? '#8a6248' : wall;
      return makeSprite(W, D, hgt + 14, (p) => {
        p.shadow(x0, y0, x1, y1, hgt + 10);
        p.box(x0, y0, x1, y1, 0, hgt, wall2, wall2);
        if (v === 9) for (let k = 1; k < 6; k++) p.line([x0, y1, (hgt * k) / 6], [x1, y1, (hgt * k) / 6], 'rgba(40,25,15,0.25)', 1);
        p.windows(x0, y0, x1, y1, 1, F, { spacing: 0.17, ww: 0.07, color: '#4a5866' });
        if (v % 4 === 1 && W >= 1 && D >= 1) p.box(x1 - 0.02, y0 + 0.15, Math.min(W - 0.02, x1 + 0.14), y0 + 0.45, 0, 5, '#d3cdc0', '#9b988f'); // Garage
        p.gable(x0 - 0.03, y0 - 0.03, x1 + 0.03, y1 + 0.03, hgt, 9 + (v % 2) * 2, v === 9 ? '#4b4c4f' : roof, wall2, W >= D ? v % 2 === 0 : v % 2 === 1);
        if (v % 5 === 3) p.box((x0 + x1) / 2 - 0.05, (y0 + y1) / 2 - 0.05, (x0 + x1) / 2 + 0.05, (y0 + y1) / 2 + 0.05, hgt + 4, hgt + 11, '#8b5a44', '#7a4e3b', false); // Schornstein
      });
    }
    case BType.Altbau: {
      const x0 = 0.02, y0 = 0.02, x1 = W - 0.02, y1 = D - 0.02;
      const hgt = F * (FH + 1.2);
      const wall = pick(PLASTER, v);
      const roof = pick(ROOF_RED, v + F);
      return makeSprite(W, D, hgt + 12, (p) => {
        p.shadow(x0, y0, x1, y1, hgt);
        p.box(x0, y0, x1, y1, 0, hgt, wall, wall);
        p.box(x0, y0, x1, y1, 0, FH + 1, shade(wall, 0.92), wall, false); // Sockel/Ladenzone
        p.windows(x0, y0, x1, y1, 0, F, { spacing: 0.13, ww: 0.06, fh: FH + 1.2, color: '#3d4754', skipGround: true });
        // Gesims
        p.line([x0, y1, hgt - 1], [x1, y1, hgt - 1], shade(wall, 0.6), 1.5);
        p.line([x1, y0, hgt - 1], [x1, y1, hgt - 1], shade(wall, 0.7), 1.5);
        // Mansarddach (abgeflacht)
        if (v % 3 === 0) p.hip(x0, y0, x1, y1, hgt, 8, roof);
        else p.gable(x0, y0, x1, y1, hgt, 9, roof, wall, W > D || (W === D && v % 2 === 0));
      });
    }
    case BType.Nachkrieg: {
      const ins = 0.1;
      const x0 = W < 1 ? 0.04 : ins, y0 = D < 1 ? 0.04 : ins, x1 = W - (W < 1 ? 0.04 : ins), y1 = D - (D < 1 ? 0.04 : ins);
      const hgt = F * FH;
      const wall = pick(['#e4dcc8', '#d9d2bf', '#e8dfc6', '#d6cdb5'], v);
      const roof = pick(['#9b5640', '#8a4f3d', '#a86448', '#6e6461'], v);
      return makeSprite(W, D, hgt + 12, (p) => {
        p.shadow(x0, y0, x1, y1, hgt);
        p.box(x0, y0, x1, y1, 0, hgt, wall, wall);
        p.windows(x0, y0, x1, y1, 0, F, { spacing: 0.15, ww: 0.065, color: '#46525e' });
        p.gable(x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, hgt, 7, roof, wall, W >= D);
      });
    }
    case BType.Platte: {
      const point = v === 3;
      const ins = point ? 0.14 : 0.12;
      const x0 = point ? ins : 0.05, y0 = ins, x1 = W - (point ? ins : 0.05), y1 = D - ins;
      const hgt = F * FH * 0.92;
      const wall = pick(CONCRETE, v);
      const accent = pick(['#c98f62', '#8fa3a8', '#b7a36a'], v + F);
      return makeSprite(W, D, hgt + 10, (p) => {
        p.shadow(x0, y0, x1, y1, hgt);
        p.box(x0, y0, x1, y1, 0, hgt, wall, shade(wall, 0.95));
        // Plattenfugen
        for (let f = 1; f < F; f++) {
          const z = f * FH * 0.92;
          p.line([x0, y1, z], [x1, y1, z], 'rgba(90,90,85,0.25)', 1);
          p.line([x1, y0, z], [x1, y1, z], 'rgba(90,90,85,0.2)', 1);
        }
        p.windows(x0, y0, x1, y1, 0, F, { spacing: 0.12, ww: 0.06, fh: FH * 0.92, color: '#4b5662' });
        // Treppenhaus-Streifen in Akzentfarbe
        const n = Math.max(1, Math.round((x1 - x0) / 1));
        for (let k = 0; k < n; k++) {
          const u = x0 + ((k + 0.5) * (x1 - x0)) / n;
          p.poly([[u - 0.035, y1, 2], [u + 0.035, y1, 2], [u + 0.035, y1, hgt - 2], [u - 0.035, y1, hgt - 2]], shade(accent, 0.8));
        }
        p.box(x0 + 0.05, y0 + 0.05, x1 - 0.05, y1 - 0.05, hgt, hgt + 1.5, shade(wall, 0.85), shade(wall, 0.85), false);
        if (point) p.box(x0 + (x1 - x0) * 0.3, y0 + (y1 - y0) * 0.3, x1 - (x1 - x0) * 0.3, y1 - (y1 - y0) * 0.3, hgt, hgt + 6, '#bdbab2', '#c9c6be');
      });
    }
    case BType.NeubauMFH: {
      const half = W < 1 || D < 1;
      const x0 = half && W < 1 ? 0.04 : 0.1, y0 = half && D < 1 ? 0.04 : 0.1, x1 = W - x0, y1 = D - y0;
      const hgt = F * FH;
      const wall = pick(['#f1efe9', '#e8e4dc', '#d9d6cf', '#5d6064'], v);
      const dark = v === 3;
      return makeSprite(W, D, hgt + 10, (p) => {
        p.shadow(x0, y0, x1, y1, hgt);
        p.box(x0, y0, x1, y1, 0, hgt, wall, wall);
        p.windows(x0, y0, x1, y1, 0, F, { spacing: 0.18, ww: 0.11, wh: FH * 0.62, color: dark ? '#9fb0bd' : '#47566a' });
        // Balkonbänder
        for (let f = 1; f < F; f++) {
          const z = f * FH;
          p.line([x0, y1 + 0.03, z], [x1, y1 + 0.03, z], dark ? '#d9d6cf' : shade(wall, 0.7), 1.5);
        }
        // Staffelgeschoss mit Dachgarten
        p.box(x0, y0, x1, y1, hgt, hgt + 1, shade(wall, 0.85), v % 2 ? '#8aa56a' : '#b6b3ab', false);
        p.box(x0 + 0.12, y0 + 0.12, x1 - 0.25, y1 - 0.2, hgt, hgt + FH * 0.8, wall, shade(wall, 0.97));
      });
    }
    case BType.Hochhaus:
    case BType.Buero: {
      const office = b.type === BType.Buero;
      const ins = 0.16;
      const x0 = ins, y0 = ins, x1 = W - ins, y1 = D - ins;
      const hgt = F * FH * 0.9;
      const wall = office ? pick(['#7d93a6', '#6f8596', '#8aa0ae', '#97a4a8'], v) : pick(['#e5e1d8', '#d6d2c8', '#cdb9a2', '#dedbd3'], v);
      return makeSprite(W, D, hgt + 16, (p) => {
        p.shadow(x0, y0, x1, y1, hgt);
        p.box(x0, y0, x1, y1, 0, hgt, wall, shade(wall, 0.92));
        if (office) {
          // Glasfassade mit Geschossbändern
          for (let f = 1; f < F; f++) {
            const z = f * FH * 0.9;
            p.line([x0, y1, z], [x1, y1, z], 'rgba(230,236,240,0.35)', 1);
            p.line([x1, y0, z], [x1, y1, z], 'rgba(230,236,240,0.45)', 1);
          }
          p.poly([[x1, y0, 0], [x1, y0 + 0.08, 0], [x1, y0 + 0.08, hgt], [x1, y0, hgt]], 'rgba(255,255,255,0.18)');
        } else {
          p.windows(x0, y0, x1, y1, 0, F, { spacing: 0.11, ww: 0.06, fh: FH * 0.9, color: '#45515e' });
        }
        p.box(x0 + 0.15, y0 + 0.15, x1 - 0.15, y1 - 0.15, hgt, hgt + 5, '#a9a7a0', '#bcb9b1');
        if (v === 2 && !office) p.box(x0 + 0.25, y0 + 0.25, x0 + 0.32, y0 + 0.32, hgt + 5, hgt + 14, '#888', '#999');
      });
    }
    case BType.Sozial: {
      const half = W < 1 || D < 1;
      const x0 = half && W < 1 ? 0.04 : 0.1, y0 = half && D < 1 ? 0.04 : 0.1, x1 = W - x0, y1 = D - y0;
      const hgt = F * FH;
      const wall = pick(['#b77a5b', '#d7c3a4', '#c8a07c'], v);
      return makeSprite(W, D, hgt + 10, (p) => {
        p.shadow(x0, y0, x1, y1, hgt);
        p.box(x0, y0, x1, y1, 0, hgt, wall, shade(wall, 0.9));
        p.windows(x0, y0, x1, y1, 0, F, { spacing: 0.15, ww: 0.07, color: '#46505b' });
        for (let f = 1; f < F; f++) p.line([x0, y1 + 0.02, f * FH], [x1, y1 + 0.02, f * FH], 'rgba(255,255,255,0.35)', 1);
        p.box(x0, y0, x1, y1, hgt, hgt + 1.5, shade(wall, 0.8), '#a7a49c', false);
      });
    }
    case BType.Gewerbe: {
      const x0 = 0.12, y0 = 0.12, x1 = W - 0.12, y1 = D - 0.12;
      const hgt = 12 + F * 3;
      const wall = pick(['#c9cbc8', '#b9bdbb', '#d2cec4', '#a9b3b6'], v);
      return makeSprite(W, D, hgt + 10, (p) => {
        p.shadow(x0, y0, x1, y1, hgt);
        p.box(x0, y0, x1, y1, 0, hgt, wall, shade(wall, 1.05));
        // Sheddach
        const n = 4;
        for (let k = 0; k < n; k++) {
          const a = x0 + ((x1 - x0) * k) / n, c = x0 + ((x1 - x0) * (k + 1)) / n;
          p.poly([[a, y0, hgt], [a, y1, hgt], [c, y1, hgt + 5], [c, y0, hgt + 5]], shade(wall, 0.95));
          p.poly([[c, y0, hgt], [c, y1, hgt], [c, y1, hgt + 5], [c, y0, hgt + 5]], '#7f95a3');
        }
        p.poly([[x0 + 0.3, y1, 0], [x0 + 0.7, y1, 0], [x0 + 0.7, y1, 9], [x0 + 0.3, y1, 9]], shade(wall, 0.55));
      });
    }
    case BType.Lager: {
      const x0 = 0.05, y0 = 0.15, x1 = W - 0.05, y1 = D - 0.15;
      const hgt = F * FH;
      const wall = pick(BRICK, v);
      return makeSprite(W, D, hgt + 14, (p) => {
        p.shadow(x0, y0, x1, y1, hgt);
        p.box(x0, y0, x1, y1, 0, hgt, wall, wall);
        p.windows(x0, y0, x1, y1, 0, F, { spacing: 0.14, ww: 0.05, wh: FH * 0.4, color: '#3a3532' });
        p.gable(x0, y0, x1, y1, hgt, 10, '#6c5b52', wall, true);
        // Ladeluken
        for (const u of [0.35, 0.65]) {
          const xx = x0 + (x1 - x0) * u;
          p.poly([[xx - 0.04, y1, 4], [xx + 0.04, y1, 4], [xx + 0.04, y1, hgt - 2], [xx - 0.04, y1, hgt - 2]], '#5d3f31');
        }
      });
    }
    case BType.Bahnhof: {
      if (v === 1) {
        // Bahnsteighalle: Tonnendach aus Glas und Stahl über den Gleisen, offene Giebel
        const x0 = 0.0, y0 = 0.08, x1 = W, y1 = D - 0.08;
        const zb = 16, rise = 26;
        return makeSprite(W, D, zb + rise + 10, (p) => {
          // Stützen
          for (let k = 0; k <= W; k++) for (const yy of [y0, y1]) p.box(k - 0.03 + (k === W ? -0.03 : 0), yy - 0.03, k + 0.03 + (k === W ? -0.03 : 0), yy + 0.03, 0, zb, '#4f5d66', '#4f5d66', false);
          const seg = 12, ym = (y0 + y1) / 2, r = (y1 - y0) / 2;
          for (let k = 0; k < seg; k++) {
            const a0 = (Math.PI * k) / seg, a1 = (Math.PI * (k + 1)) / seg;
            const ya = ym - Math.cos(a0) * r, yb = ym - Math.cos(a1) * r;
            const za = zb + Math.sin(a0) * rise, zc = zb + Math.sin(a1) * rise;
            const lit = k < seg / 2;
            p.poly([[x0, ya, za], [x1, ya, za], [x1, yb, zc], [x0, yb, zc]], lit ? 'rgba(170,196,208,0.93)' : 'rgba(128,156,172,0.93)');
            p.line([x0, ya, za], [x1, ya, za], 'rgba(60,72,82,0.45)', 1);
          }
          // Stahlbögen
          for (let k = 0; k <= W; k += 1) {
            let prev: [number, number, number] | null = null;
            for (let q = 0; q <= seg; q++) {
              const a = (Math.PI * q) / seg;
              const pt: [number, number, number] = [k === W ? W - 0.01 : k, ym - Math.cos(a) * r, zb + Math.sin(a) * rise];
              if (prev) p.line(prev, pt, '#46535c', 1.6);
              prev = pt;
            }
          }
          // Giebel an der Stirnseite (rechts) mit Glas
          const pts: [number, number, number][] = [];
          for (let q = 0; q <= seg; q++) { const a = (Math.PI * q) / seg; pts.push([x1, ym - Math.cos(a) * r, zb + Math.sin(a) * rise]); }
          p.poly([...pts, [x1, y1, zb], [x1, y0, zb]], 'rgba(200,215,222,0.55)', '#46535c', 1.5);
        }, 1);
      }
      const x0 = 0.05, y0 = 0.1, x1 = W - 0.05, y1 = D - 0.1;
      const hgt = 18;
      const wall = '#c58a63';
      return makeSprite(W, D, 70, (p) => {
        p.shadow(x0, y0, x1, y1, 30);
        p.box(x0, y0, x1, y1, 0, hgt, wall, wall);
        p.windows(x0, y0, x1, y1, 0, 2, { spacing: 0.2, ww: 0.1, wh: 6, fh: 9, color: '#3f4a55' });
        // Tonnendach (Bahnhofshalle) in Segmenten
        const seg = 8, ym = (y0 + y1) / 2, r = (y1 - y0) / 2;
        for (let k = 0; k < seg; k++) {
          const a0 = (Math.PI * k) / seg, a1 = (Math.PI * (k + 1)) / seg;
          const ya = ym - Math.cos(a0) * r, yb = ym - Math.cos(a1) * r;
          const za = hgt + Math.sin(a0) * 12, zb = hgt + Math.sin(a1) * 12;
          p.poly([[x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb]], k < seg / 2 ? '#8fa3ad' : '#7790a0');
        }
        for (let k = 1; k < 6; k++) {
          const xx = x0 + ((x1 - x0) * k) / 6;
          p.line([xx, y0, hgt], [xx, y1, hgt], 'rgba(60,70,80,0.4)', 1);
        }
        // Uhrturm
        const tx = x1 - 0.45, ty = y1 - 0.4;
        p.box(tx, ty, tx + 0.35, ty + 0.35, 0, 46, '#b97c56', '#b97c56');
        p.poly([[tx + 0.35, ty + 0.08, 36], [tx + 0.35, ty + 0.27, 36], [tx + 0.35, ty + 0.27, 42], [tx + 0.35, ty + 0.08, 42]], '#f2ede0');
        p.hip(tx - 0.03, ty - 0.03, tx + 0.38, ty + 0.38, 46, 10, '#56676e');
      }, 0.8);
    }
    case BType.Uni: {
      const x0 = 0.1, y0 = 0.1, x1 = W - 0.1, y1 = D - 0.1;
      if (v === 0) {
        const hgt = 4 * (FH + 1.5);
        return makeSprite(W, D, hgt + 30, (p) => {
          p.shadow(x0, y0, x1, y1, hgt);
          p.box(x0, y0, x1, y1, 0, hgt, '#b8694a', '#b8694a');
          p.windows(x0, y0, x1, y1, 0, 4, { spacing: 0.15, ww: 0.06, fh: FH + 1.5, color: '#3b4450' });
          p.gable(x0, y0, x1, y1, hgt, 12, '#5f6b70', '#b8694a', true);
          const cx = (x0 + x1) / 2;
          p.box(cx - 0.2, y1 - 0.25, cx + 0.2, y1 + 0.05, 0, hgt + 8, '#c27753', '#c27753');
          p.gable(cx - 0.2, y1 - 0.25, cx + 0.2, y1 + 0.05, hgt + 8, 10, '#5f6b70', '#c27753', false);
        });
      }
      const hgt = (v === 1 ? 5 : 3) * FH;
      const wall = v === 1 ? '#cfccc3' : '#8fa6b0';
      return makeSprite(W, D, hgt + 10, (p) => {
        p.shadow(x0, y0, x1, y1, hgt);
        p.box(x0, y0, x1, y1, 0, hgt, wall, shade(wall, 0.95));
        if (v === 1) p.windows(x0, y0, x1, y1, 0, 5, { spacing: 0.22, ww: 0.16, wh: 3, color: '#4a5560' });
        else for (let f = 1; f < 3; f++) { p.line([x0, y1, f * FH], [x1, y1, f * FH], 'rgba(255,255,255,0.4)', 1); p.line([x1, y0, f * FH], [x1, y1, f * FH], 'rgba(255,255,255,0.5)', 1); }
        p.box(x0 + 0.2, y0 + 0.2, x1 - 0.2, y1 - 0.2, hgt, hgt + 3, '#9c9a93', '#aaa8a1');
      });
    }
    case BType.Kirche: {
      const x0 = 0.25, y0 = 0.45, x1 = W - 0.1, y1 = D - 0.45;
      const hgt = 26;
      const brick = '#a5583c';
      return makeSprite(W, D, 120, (p) => {
        p.shadow(x0, y0, x1, y1, 60);
        p.box(x0, y0, x1, y1, 0, hgt, brick, brick);
        p.windows(x0, y0, x1, y1, 4, 1, { spacing: 0.22, ww: 0.06, wh: 16, fh: 20, color: '#3e4a5a' });
        p.gable(x0, y0, x1, y1, hgt, 16, '#4f6662', brick, true);
        // Turm im Westen
        const tx0 = 0.05, ty0 = 0.6, tx1 = 0.55, ty1 = 1.4;
        p.box(tx0, ty0, tx1, ty1, 0, 62, '#9e523a', '#9e523a');
        p.windows(tx0, ty0, tx1, ty1, 40, 1, { spacing: 0.25, ww: 0.08, wh: 12, fh: 16, color: '#2f3640' });
        // Spitzhelm (grüne Patina)
        const cx = (tx0 + tx1) / 2, cy = (ty0 + ty1) / 2;
        p.poly([[tx0, ty1, 62], [tx1, ty1, 62], [cx, cy, 104]], '#4f7a6e');
        p.poly([[tx1, ty0, 62], [tx1, ty1, 62], [cx, cy, 104]], '#6a9688');
      }, 0.8);
    }
    case BType.Rathaus: {
      const x0 = 0.1, y0 = 0.1, x1 = W - 0.1, y1 = D - 0.1;
      const hgt = 4 * (FH + 1.5);
      return makeSprite(W, D, hgt + 50, (p) => {
        p.shadow(x0, y0, x1, y1, hgt);
        p.box(x0, y0, x1, y1, 0, hgt, '#b5653f', '#b5653f');
        p.windows(x0, y0, x1, y1, 0, 4, { spacing: 0.16, ww: 0.07, fh: FH + 1.5, color: '#3b4450' });
        p.hip(x0, y0, x1, y1, hgt, 12, '#5a6a70');
        // Schaugiebel und Dachreiter
        const cx = (x0 + x1) / 2;
        p.poly([[x0 + 0.3, y1, hgt], [x1 - 0.3, y1, hgt], [x1 - 0.5, y1, hgt + 10], [cx, y1, hgt + 22], [x0 + 0.5, y1, hgt + 10]], '#a75a38');
        const cy = (y0 + y1) / 2;
        p.box(cx - 0.12, cy - 0.12, cx + 0.12, cy + 0.12, hgt + 8, hgt + 22, '#d8cfbf', '#d8cfbf');
        p.hip(cx - 0.15, cy - 0.15, cx + 0.15, cy + 0.15, hgt + 22, 14, '#4f7a6e');
      }, 0.8);
    }
    case BType.Schule: {
      const x0 = 0.1, y0 = 0.1, x1 = W - 0.1, y1 = D - 0.1;
      const hgt = 3 * (FH + 1);
      const wall = pick(['#d49a6a', '#e2d6bd', '#cfd5cf'], v);
      return makeSprite(W, D, hgt + 16, (p) => {
        p.shadow(x0, y0, x1, y1, hgt);
        // Schulhof
        p.poly([[0.02, 0.02, 0], [W - 0.02, 0.02, 0], [W - 0.02, D - 0.02, 0], [0.02, D - 0.02, 0]], '#c9c2b0');
        const mx = x0 + (x1 - x0) * 0.62;
        p.box(x0, y0, mx, y1, 0, hgt, wall, wall);
        p.windows(x0, y0, mx, y1, 0, 3, { spacing: 0.17, ww: 0.11, wh: 4, fh: FH + 1, color: '#3f4c5a' });
        if (v === 0) p.gable(x0 - 0.02, y0 - 0.02, mx + 0.02, y1 + 0.02, hgt, 11, pick(ROOF_RED, 2), wall, W >= D);
        else p.box(x0, y0, mx, y1, hgt, hgt + 1.5, shade(wall, 0.8), '#9d9a92', false);
        // Turnhalle
        p.box(mx + 0.08, y0 + 0.1, x1, y1 - 0.1, 0, 12, '#b9bfc2', '#a8aeb1');
        p.poly([[mx + 0.08, y1 - 0.1, 9], [x1, y1 - 0.1, 9], [x1, y1 - 0.1, 11], [mx + 0.08, y1 - 0.1, 11]], '#4a5867');
      });
    }
    case BType.Supermarkt: {
      const x0 = 0.08, y0 = 0.1, x1 = W - 0.08, y1 = D * 0.62;
      const hgt = 11;
      const wall = pick(['#e3e0d8', '#d9d3c4', '#c9ccc6'], v);
      const band = pick(['#3d6f8f', '#8a5a3a', '#4c7d5a'], v);
      return makeSprite(W, D, hgt + 8, (p) => {
        // Parkplatz vor dem Markt
        p.poly([[0.04, y1, 0], [W - 0.04, y1, 0], [W - 0.04, D - 0.04, 0], [0.04, D - 0.04, 0]], '#8f9294');
        for (let k = 1; k < W * 6; k++) p.line([k / 6, y1 + 0.05, 0], [k / 6, D - 0.12, 0], 'rgba(240,240,235,0.6)', 1);
        p.shadow(x0, y0, x1, y1, hgt);
        p.box(x0, y0, x1, y1, 0, hgt, wall, shade(wall, 0.95));
        p.poly([[x0, y1, 6], [x1, y1, 6], [x1, y1, 9], [x0, y1, 9]], band);
        p.poly([[x0 + 0.2, y1, 0], [x0 + 0.7, y1, 0], [x0 + 0.7, y1, 5], [x0 + 0.2, y1, 5]], '#4d6070');
        // Autos
        const cars = ['#a33a2c', '#2f4d6b', '#d9d6cf', '#3c3c3c', '#7a8a91'];
        for (let k = 0; k < Math.floor(W * 3); k++) if ((k * 7 + v) % 3 !== 0) { const cx = 0.12 + k / 3; p.box(cx, y1 + 0.12, cx + 0.12, y1 + 0.3, 0, 2.5, cars[(k + v) % cars.length], shade(cars[(k + v) % cars.length], 1.1), false); }
      });
    }
    case BType.Hafenkran: {
      return makeSprite(W, D, 80, (p) => {
        const col = v ? '#c9703a' : '#d0a23c';
        // Portal
        for (const [a, c] of [[0.15, 0.2], [0.75, 0.2], [0.15, 0.8], [0.75, 0.8]]) p.box(a, c, a + 0.07, c + 0.07, 0, 20, shade(col, 0.85), col, false);
        p.box(0.12, 0.17, 0.85, 0.9, 20, 24, col, shade(col, 1.1));
        // Turm und Ausleger zum Wasser (nach +y)
        p.box(0.4, 0.4, 0.6, 0.6, 24, 44, col, col, false);
        p.box(0.3, 0.3, 0.7, 0.62, 44, 50, '#e8e4da', '#e8e4da');
        p.line([0.5, 0.5, 52], [0.5, 2.2, 46], shade(col, 0.7), 3);
        p.line([0.5, 0.5, 58], [0.5, 2.0, 47], shade(col, 0.6), 1);
        p.line([0.5, 0.5, 58], [0.5, 0.5, 50], shade(col, 0.7), 2);
        p.line([0.5, 2.1, 46], [0.5, 2.1, 30], '#333', 1);
      }, 1);
    }
    case BType.Container: {
      const cols = ['#b5452f', '#2f6a8f', '#3f7d4f', '#c48a2a', '#7d7f82', '#8f3f5a'];
      return makeSprite(W, D, 20, (p) => {
        let k = v;
        for (const [a, c] of [[0.08, 0.1], [0.08, 0.55]]) {
          const n = 1 + ((k + 1) % 3);
          for (let z = 0; z < n; z++) {
            const cc = cols[(k + z * 2) % cols.length];
            p.box(a, c, a + 0.84, c + 0.36, z * 5, z * 5 + 5, cc, shade(cc, 1.1));
            for (let q = 1; q < 8; q++) p.line([a + q * 0.105, c + 0.36, z * 5 + 0.5], [a + q * 0.105, c + 0.36, z * 5 + 4.5], 'rgba(0,0,0,0.18)', 1);
          }
          k += 2;
        }
      });
    }
  }
  return makeSprite(W, D, 20, (p) => p.box(0.2, 0.2, W - 0.2, D - 0.2, 0, 10, '#ccc', '#ddd'));
}

// --- Bäume ---
export function drawTree(kind: number, variant: number): Sprite {
  const greens = ['#5f8f3e', '#6c9a45', '#557f39', '#7aa34d'];
  const s = 0.75 + (variant % 3) * 0.2;
  return makeSprite(0, 0, 40, (p) => {
    const c = p.ctx;
    const [bx, by] = p.p(0, 0, 0);
    // Schatten
    c.fillStyle = 'rgba(30,45,25,0.2)';
    c.beginPath(); c.ellipse(bx - 3 * S, by + 2 * S, 8 * S * s, 3.5 * S * s, 0, 0, Math.PI * 2); c.fill();
    if (kind === 1) {
      // Nadelbaum
      c.fillStyle = '#5a4a3a'; c.fillRect(bx - 1 * S, by - 5 * S, 2 * S, 5 * S);
      const g = pick(['#3f6b3e', '#4a7444', '#355f3a'], variant);
      for (let k = 0; k < 3; k++) {
        const w = (8 - k * 2) * s * S, top = by - (6 + k * 7) * s * S;
        c.fillStyle = k % 2 ? shade(g, 1.1) : g;
        c.beginPath(); c.moveTo(bx - w, top + 9 * s * S); c.lineTo(bx + w, top + 9 * s * S); c.lineTo(bx, top - 4 * s * S); c.closePath(); c.fill();
      }
      return;
    }
    const g = kind === 2 ? pick(['#9a5a3e', '#8d6a3a'], variant) : pick(greens, variant);
    c.fillStyle = '#6b5540'; c.fillRect(bx - 1 * S, by - 7 * s * S, 2 * S, 7 * s * S);
    const blobs: [number, number, number, number][] = [[-3, -12, 6, 0.85], [3, -13, 6, 1.0], [0, -17, 6.5, 1.12]];
    for (const [ox, oy, r, f] of blobs) {
      c.fillStyle = shade(g, f);
      c.beginPath(); c.arc(bx + ox * s * S, by + oy * s * S, r * s * S, 0, Math.PI * 2); c.fill();
    }
  }, 0.4);
}

// --- Baustelle (Gerüst) und Kran ---
export function drawConstruction(w: number, d: number, progress: number): Sprite {
  const x0 = 0.1, y0 = 0.1, x1 = w - 0.1, y1 = d - 0.1;
  const hgt = Math.max(4, progress * 32);
  return makeSprite(w, d, 70, (p) => {
    p.poly([[0.05, 0.05, 0], [w - 0.05, 0.05, 0], [w - 0.05, d - 0.05, 0], [0.05, d - 0.05, 0]], '#a58f6c');
    if (progress > 0.05) {
      p.box(x0 + 0.05, y0 + 0.05, x1 - 0.05, y1 - 0.05, 0, hgt, '#cfc9bd', '#bdb6a8');
      // Gerüst
      for (let z = 6; z < hgt; z += 6) {
        p.line([x0, y1 + 0.03, z], [x1, y1 + 0.03, z], '#c49a3a', 1);
        p.line([x1 + 0.03, y0, z], [x1 + 0.03, y1, z], '#c49a3a', 1);
      }
    }
    // Bauzaun
    p.line([0.05, d - 0.05, 0], [w - 0.05, d - 0.05, 0], '#d8d2c4', 2);
    p.line([w - 0.05, 0.05, 0], [w - 0.05, d - 0.05, 0], '#d8d2c4', 2);
  });
}
