// Zeichnet den Boden (Gelände, Wasser, Straßen, Bahn, Brücken) kachelweise.
import { City, District, Ground, idx } from '../city/types';
import { ZH, shade } from './iso';
import { Painter } from './sprites';

const C = {
  grass: '#93b863',
  grass2: '#8bb05c',
  park: '#7fac53',
  forest: '#6a9446',
  sea: '#4b87b2',
  seaDeep: '#3d78a6',
  river: '#5190bb',
  sand: '#e7d6a2',
  quay: '#aaa59a',
  asphalt: '#6f7378',
  asphaltArt: '#666a70',
  walk: '#b9b6ad',
  plaza: '#d3cab6',
  field1: '#c7c27a',
  field2: '#b5b56c',
  free: '#b8bf7c',
  earth: '#9c8762',
  courtyard: '#bdb4a2',
  garden: '#9fc26a',
  lawn: '#97bb64',
  concrete: '#aeaca4',
  rail: '#8e877b',
};

function hash(x: number, y: number) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function lotColor(d: District) {
  switch (d) {
    case District.Altstadt: case District.Gruenderzeit: case District.Bahnhof: return C.courtyard;
    case District.Einfamilien: case District.Huegel: case District.Umland: return C.garden;
    case District.Gewerbe: case District.Hafen: return C.concrete;
    case District.Universitaet: return C.plaza;
    default: return C.lawn;
  }
}

export function drawGroundTile(p: Painter, c: City, x: number, y: number) {
  const n = c.n;
  const i = idx(x, y, n);
  const g = c.ground[i] as Ground;
  const h = c.height[i];
  const z = h * ZH;
  const v = hash(x, y);
  const isW = (gg: Ground) => gg === Ground.Sea || gg === Ground.River;
  const water = isW(g) || (g === Ground.Road && c.bridge[i]) || (g === Ground.Rail && c.bridge[i]);

  // Klippen/Seitenflächen: zur Vorderseite, wo der Nachbar niedriger ist (oder Kartenrand)
  const hL = y + 1 < n ? c.height[idx(x, y + 1, n)] * ZH : -18;
  const hR = x + 1 < n ? c.height[idx(x + 1, y, n)] * ZH : -18;
  const sideCol = water ? '#3a6f96' : C.earth;
  if (hL < z) {
    p.poly([[x, y + 1, hL], [x + 1, y + 1, hL], [x + 1, y + 1, z], [x, y + 1, z]], shade(sideCol, 0.72));
    if (y + 1 >= n && !water) p.poly([[x, y + 1, z - 3], [x + 1, y + 1, z - 3], [x + 1, y + 1, z], [x, y + 1, z]], shade(C.grass, 0.7));
  }
  if (hR < z) {
    p.poly([[x + 1, y, hR], [x + 1, y + 1, hR], [x + 1, y + 1, z], [x + 1, y, z]], shade(sideCol, 0.86));
    if (x + 1 >= n && !water) p.poly([[x + 1, y, z - 3], [x + 1, y + 1, z - 3], [x + 1, y + 1, z], [x + 1, y, z]], shade(C.grass, 0.85));
  }

  const quad = (x0: number, y0: number, x1: number, y1: number, col: string, zz = z) =>
    p.poly([[x + x0, y + y0, zz], [x + x1, y + y0, zz], [x + x1, y + y1, zz], [x + x0, y + y1, zz]], col);

  // Grundfläche
  let base: string;
  switch (g) {
    case Ground.Sea: base = y > 58 ? C.seaDeep : C.sea; break;
    case Ground.River: base = C.river; break;
    case Ground.Beach: base = shade(C.sand, 0.97 + v * 0.06); break;
    case Ground.Quay: base = C.quay; break;
    case Ground.Park: base = shade(C.park, 0.97 + v * 0.06); break;
    case Ground.Forest: base = shade(C.forest, 0.95 + v * 0.08); break;
    case Ground.Field: base = C.field1; break;
    case Ground.Plaza: base = C.plaza; break;
    case Ground.Lot: base = lotColor(c.district[i] as District); break;
    case Ground.Free: base = shade(C.free, 0.97 + v * 0.05); break;
    case Ground.Sport: base = '#6fa64e'; break;
    case Ground.Garden: base = shade('#8fb35a', 0.96 + v * 0.06); break;
    case Ground.Cemetery: base = shade('#7fa25a', 0.97 + v * 0.04); break;
    case Ground.Road: base = c.bridge[i] ? C.river : c.arterial[i] === 2 ? '#bcb09a' : C.walk; break;
    case Ground.Rail: base = c.bridge[i] ? C.river : C.grass2; break;
    default: base = shade(v < 0.5 ? C.grass : C.grass2, 0.98 + v * 0.05);
  }
  // Grundfläche mit gleichfarbiger Kontur, damit zwischen Kacheln keine Nähte sichtbar sind
  p.poly([[x, y, z], [x + 1, y, z], [x + 1, y + 1, z], [x, y + 1, z]], base, base, 1.2);

  // Details
  if (isW(g)) {
    // Uferlinie
    const nb = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    nb.forEach(([dx, dy], k) => {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) return;
      const gg = c.ground[idx(nx, ny, n)] as Ground;
      if (isW(gg) || (gg === Ground.Road && c.bridge[idx(nx, ny, n)]) || (gg === Ground.Rail && c.bridge[idx(nx, ny, n)])) return;
      const col = 'rgba(235,240,235,0.55)';
      if (k === 0) quad(0, 0, 1, 0.08, col);
      if (k === 1) quad(0.92, 0, 1, 1, col);
      if (k === 2) quad(0, 0.92, 1, 1, col);
      if (k === 3) quad(0, 0, 0.08, 1, col);
    });
    if (v > 0.7) quad(0.3 + v * 0.2, 0.4, 0.55 + v * 0.2, 0.44, 'rgba(255,255,255,0.12)');
    // Wo zwei angrenzende Seiten Land sind, wird die Ecke mit Ufer gefüllt (abgerundet)
    const land = (dx: number, dy: number) => {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) return false;
      const j = idx(nx, ny, n);
      const gg = c.ground[j] as Ground;
      return !(isW(gg) || c.bridge[j]);
    };
    const bank = (cx: number, cy: number, sx: number, sy: number) => {
      // Viertelkreis-Fläche in der Ecke (cx,cy), Ausdehnung 0,5 Kachel
      const pts: [number, number, number][] = [[x + cx, y + cy, z]];
      for (let k = 0; k <= 6; k++) {
        const a = (k / 6) * (Math.PI / 2);
        pts.push([x + cx + sx * (0.5 - 0.5 * Math.sin(a)) * 1, y + cy + sy * (0.5 - 0.5 * Math.cos(a)) * 1, z]);
      }
      p.poly(pts, '#d9cfa5');
    };
    if (land(0, -1) && land(-1, 0)) bank(0, 0, 1, 1);
    if (land(0, -1) && land(1, 0)) bank(1, 0, -1, 1);
    if (land(0, 1) && land(-1, 0)) bank(0, 1, 1, -1);
    if (land(0, 1) && land(1, 0)) bank(1, 1, -1, -1);
    return;
  }
  // Landkachel: Wasser schneidet konkave Ecken ab, wenn zwei Nachbarn Wasser sind
  if (g !== Ground.Road && g !== Ground.Rail && g !== Ground.Quay) {
    const wat = (dx: number, dy: number) => {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) return false;
      const j = idx(nx, ny, n);
      return isW(c.ground[j] as Ground) && !c.bridge[j];
    };
    const cut = (cx: number, cy: number, sx: number, sy: number) => {
      const pts: [number, number, number][] = [[x + cx, y + cy, z]];
      for (let k = 0; k <= 6; k++) {
        const a = (k / 6) * (Math.PI / 2);
        pts.push([x + cx + sx * 0.42 * (1 - Math.sin(a)), y + cy + sy * 0.42 * (1 - Math.cos(a)), z]);
      }
      p.poly(pts, C.river);
    };
    if (c.tileBuilding[i] < 0) {
      if (wat(0, -1) && wat(-1, 0) && wat(-1, -1)) cut(0, 0, 1, 1);
      if (wat(0, -1) && wat(1, 0) && wat(1, -1)) cut(1, 0, -1, 1);
      if (wat(0, 1) && wat(-1, 0) && wat(-1, 1)) cut(0, 1, 1, -1);
      if (wat(0, 1) && wat(1, 0) && wat(1, 1)) cut(1, 1, -1, -1);
    }
  }
  if (g === Ground.Sport) {
    quad(0.06, 0.06, 0.94, 0.94, '#c46a4a');
    quad(0.14, 0.14, 0.86, 0.86, '#6fa64e');
    p.line([x + 0.5, y + 0.14, z], [x + 0.5, y + 0.86, z], 'rgba(255,255,255,0.7)', 1);
    p.poly([[x + 0.14, y + 0.14, z], [x + 0.86, y + 0.14, z], [x + 0.86, y + 0.86, z], [x + 0.14, y + 0.86, z]], 'rgba(0,0,0,0)', 'rgba(255,255,255,0.7)', 1);
    return;
  }
  if (g === Ground.Garden) {
    // Parzellen mit Lauben
    for (const [a, b2] of [[0.05, 0.05], [0.53, 0.05], [0.05, 0.53], [0.53, 0.53]]) {
      const hh = hash(x * 5 + a * 10, y * 3 + b2 * 10);
      quad(a, b2, a + 0.42, b2 + 0.42, hh < 0.5 ? '#9cbf62' : '#a7b86a');
      for (let r = 0; r < 3; r++) quad(a + 0.04, b2 + 0.06 + r * 0.12, a + 0.25, b2 + 0.1 + r * 0.12, '#7d9a4a');
      p.box(x + a + 0.27, y + b2 + 0.04, x + a + 0.39, y + b2 + 0.18, z, z + 4, hh < 0.33 ? '#a86a4a' : hh < 0.66 ? '#6f8fa0' : '#c9b48a', '#7c5a48');
    }
    return;
  }
  if (g === Ground.Cemetery) {
    for (let r = 0; r < 3; r++) for (let q = 0; q < 4; q++) quad(0.1 + q * 0.22, 0.12 + r * 0.3, 0.18 + q * 0.22, 0.16 + r * 0.3, '#b8b6ae');
    quad(0, 0.46, 1, 0.52, '#d6ccb0');
    return;
  }
  if (isW(g)) {
    return;
  }
  if (g === Ground.Field) {
    for (let k = 0; k < 4; k++) quad(0, k * 0.25, 1, k * 0.25 + 0.12, C.field2);
    return;
  }
  if (g === Ground.Plaza) {
    p.line([x + 0.5, y, z], [x + 0.5, y + 1, z], 'rgba(150,140,120,0.35)', 1);
    p.line([x, y + 0.5, z], [x + 1, y + 0.5, z], 'rgba(150,140,120,0.35)', 1);
    return;
  }
  if (g === Ground.Quay) {
    quad(0, 0.85, 1, 1, shade(C.quay, 0.8));
    for (const u of [0.25, 0.75]) quad(u - 0.03, 0.8, u + 0.03, 0.86, '#4d4d4d');
    return;
  }
  if (g === Ground.Lot && (c.district[i] === District.Einfamilien || c.district[i] === District.Huegel)) {
    // Hecke an der Grundstücksgrenze
    quad(0, 0.94, 1, 1, '#6f9846');
    quad(0.94, 0, 1, 1, '#76a04b');
    return;
  }
  if (g === Ground.Free) {
    for (let k = 0; k < 3; k++) {
      const a = hash(x * 3 + k, y * 7 - k);
      quad(a * 0.8, hash(k, x + y) * 0.8, a * 0.8 + 0.08, hash(k, x + y) * 0.8 + 0.06, 'rgba(120,110,60,0.35)');
    }
    return;
  }
  if (g === Ground.Park && v > 0.75) {
    quad(0, 0.45, 1, 0.55, '#d8ceb0');
    return;
  }
  if (g === Ground.Rail) {
    const zz = c.bridge[i] ? z + 4 : z;
    if (c.bridge[i]) {
      p.poly([[x, y + 0.8, z], [x + 1, y + 0.8, z], [x + 1, y + 0.8, zz], [x, y + 0.8, zz]], '#5d5d5d');
    }
    if (c.district[i] === District.Bahnhof && !c.bridge[i]) {
      // Bahnhofsgleis: Bahnsteig auf der Vorderseite
      quad(0, 0, 1, 1, '#9b958a', zz);
      quad(0, 0.62, 1, 0.98, '#c9c3b6', zz);
      quad(0, 0.62, 1, 0.66, '#e8d36a', zz);
    }
    quad(0, 0.2, 1, c.district[i] === District.Bahnhof ? 0.6 : 0.8, C.rail, zz);
    for (let k = 0; k < 6; k++) quad(k / 6 + 0.02, 0.28, k / 6 + 0.08, 0.72, '#6b5a48', zz);
    for (const t of [0.36, 0.62]) quad(0, t, 1, t + 0.04, '#4b4d52', zz);
    if (c.bridge[i]) {
      for (const t of [0.2, 0.8]) p.line([x, y + t, zz + 5], [x + 1, y + t, zz + 5], '#7a3f30', 2);
    }
    return;
  }
  if (g === Ground.Road) {
    const m = c.roadMask[i];
    const art = c.arterial[i] === 1;
    const br = c.bridge[i] === 1;
    const zz = br ? z + 3 : z;
    const lane = c.arterial[i] === 2;
    const a = art ? 0.08 : lane ? 0.2 : 0.16;
    const asph = art ? C.asphaltArt : lane ? '#a0957f' : C.asphalt;
    if (br) {
      // Brückendeck
      const alongY = (m & 5) !== 0 && (m & 10) === 0;
      if (alongY) {
        p.poly([[x + 0.08, y + 1, z - 2], [x + 0.92, y + 1, z - 2], [x + 0.92, y + 1, zz], [x + 0.08, y + 1, zz]], '#7d7a73');
        p.poly([[x + 0.92, y, z - 2], [x + 0.92, y + 1, z - 2], [x + 0.92, y + 1, zz], [x + 0.92, y, zz]], '#8d8a83');
        quad(0.08, 0, 0.92, 1, C.walk, zz);
        quad(0.08 + a, 0, 0.92 - a, 1, asph, zz);
        p.line([x + 0.08, y, zz + 3], [x + 0.08, y + 1, zz + 3], '#4f5559', 1.5);
        p.line([x + 0.92, y, zz + 3], [x + 0.92, y + 1, zz + 3], '#4f5559', 1.5);
      } else {
        p.poly([[x, y + 0.92, z - 2], [x + 1, y + 0.92, z - 2], [x + 1, y + 0.92, zz], [x, y + 0.92, zz]], '#7d7a73');
        quad(0, 0.08, 1, 0.92, C.walk, zz);
        quad(0, 0.08 + a, 1, 0.92 - a, asph, zz);
        p.line([x, y + 0.08, zz + 3], [x + 1, y + 0.08, zz + 3], '#4f5559', 1.5);
        p.line([x, y + 0.92, zz + 3], [x + 1, y + 0.92, zz + 3], '#4f5559', 1.5);
      }
      const dashA = alongY;
      if (dashA) for (let k = 0; k < 3; k++) quad(0.48, k / 3 + 0.08, 0.52, k / 3 + 0.22, '#e9e6dc', zz);
      else for (let k = 0; k < 3; k++) quad(k / 3 + 0.08, 0.48, k / 3 + 0.22, 0.52, '#e9e6dc', zz);
      return;
    }
    quad(a, a, 1 - a, 1 - a, asph);
    if (m & 1) quad(a, 0, 1 - a, a, asph);
    if (m & 4) quad(a, 1 - a, 1 - a, 1, asph);
    if (m & 8) quad(0, a, a, 1 - a, asph);
    if (m & 2) quad(1 - a, a, 1, 1 - a, asph);
    const ns = (m & 5) === 5 && (m & 10) === 0;
    const ew = (m & 10) === 10 && (m & 5) === 0;
    const mark = '#e9e6dc';
    if (lane) {
      // Kopfsteinpflaster: feine Fugen
      for (let k = 1; k < 5; k++) quad(a, k / 5, 1 - a, k / 5 + 0.015, 'rgba(90,80,65,0.25)');
    } else if (ns) {
      if (art) { quad(0.46, 0, 0.48, 1, mark); quad(0.52, 0, 0.54, 1, mark); }
      else for (let k = 0; k < 3; k++) quad(0.485, k / 3 + 0.08, 0.515, k / 3 + 0.22, mark);
    } else if (ew) {
      if (art) { quad(0, 0.46, 1, 0.48, mark); quad(0, 0.52, 1, 0.54, mark); }
      else for (let k = 0; k < 3; k++) quad(k / 3 + 0.08, 0.485, k / 3 + 0.22, 0.515, mark);
    } else if (art) {
      // Kreuzung: Zebrastreifen an verbundenen Seiten
      const zebra = (horiz: boolean, pos: number) => {
        for (let k = 0; k < 5; k++) {
          const u = a + 0.05 + k * ((1 - 2 * a - 0.1) / 5);
          if (horiz) quad(u, pos, u + 0.07, pos + 0.07, '#e4e1d6'); else quad(pos, u, pos + 0.07, u + 0.07, '#e4e1d6');
        }
      };
      if (m & 4) zebra(true, 0.88);
      if (m & 2) zebra(false, 0.88);
    }
  }
}

// Zeichnet die gesamte Geländefläche einer Kachelregion in der richtigen Reihenfolge
export function drawGroundRegion(p: Painter, c: City, x0: number, y0: number, x1: number, y1: number) {
  for (let s = x0 + y0; s <= x1 + y1 - 2; s++) {
    for (let x = x0; x < x1; x++) {
      const y = s - x;
      if (y < y0 || y >= y1) continue;
      drawGroundTile(p, c, x, y);
    }
  }
}
