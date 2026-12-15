// Isometrische Grundgrößen (in Weltpixeln bei Zoom 1)
export const TW = 64; // Kachelbreite
export const TH = 32; // Kachelhöhe
export const ZH = 10; // Höhe einer Geländestufe
export const FH = 7; // Höhe eines Geschosses
export const SPRITE_SCALE = 2; // Sprites werden doppelt aufgelöst gezeichnet

export const isoX = (x: number, y: number) => (x - y) * (TW / 2);
export const isoY = (x: number, y: number, z = 0) => (x + y) * (TH / 2) - z;

// Farben
export function hex(c: string): [number, number, number] {
  if (c.startsWith('rgb')) {
    const m = c.match(/[\d.]+/g)!.map(Number);
    return [m[0], m[1], m[2]];
  }
  let h = c.slice(1);
  if (h.length === 3) h = h.split('').map((ch) => ch + ch).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
export function shade(c: string, f: number): string {
  const [r, g, b] = hex(c);
  const k = (v: number) => Math.max(0, Math.min(255, Math.round(f >= 1 ? v + (255 - v) * (f - 1) : v * f)));
  return toHex(k(r), k(g), k(b));
}
export function mix(a: string, b: string, t: number): string {
  const A = hex(a), B = hex(b);
  const m = (i: number) => Math.round(A[i] + (B[i] - A[i]) * t).toString(16).padStart(2, '0');
  return `#${m(0)}${m(1)}${m(2)}`;
}
