// Deterministischer Zufall: sfc32, initialisiert über einen String-Hash.
// Jeder Teilbereich bekommt einen eigenen Strom (z. B. rng(seed, 'zuzug')),
// damit Änderungen an einer Stelle nicht alle anderen Zufallsfolgen verschieben.

function hash32(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export type Rng = {
  (): number;
  int(lo: number, hi: number): number; // inklusive Grenzen
  pick<T>(arr: readonly T[]): T;
  normal(): number;
  chance(p: number): boolean;
  state(): [number, number, number, number];
};

export function rngFromState(s: [number, number, number, number]): Rng {
  let [a, b, c, d] = s;
  const next = (() => {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    const t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    const r = (t + d) | 0;
    c = (c + r) | 0;
    return (r >>> 0) / 4294967296;
  }) as Rng;
  next.int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  next.pick = (arr) => arr[Math.floor(next() * arr.length)];
  next.normal = () => {
    const u = Math.max(next(), 1e-12);
    const v = next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  next.chance = (p) => next() < p;
  next.state = () => [a, b, c, d];
  return next;
}

export function rng(seed: number | string, stream = ''): Rng {
  const base = `${seed}::${stream}`;
  const r = rngFromState([hash32(base + 'a'), hash32(base + 'b'), hash32(base + 'c'), hash32(base + 'd')]);
  for (let i = 0; i < 12; i++) r();
  return r;
}

// Glattes Wertrauschen (für Küstenlinie, Hügel, Variation)
export function makeNoise(seed: number | string, scale: number) {
  const r = rng(seed, 'noise' + scale);
  const G = 64;
  const grid = new Float32Array(G * G);
  for (let i = 0; i < grid.length; i++) grid[i] = r();
  const smooth = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const fx = x / scale, fy = y / scale;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = smooth(fx - x0), ty = smooth(fy - y0);
    const g = (i: number, j: number) => grid[((j & (G - 1)) * G) + (i & (G - 1))];
    const a = g(x0, y0) + (g(x0 + 1, y0) - g(x0, y0)) * tx;
    const b = g(x0, y0 + 1) + (g(x0 + 1, y0 + 1) - g(x0, y0 + 1)) * tx;
    return a + (b - a) * ty;
  };
}
