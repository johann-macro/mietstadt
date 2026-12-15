// Zerlegt jedes Gebäude in wenige Grundkörper (für Instancing):
// Baukörper (mit Fensterraster im Shader), Satteldach, Walmdach, Flachdach-Abdeckung, Turmspitze, Details.
// Eine Kachel = 1 Einheit. Stil: stilisiert, low-poly, warme natürliche Farben.
import { BType, Building } from '../city/types';

export const FLOOR = 0.105; // Höhe eines Geschosses
export const LEVEL = 0.22; // Höhe einer Geländestufe

// Fensterstile im Shader
export const WIN = { none: 0, punch: 1, band: 2, glass: 3, panel: 4, shop: 5 } as const;

export type PartKind = 'body' | 'gable' | 'hip' | 'cap' | 'cone' | 'detail';
export interface Part {
  kind: PartKind;
  x0: number; z0: number; x1: number; z1: number; // Grundriss in Kacheln (relativ zur Kachel des Gebäudes)
  y0: number; y1: number; // Höhe über Grund
  color: number;
  win?: number; // Fensterstil
  fh?: number; // Geschosshöhe für das Fensterraster
  alongZ?: boolean; // First in z-Richtung (Satteldach)
  roof?: boolean; // gehört zur Dachfarbe (für Ebenen etwas dunkler)
}

const hex = (s: string) => parseInt(s.slice(1), 16);
const pick = <T,>(a: T[], k: number) => a[((k % a.length) + a.length) % a.length];

const PLASTER = ['#eadfc6', '#e6cc9f', '#dcb791', '#ebe5d6', '#d2d6c6', '#e4c7ab', '#dacdb2', '#efe2c9'].map(hex);
const EFH_WALL = ['#f1eadb', '#ede2c9', '#e9dac0', '#f3efe5', '#ddd5c3', '#eadac7', '#e4e0d4'].map(hex);
const ROOF_RED = ['#ad5439', '#9e4a34', '#b96447', '#8f452f', '#a65b3e'].map(hex);
const ROOF_DARK = ['#5a5a5f', '#4b4e55', '#68594f', '#585e62'].map(hex);
const BRICK = ['#a65d42', '#96523b', '#b36c4a', '#8d4c37'].map(hex);
const CONCRETE = ['#dddad1', '#d1cfc6', '#e5e1d6', '#c9c8c1'].map(hex);
const MODERN = ['#f0eee8', '#e6e3dc', '#d9d6cf', '#4f5459', '#c6b49a', '#e9e4da'].map(hex);
const GLASS = ['#7f97a8', '#6f8a9e', '#8fa3ae', '#6c7f8c', '#9aa9b0'].map(hex);
const FLAT = ['#8e8c86', '#9a978f', '#85837d'].map(hex);
const HALL = ['#cfcac0', '#bdb8ad', '#d8d2c4', '#a9b0b3', '#b7aa98'].map(hex);

export function buildingParts(b: Building): Part[] {
  const W = b.w, D = b.d, v = b.variant, F = Math.max(1, b.floors);
  const P: Part[] = [];
  const body = (x0: number, z0: number, x1: number, z1: number, h: number, color: number, win: number, fh = FLOOR, y0 = 0) =>
    P.push({ kind: 'body', x0, z0, x1, z1, y0, y1: y0 + h, color, win, fh });
  const gable = (x0: number, z0: number, x1: number, z1: number, y: number, h: number, color: number, alongZ: boolean) =>
    P.push({ kind: 'gable', x0, z0, x1, z1, y0: y, y1: y + h, color, alongZ, roof: true });
  const hip = (x0: number, z0: number, x1: number, z1: number, y: number, h: number, color: number) =>
    P.push({ kind: 'hip', x0, z0, x1, z1, y0: y, y1: y + h, color, roof: true });
  const cap = (x0: number, z0: number, x1: number, z1: number, y: number, color: number, h = 0.025) =>
    P.push({ kind: 'cap', x0, z0, x1, z1, y0: y, y1: y + h, color, roof: true });
  const detail = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, color: number) =>
    P.push({ kind: 'detail', x0, z0, x1, z1, y0, y1, color });
  // kleine Dachaufbauten auf Flachdächern
  const roofBoxes = (x0: number, z0: number, x1: number, z1: number, y: number, n: number) => {
    for (let k = 0; k < n; k++) {
      const a = ((v * 7 + k * 13) % 10) / 10, c = ((v * 3 + k * 17) % 10) / 10;
      const cx = x0 + 0.15 * (x1 - x0) + a * 0.7 * (x1 - x0), cz = z0 + 0.15 * (z1 - z0) + c * 0.7 * (z1 - z0);
      detail(cx - 0.05, cz - 0.04, cx + 0.05, cz + 0.04, y, y + 0.05, 0xb9b7b0);
    }
  };

  switch (b.type) {
    case BType.EFH: {
      const ins = W < 1 || D < 1 ? 0.1 : 0.24;
      const x0 = ins, z0 = ins, x1 = W - ins, z1 = D - ins;
      const h = F * FLOOR + 0.02;
      const wall = pick(EFH_WALL, v);
      const roof = v % 3 === 2 ? pick(ROOF_DARK, v) : pick(ROOF_RED, v);
      body(x0, z0, x1, z1, h, wall, WIN.punch);
      const alongZ = (x1 - x0) < (z1 - z0) ? true : (x1 - x0) > (z1 - z0) ? false : v % 2 === 0;
      if (v % 5 === 4) { hip(x0 - 0.03, z0 - 0.03, x1 + 0.03, z1 + 0.03, h, 0.12, roof); }
      else gable(x0 - 0.03, z0 - 0.03, x1 + 0.03, z1 + 0.03, h, 0.16, roof, alongZ);
      // Garage/Anbau
      if (W >= 1 && D >= 1 && v % 3 === 0) { body(x1 - 0.02, z0 + 0.1, Math.min(W - 0.03, x1 + 0.17), z0 + 0.38, 0.07, 0xd7d2c6, WIN.none); }
      break;
    }
    case BType.Altbau: {
      const x0 = 0.02, z0 = 0.02, x1 = W - 0.02, z1 = D - 0.02;
      const fh = FLOOR * 1.18, h = F * fh;
      const wall = pick(PLASTER, v), roof = pick(ROOF_RED, v + F);
      body(x0, z0, x1, z1, fh, shade(wall, 0.9), WIN.shop, fh); // Ladenzone
      body(x0, z0, x1, z1, h - fh, wall, WIN.punch, fh, fh);
      detail(x0 - 0.015, z0 - 0.015, x1 + 0.015, z1 + 0.015, h - 0.03, h, shade(wall, 0.8)); // Gesims
      if (v % 3 === 0) hip(x0, z0, x1, z1, h, 0.13, roof);
      else gable(x0, z0, x1, z1, h, 0.17, roof, W < D ? true : W > D ? false : v % 2 === 1);
      break;
    }
    case BType.Nachkrieg: case BType.Sozial: {
      const ins = 0.07;
      const x0 = ins, z0 = ins, x1 = W - ins, z1 = D - ins;
      const h = F * FLOOR;
      const wall = b.type === BType.Sozial ? pick([0xe3d9c6, 0xd8dccb, 0xe6d2b8, 0xd5d0c4], v) : pick([0xe8dcc2, 0xd9cdb5, 0xcfc8b6, 0xe4d4b6, 0xd4c3a5], v);
      body(x0, z0, x1, z1, h, wall, WIN.punch);
      if (v % 4 === 3 || b.type === BType.Sozial) { cap(x0, z0, x1, z1, h, pick(FLAT, v)); roofBoxes(x0, z0, x1, z1, h, 1); }
      else gable(x0 - 0.02, z0 - 0.02, x1 + 0.02, z1 + 0.02, h, 0.14, pick([...ROOF_RED, ...ROOF_DARK], v), W < D ? true : W > D ? false : v % 2 === 0);
      break;
    }
    case BType.Platte: {
      const ins = 0.05;
      const long = W >= D;
      const x0 = long ? 0.02 : ins, z0 = long ? ins : 0.02, x1 = long ? W - 0.02 : W - ins, z1 = long ? D - ins : D - 0.02;
      const h = F * FLOOR * 0.95;
      const wall = pick([0xe9e6dd, 0xdcd8cc, 0xe3ddcf, 0xd4d6d0, 0xe8e1cf], v);
      body(x0, z0, x1, z1, h, wall, WIN.panel, FLOOR * 0.95);
      cap(x0, z0, x1, z1, h, pick(FLAT, v + 1));
      // Treppenhausköpfe
      const n = Math.max(1, Math.round((long ? x1 - x0 : z1 - z0) / 0.9));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        if (long) { const cx = x0 + t * (x1 - x0); detail(cx - 0.05, z0 + 0.1, cx + 0.05, z1 - 0.1, h, h + 0.05, shade(wall, 0.85)); }
        else { const cz = z0 + t * (z1 - z0); detail(x0 + 0.1, cz - 0.05, x1 - 0.1, cz + 0.05, h, h + 0.05, shade(wall, 0.85)); }
      }
      break;
    }
    case BType.NeubauMFH: {
      const ins = 0.08;
      const x0 = ins, z0 = ins, x1 = W - ins, z1 = D - ins;
      const h = F * FLOOR;
      const wall = pick(MODERN, v);
      body(x0, z0, x1, z1, h - FLOOR, wall, WIN.band);
      // Staffelgeschoss
      const st = 0.12;
      body(x0 + st, z0 + st, x1 - st, z1 - st, FLOOR, v % 2 ? 0x4c5156 : shade(wall, 0.95), WIN.glass, FLOOR, h - FLOOR);
      cap(x0, z0, x1, z1, h - FLOOR, 0x9b9a93, 0.015);
      cap(x0 + st, z0 + st, x1 - st, z1 - st, h, pick(FLAT, v));
      break;
    }
    case BType.Hochhaus: case BType.Buero: {
      const ins = 0.1;
      const x0 = ins, z0 = ins, x1 = W - ins, z1 = D - ins;
      const h = F * FLOOR;
      const glassy = b.type === BType.Buero || v % 3 === 0;
      const wall = glassy ? pick(GLASS, v) : pick(CONCRETE, v);
      body(x0, z0, x1, z1, FLOOR * 1.4, shade(wall, 0.8), WIN.shop, FLOOR * 1.4);
      body(x0 + 0.02, z0 + 0.02, x1 - 0.02, z1 - 0.02, h - FLOOR * 1.4, wall, glassy ? WIN.glass : WIN.band, FLOOR, FLOOR * 1.4);
      cap(x0 + 0.02, z0 + 0.02, x1 - 0.02, z1 - 0.02, h, 0x8a8984);
      if (v % 2 === 0) detail(x0 + 0.2, z0 + 0.2, x1 - 0.2, z1 - 0.2, h, h + 0.12, 0xa3a29c); // Technikgeschoss
      roofBoxes(x0, z0, x1, z1, h + 0.02, 2);
      break;
    }
    case BType.Gewerbe: case BType.Lager: {
      const ins = 0.06;
      const x0 = ins, z0 = ins, x1 = W - ins, z1 = D - ins;
      const h = b.type === BType.Lager ? 0.2 + (v % 3) * 0.04 : Math.max(0.16, F * FLOOR * 0.8);
      const wall = pick(HALL, v);
      body(x0, z0, x1, z1, h, wall, b.type === BType.Lager ? WIN.none : WIN.band, h / 2);
      cap(x0, z0, x1, z1, h, pick([0x9ea3a6, 0xa9a59b, 0x8d9396], v));
      roofBoxes(x0, z0, x1, z1, h, 2);
      break;
    }
    case BType.Bahnhof: {
      const h = 0.36;
      body(0.1, 0.1, W - 0.1, D - 0.25, h, 0xb7765a, WIN.punch, 0.18);
      gable(0.05, 0.05, W - 0.05, D - 0.2, h, 0.22, 0x5f6d6f, false);
      body(W / 2 - 0.22, D - 0.4, W / 2 + 0.22, D - 0.1, h + 0.25, 0xa9684e, WIN.punch, 0.18); // Uhrturm-Vorbau
      hip(W / 2 - 0.24, D - 0.42, W / 2 + 0.24, D - 0.08, h + 0.25, 0.14, 0x5f6d6f);
      break;
    }
    case BType.Uni: {
      const h = F * FLOOR * 1.1;
      const wall = v === 0 ? 0xc9805e : v === 1 ? 0xd9d6cc : 0xe5e1d8;
      body(0.1, 0.1, W - 0.1, D - 0.1, h, wall, v === 0 ? WIN.punch : WIN.band, FLOOR * 1.1);
      if (v === 0) hip(0.08, 0.08, W - 0.08, D - 0.08, h, 0.2, 0x8f4a35);
      else { cap(0.1, 0.1, W - 0.1, D - 0.1, h, 0x8e8c86); roofBoxes(0.1, 0.1, W - 0.1, D - 0.1, h, 3); }
      break;
    }
    case BType.Kirche: {
      const brick = pick(BRICK, 1);
      body(0.25, 0.15, W - 0.25, D - 0.1, 0.42, brick, WIN.punch, 0.21);
      gable(0.22, 0.12, W - 0.22, D - 0.07, 0.42, 0.34, 0x5a6266, true);
      body(W / 2 - 0.2, 0.0, W / 2 + 0.2, 0.4, 0.95, brick, WIN.punch, 0.24); // Turm
      P.push({ kind: 'cone', x0: W / 2 - 0.22, z0: -0.02, x1: W / 2 + 0.22, z1: 0.42, y0: 0.95, y1: 1.55, color: 0x5c7a6c, roof: true });
      break;
    }
    case BType.Rathaus: {
      const brick = 0xb2674b;
      body(0.1, 0.1, W - 0.1, D - 0.1, 0.5, brick, WIN.punch, 0.16);
      hip(0.07, 0.07, W - 0.07, D - 0.07, 0.5, 0.24, 0x5c6266);
      body(W / 2 - 0.14, D - 0.38, W / 2 + 0.14, D - 0.1, 1.0, brick, WIN.punch, 0.2);
      P.push({ kind: 'cone', x0: W / 2 - 0.16, z0: D - 0.4, x1: W / 2 + 0.16, z1: D - 0.08, y0: 1.0, y1: 1.35, color: 0x5c7a6c, roof: true });
      break;
    }
    default: {
      body(0.1, 0.1, W - 0.1, D - 0.1, F * FLOOR, 0xdddddd, WIN.punch);
      cap(0.1, 0.1, W - 0.1, D - 0.1, F * FLOOR, 0x999999);
    }
  }
  return P;
}

export function shade(c: number, f: number) {
  const r = Math.min(255, Math.round(((c >> 16) & 255) * f)), g = Math.min(255, Math.round(((c >> 8) & 255) * f)), b = Math.min(255, Math.round((c & 255) * f));
  return (r << 16) | (g << 8) | b;
}
