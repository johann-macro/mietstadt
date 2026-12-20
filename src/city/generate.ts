// Erzeugt die feste Modellstadt aus einem Seed. Gleicher Seed => identische Stadt.
import { makeNoise, rng } from './rng';
import {
  BType, Building, City, District, Ground, MAP_N, Owner, Parcel, ParcelKind, idx, isResidential,
} from './types';

const N = MAP_N;
export const CENTER = { x: 30, y: 28 };
export const RING = 12;
export const RAIL_Y = 20;
export const TARGET_UNITS = 30000; // simulierte Wohnungen (= 120.000 echte bei Faktor 4)

type Rect = [number, number, number, number]; // x0,y0,x1,y1 inklusive
const inRect = (x: number, y: number, r: Rect) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];

// Zonen der Stadt (Reihenfolge = Priorität)
const Z = {
  city: [33, 21, 39, 35] as Rect, // Hochhäuser zwischen Altstadt und Fluss
  park: [43, 22, 50, 31] as Rect,
  uni: [8, 21, 16, 27] as Rect,
  platte: [45, 32, 62, 47] as Rect,
  hafen: [29, 45, 43, 57] as Rect,
  gewerbe: [44, 48, 62, 57] as Rect,
  sozial: [5, 40, 17, 51] as Rect,
  neubau: [46, 11, 61, 21] as Rect,
  nachkriegN: [14, 5, 41, 15] as Rect,
  nachkriegW: [3, 28, 17, 38] as Rect,
};

export const PARCEL_DEFS: { name: string; r: Rect[]; kind: ParcelKind }[] = [
  { name: 'Güterbahnhof', r: [[33, 17, 38, 19]], kind: 'flaeche' },
  { name: 'Alter Hafen', r: [[35, 47, 41, 53]], kind: 'flaeche' },
  { name: 'Westfeld', r: [[1, 30, 9, 37]], kind: 'flaeche' },
  { name: 'Nordhang', r: [[22, 0, 29, 5]], kind: 'flaeche' },
  { name: 'Ostfeld-Erweiterung', r: [[55, 36, 62, 45]], kind: 'flaeche' },
  { name: 'Ehemalige Kaserne', r: [[52, 1, 60, 8]], kind: 'flaeche' },
  { name: 'Parkplatz Altstadt', r: [[23, 29, 25, 31]], kind: 'flaeche' },
  { name: 'Südwest-Acker', r: [[3, 52, 12, 54]], kind: 'flaeche' },
  { name: 'Gewerbebrache Süd', r: [[47, 49, 57, 51]], kind: 'flaeche' },
  { name: 'Kleingärten am Bahndamm', r: [[19, 17, 21, 19]], kind: 'flaeche' },
  { name: 'Ostacker', r: [[61, 2, 63, 8]], kind: 'flaeche' },
  { name: 'Höfe Nordviertel', r: [[23, 10, 33, 10], [23, 14, 37, 14]], kind: 'nachverdichtung' },
  { name: 'Höfe Ostfeld', r: [[47, 33, 53, 34], [55, 33, 61, 34], [47, 38, 52, 39], [47, 41, 52, 42]], kind: 'nachverdichtung' },
];
export const BAULUECKEN = 'Baulücken';

// Flussverlauf (Mittellinie)
const RIVER: [number, number][] = [
  [50, -2], [47, 9], [42, 17], [40.5, 25], [41, 32], [38.5, 40], [33.5, 46], [28.5, 51], [26, 56], [25.5, 64],
];

function catmull(pts: [number, number][], steps = 12) {
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function h2(x: number, y: number, k = 0) {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Bahnhof: Halle über den Gleisen, Empfangsgebäude, Vorplatz
export const STATION = { hall: [23, RAIL_Y - 1, 29, RAIL_Y + 1] as Rect, front: [24, RAIL_Y + 2, 28, RAIL_Y + 2] as Rect, plaza: [23, RAIL_Y + 3, 29, RAIL_Y + 3] as Rect };
// Sondernutzungen
const FEATURES: { kind: 'garden' | 'cemetery' | 'sport'; r: Rect }[] = [
  { kind: 'garden', r: [1, 21, 7, 27] },
  { kind: 'garden', r: [17, 17, 21, 19] },
  { kind: 'cemetery', r: [19, 42, 24, 46] },
  { kind: 'sport', r: [44, 29, 47, 31] },
];

function bfs(n: number, sources: (i: number) => boolean, passable: (i: number) => boolean = () => true) {
  const dist = new Float32Array(n * n).fill(999);
  const q: number[] = [];
  for (let i = 0; i < n * n; i++) if (sources(i)) { dist[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % n, y = (i / n) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      const j = ny * n + nx;
      if (dist[j] > dist[i] + 1 && passable(j)) { dist[j] = dist[i] + 1; q.push(j); }
    }
  }
  return dist;
}

export function generateCity(seed = 1): City {
  const R = rng(seed, 'stadt');
  const noise = makeNoise(seed, 6);
  const noise2 = makeNoise(seed + 7, 3);
  const ground = new Uint8Array(N * N).fill(Ground.Grass);
  const height = new Uint8Array(N * N);
  const district = new Uint8Array(N * N);
  const roadMask = new Uint8Array(N * N);
  const bridge = new Uint8Array(N * N);
  const arterial = new Uint8Array(N * N);
  const parcelOf = new Int16Array(N * N).fill(-1);
  const tileBuilding = new Int32Array(N * N).fill(-1);

  // --- Meer und Küste (vorne links, große y) ---
  const seaY = (x: number) => (x >= 28 && x <= 46 ? 56 : Math.round(55.5 + (noise(x, 0) - 0.5) * 5 + (x < 12 ? (12 - x) * 0.15 : 0)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    const s = seaY(x);
    if (y >= s) ground[i] = Ground.Sea;
  }

  // --- Fluss ---
  const path = catmull(RIVER, 16);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let best = 99;
    for (const [px, py] of path) { const d = Math.hypot(px - x, py - y); if (d < best) best = d; }
    const width = (y > 44 ? 1.75 : 1.35) + (noise(x * 0.7 + 90, y * 0.7) - 0.5) * 0.7;
    const i = idx(x, y);
    if (best < width && ground[i] !== Ground.Sea) ground[i] = Ground.River;
  }

  // --- Hügel (Burgberg, hinten oben) ---
  const HILL = { x: 4, y: 5, r: 21 };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.hypot(x - HILL.x, y - HILL.y) + (noise(x + 30, y + 30) - 0.5) * 7;
    const t = 1 - d / HILL.r;
    if (t > 0 && ground[idx(x, y)] === Ground.Grass) height[idx(x, y)] = Math.max(0, Math.min(5, Math.floor(t * 6.5)));
  }
  // Höhenstufen glätten: Nachbarn unterscheiden sich höchstens um 1
  for (let pass = 0; pass < 6; pass++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const j = idx(nx, ny);
      if (height[i] > height[j] + 1) height[i] = height[j] + 1;
    }
  }

  const isWater = (i: number) => ground[i] === Ground.Sea || ground[i] === Ground.River;

  // --- Strand und Kai ---
  for (let x = 0; x < N; x++) {
    const s = seaY(x);
    for (let y = s - 2; y < s; y++) {
      if (y < 0) continue;
      const i = idx(x, y);
      if (isWater(i)) continue;
      if (x >= 28 && x <= 46) { if (y === s - 1) ground[i] = Ground.Quay; }
      else if (x < 24 || x > 50) ground[i] = Ground.Beach;
    }
  }

  // --- Bezirke zuweisen ---
  const cheb = (x: number, y: number) => Math.max(Math.abs(x - CENTER.x), Math.abs(y - CENTER.y));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    if (isWater(i)) continue;
    const d = cheb(x, y);
    let dist: District;
    if (height[i] >= 1) dist = District.Huegel;
    else if (inRect(x, y, Z.park)) dist = District.Park;
    else if (inRect(x, y, Z.uni)) dist = District.Universitaet;
    else if (inRect(x, y, Z.platte)) dist = District.Grosssiedlung;
    else if (inRect(x, y, Z.hafen)) dist = District.Hafen;
    else if (inRect(x, y, Z.gewerbe)) dist = District.Gewerbe;
    else if (y >= RAIL_Y - 1 && y <= RAIL_Y + 3 && x >= 22 && x <= 30) dist = District.Bahnhof;
    else if (d <= 5 || inRect(x, y, Z.city)) dist = District.Altstadt;
    else if (d <= RING) dist = District.Gruenderzeit;
    else if (inRect(x, y, Z.sozial)) dist = District.Sozial;
    else if (inRect(x, y, Z.neubau)) dist = District.Neubau;
    else if (inRect(x, y, Z.nachkriegN) || inRect(x, y, Z.nachkriegW)) dist = District.Nachkrieg;
    else if (x >= 61 || (x >= 56 && y <= 10 && !inRect(x, y, PARCEL_DEFS[5].r[0]))) dist = District.Umland;
    else dist = District.Einfamilien;
    district[i] = dist;
  }
  // Ostufer des Flusses innerhalb des Rings: Park/Gründerzeit statt Altstadt
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    if (district[i] === District.Altstadt && x >= 42) district[i] = District.Gruenderzeit;
  }

  // --- Parzellen (freie Flächen) ---
  const parcels: Parcel[] = [];
  PARCEL_DEFS.forEach((p, pid) => {
    const tiles: number[] = [];
    let sx = 0, sy = 0;
    for (const r of p.r) for (let y = r[1]; y <= r[3]; y++) for (let x = r[0]; x <= r[2]; x++) {
      const i = idx(x, y);
      if (isWater(i) || ground[i] === Ground.Beach || ground[i] === Ground.Quay) continue;
      height[i] = Math.min(height[i], 0);
      parcelOf[i] = pid;
      tiles.push(i); sx += x; sy += y;
    }
    parcels.push({ id: pid, name: p.name, kind: p.kind, tiles, cx: sx / Math.max(1, tiles.length), cy: sy / Math.max(1, tiles.length) });
  });

  // --- Straßen ---
  const setRoad = (x: number, y: number, art = false) => {
    if (x < 0 || y < 0 || x >= N || y >= N) return;
    const i = idx(x, y);
    if (ground[i] === Ground.Sea || ground[i] === Ground.Beach || ground[i] === Ground.Quay) return;
    if (height[i] >= 1) return;
    if (ground[i] === Ground.River) bridge[i] = 1;
    ground[i] = Ground.Road;
    if (art) arterial[i] = 1;
  };
  const urban = (i: number) => {
    const d = district[i];
    return d !== District.None && d !== District.Umland && d !== District.Park && d !== District.Huegel;
  };
  // Lokales Raster: alle 4 Kacheln, in der Großsiedlung alle 8
  const efhStreet = (x: number, y: number) => {
    // Wohnstraßen im Einfamilienhausgebiet: alle 3 Reihen, Querstraßen versetzt, einzelne Sackgassen
    const band = Math.floor((y - CENTER.y + 300) / 3);
    if ((y - CENTER.y + 300) % 3 === 0) return h2(Math.floor(x / 5), band, 3) > 0.1;
    const off = Math.floor(h2(band, 7, 1) * 7);
    return (x + off) % 7 === 0;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    if (y === RAIL_Y) continue;
    const dist = district[i];
    if (dist === District.Altstadt && !inRect(x, y, Z.city)) continue; // Altstadt: Gassen statt Raster
    if (dist === District.Bahnhof && (inRect(x, y, STATION.hall) || inRect(x, y, STATION.front) || inRect(x, y, STATION.plaza))) continue;
    if (dist === District.Einfamilien) {
      if (efhStreet(x, y) && ground[i] !== Ground.River) setRoad(x, y);
      continue;
    }
    const gx = (x - CENTER.x) % 4 === 0, gy = (y - CENTER.y) % 4 === 0;
    if (!gx && !gy) continue;
    const inPlatte = dist === District.Grosssiedlung;
    if (inPlatte && !((x - CENTER.x) % 8 === 0 || (y - CENTER.y) % 8 === 0)) continue;
    if (dist === District.Universitaet && !(x === 10 || y === 24)) continue;
    if (ground[i] === Ground.River) {
      // Brücken nur für jede zweite Rasterstraße
      const line = gx ? (x - CENTER.x) / 4 : (y - CENTER.y) / 4;
      if (Math.abs(line) % 2 !== 0) continue;
      // nur wenn beide Ufer städtisch sind: wird unten geprüft
      bridge[i] = 2; // vorläufig
      continue;
    }
    if (urban(i) || parcelOf[i] >= 0) setRoad(x, y);
  }
  // Ring und Radialen (Hauptstraßen)
  for (let t = -RING; t <= RING; t++) {
    setRoad(CENTER.x + t, CENTER.y - RING, true);
    setRoad(CENTER.x + t, CENTER.y + RING, true);
    setRoad(CENTER.x - RING, CENTER.y + t, true);
    setRoad(CENTER.x + RING, CENTER.y + t, true);
  }
  for (let t = 0; t < N; t++) {
    if (t < 2 && false) continue;
    setRoad(CENTER.x, t, true);
    setRoad(t, CENTER.y, true);
  }
  // Gassen der Altstadt: Zufallswege vom Markt und von den Hauptstraßen aus
  const RG = rng(seed, 'gassen');
  const reserved = (x: number, y: number) => inRect(x, y, [27, 25, 28, 26]) || inRect(x, y, [29, 29, 34, 31]);
  const oldTown = (x: number, y: number) => x >= 0 && y >= 0 && x < N && y < N && district[idx(x, y)] === District.Altstadt && !inRect(x, y, Z.city);
  const isRoadAt = (x: number, y: number) => x >= 0 && y >= 0 && x < N && y < N && ground[idx(x, y)] === Ground.Road;
  const square = (x: number, y: number) => {
    // würde ein 2×2-Straßenblock entstehen?
    for (const [ax, ay] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
      let c = 0;
      for (const [bx, by] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if ((ax + bx === 0 && ay + by === 0) || isRoadAt(x + ax + bx, y + ay + by)) c++;
      if (c === 4) return true;
    }
    return false;
  };
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  let laneTiles = 0;
  for (let k = 0; k < 80 && laneTiles < 45; k++) {
    let x = CENTER.x - 5 + RG.int(0, 7), y = CENTER.y - 5 + RG.int(0, 10);
    if (!oldTown(x, y) || reserved(x, y)) continue;
    let d = RG.int(0, 3);
    for (let step = 0; step < 12; step++) {
      if (!oldTown(x, y) || reserved(x, y)) break;
      if (ground[idx(x, y)] !== Ground.Road) {
        if (square(x, y)) break;
        setRoad(x, y);
        arterial[idx(x, y)] = 2;
        laneTiles++;
      }
      if (RG() < 0.3) d = (d + (RG() < 0.5 ? 1 : 3)) % 4;
      x += DIRS[d][0]; y += DIRS[d][1];
      if (step >= 2 && isRoadAt(x, y) && arterial[idx(x, y)] !== 2) break; // auf Hauptstraße gestoßen
    }
  }
  // Uferstraße am Kai
  for (let x = 28; x <= 46; x++) setRoad(x, seaY(x) - 2, true);
  // Vorläufige Brücken prüfen: Fluss überspannen, wenn die Straße auf beiden Seiten weitergeht
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    if (bridge[i] !== 2) continue;
    bridge[i] = 0;
    const gx = (x - CENTER.x) % 4 === 0;
    // In Laufrichtung beide Ufer suchen
    const dir = gx ? [0, 1] : [1, 0];
    const findLand = (s: number) => {
      for (let k = 1; k < 5; k++) {
        const nx = x + dir[0] * k * s, ny = y + dir[1] * k * s;
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) return false;
        const j = idx(nx, ny);
        if (ground[j] === Ground.Road) return true;
        if (!isWater(j) && ground[j] !== Ground.River) return urban(j);
      }
      return false;
    };
    if (findLand(1) && findLand(-1)) { bridge[i] = 1; ground[i] = Ground.Road; }
  }
  // Brückenreste, die nicht durchgehend sind, zurück zu Wasser
  for (let pass = 0; pass < 3; pass++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    if (!bridge[i] || ground[i] !== Ground.Road) continue;
    let nb = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const g = ground[idx(nx, ny)];
      if (g === Ground.Road || g === Ground.Rail) nb++;
    }
    if (nb < 2) { ground[i] = Ground.River; bridge[i] = 0; arterial[i] = 0; }
  }

  // --- Bahn ---
  for (let x = 0; x < N; x++) {
    const i = idx(x, RAIL_Y);
    if (height[i] >= 1) height[i] = 0;
    if (ground[i] === Ground.River) bridge[i] = 1;
    else if (ground[i] === Ground.Road) bridge[i] = 0;
    ground[i] = Ground.Rail;
    roadMask[i] = 0;
  }
  for (let x = STATION.hall[0] - 1; x <= STATION.hall[2] + 1; x++) for (const yy of [RAIL_Y - 1, RAIL_Y + 1]) {
    const i = idx(x, yy);
    if (isWater(i)) continue;
    ground[i] = Ground.Rail; arterial[i] = 0; roadMask[i] = 0; height[i] = 0;
  }
  // Bahn läuft auf Höhe 0; Hügelkacheln direkt daneben absenken
  for (let x = 0; x < N; x++) for (const dy of [-1, 1]) {
    const i = idx(x, RAIL_Y + dy);
    if (height[i] > 1) height[i] = 1;
  }

  // Straßenmasken (Verbindungen)
  const conn = (g: number) => g === Ground.Road || g === Ground.Rail;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    if (ground[i] !== Ground.Road) continue;
    let m = 0;
    if (y > 0 && conn(ground[idx(x, y - 1)])) m |= 1;
    if (x < N - 1 && conn(ground[idx(x + 1, y)])) m |= 2;
    if (y < N - 1 && conn(ground[idx(x, y + 1)])) m |= 4;
    if (x > 0 && conn(ground[idx(x - 1, y)])) m |= 8;
    roadMask[i] = m;
  }

  // --- Flächen und Gebäude ---
  const buildings: Building[] = [];
  const trees: City['trees'] = [];
  const free = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= N || y >= N) return false;
    const i = idx(x, y);
    const g = ground[i];
    return (g === Ground.Grass) && tileBuilding[i] < 0 && parcelOf[i] < 0;
  };
  const footprintFree = (x: number, y: number, w: number, d: number) => {
    for (let yy = y; yy < y + d; yy++) for (let xx = x; xx < x + w; xx++) {
      if (!free(xx, yy)) return false;
      if (height[idx(xx, yy)] !== height[idx(x, y)]) return false;
    }
    return true;
  };
  type PlaceArg = Omit<Building, 'id' | 'lage' | 'district' | 'socialUntil' | 'condition' | 'owner' | 'units' | 'ox' | 'oy'> & Partial<Building>;
  const place = (b: PlaceArg, keepGround = false) => {
    const id = buildings.length;
    const i0 = idx(b.x, b.y);
    const full: Building = {
      id, lage: 0, district: district[i0] as District, socialUntil: 0, condition: 0.7, owner: Owner.Keiner, units: 0, ox: 0, oy: 0, ...b,
    } as Building;
    buildings.push(full);
    for (let yy = b.y; yy < b.y + Math.ceil(b.d); yy++) for (let xx = b.x; xx < b.x + Math.ceil(b.w); xx++) {
      const i = idx(xx, yy);
      tileBuilding[i] = id;
      if (!keepGround) ground[i] = Ground.Lot;
    }
    return full;
  };
  // Geteiltes Grundstück: zwei schmale Häuser, die zur Straße zeigen
  const placeSplit = (b: PlaceArg, again: () => Partial<Building>) => {
    const { x, y } = b;
    const roadNS = (y > 0 && ground[idx(x, y - 1)] === Ground.Road) || (y < N - 1 && ground[idx(x, y + 1)] === Ground.Road);
    if (roadNS) {
      place({ ...b, w: 0.5, d: 1, ox: 0, oy: 0 });
      const b2 = place({ ...b, ...again(), w: 0.5, d: 1, ox: 0.5, oy: 0 });
      return b2;
    }
    place({ ...b, w: 1, d: 0.5, ox: 0, oy: 0 });
    return place({ ...b, ...again(), w: 1, d: 0.5, ox: 0, oy: 0.5 });
  };
  const tree = (x: number, y: number, kind: number, n = 1) => {
    for (let k = 0; k < n; k++) trees.push({ x: x + 0.2 + R() * 0.6, y: y + 0.2 + R() * 0.6, kind, s: 0.7 + R() * 0.6 });
  };

  // Landmarken
  place({ x: 31, y: 29, w: 2, d: 2, type: BType.Rathaus, variant: 0, floors: 4, year: 1890, name: 'Rathaus' });
  place({ x: 27, y: 25, w: 2, d: 2, type: BType.Kirche, variant: 0, floors: 3, year: 1320, name: 'Marienkirche' });
  // Marktplatz
  for (const [x, y] of [[29, 29], [29, 30], [29, 31], [33, 29], [31, 31], [32, 31], [33, 30], [33, 31]]) {
    const i = idx(x, y);
    if (ground[i] === Ground.Grass) ground[i] = Ground.Plaza;
  }
  // Hauptbahnhof: Halle über vier Gleisen, Empfangsgebäude, Vorplatz
  const H = STATION.hall, Fr = STATION.front, Pl = STATION.plaza;
  const station = { x: Fr[0] + 2, y: Fr[1] };
  place({ x: H[0], y: H[1], w: H[2] - H[0] + 1, d: H[3] - H[1] + 1, type: BType.Bahnhof, variant: 1, floors: 3, year: 1906, name: 'Hauptbahnhof, Bahnsteighalle' }, true);
  for (let x = Fr[0]; x <= Fr[2]; x++) { const i = idx(x, Fr[1]); ground[i] = Ground.Grass; }
  place({ x: Fr[0], y: Fr[1], w: Fr[2] - Fr[0] + 1, d: 1, type: BType.Bahnhof, variant: 0, floors: 3, year: 1906, name: 'Hauptbahnhof' });
  for (let x = Pl[0]; x <= Pl[2]; x++) { const i = idx(x, Pl[1]); if (ground[i] !== Ground.Road) ground[i] = Ground.Plaza; }
  for (const x of [Fr[0] - 1, Fr[2] + 1]) { const i = idx(x, Fr[1]); if (ground[i] === Ground.Grass) { ground[i] = Ground.Plaza; tree(x, Fr[1], 0); } }
  // Sondernutzungen: Kleingärten, Friedhof, Sportplatz
  for (const f of FEATURES) for (let y = f.r[1]; y <= f.r[3]; y++) for (let x = f.r[0]; x <= f.r[2]; x++) {
    const i = idx(x, y);
    if (ground[i] !== Ground.Grass || height[i] !== 0 || parcelOf[i] >= 0) continue;
    ground[i] = f.kind === 'garden' ? Ground.Garden : f.kind === 'cemetery' ? Ground.Cemetery : Ground.Sport;
    if (f.kind === 'cemetery' && R() < 0.5) tree(x, y, R() < 0.5 ? 1 : 0);
    if (f.kind === 'garden' && R() < 0.35) tree(x, y, R() < 0.3 ? 2 : 0);
  }
  // Uferpromenaden: Grünstreifen mit Bäumen an Flussufern außerhalb der dichten Viertel
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    if (ground[i] !== Ground.Grass || parcelOf[i] >= 0) continue;
    const dd = district[i];
    if (dd === District.Hafen || dd === District.Gewerbe) continue;
    const nearRiver = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
      const nx = x + dx, ny = y + dy;
      return nx >= 0 && ny >= 0 && nx < N && ny < N && ground[idx(nx, ny)] === Ground.River;
    });
    if (!nearRiver) continue;
    if (dd === District.Altstadt) { ground[i] = Ground.Plaza; if (R() < 0.5) tree(x, y, 0); }
    else if (R() < 0.75) { ground[i] = Ground.Park; tree(x, y, R() < 0.15 ? 2 : 0, R.int(1, 2)); }
  }
  // Schulen (je Viertel eine, wo Platz ist)
  const schoolSpots: [number, number][] = [[20, 34], [36, 12], [9, 33], [52, 13], [24, 49], [54, 25]];
  for (const [sx, sy] of schoolSpots) {
    let done = false;
    for (let dy = -2; dy <= 2 && !done; dy++) for (let dx = -2; dx <= 2 && !done; dx++) {
      if (footprintFree(sx + dx, sy + dy, 2, 2)) { place({ x: sx + dx, y: sy + dy, w: 2, d: 2, type: BType.Schule, variant: R.int(0, 2), floors: 3, year: R.int(1905, 2005), name: 'Schule' }); done = true; }
    }
  }
  // Universität
  place({ x: 11, y: 21, w: 3, d: 2, type: BType.Uni, variant: 0, floors: 4, year: 1419, name: 'Universität, Hauptgebäude' });
  place({ x: 11, y: 25, w: 2, d: 2, type: BType.Uni, variant: 1, floors: 5, year: 1974, name: 'Universität, Hörsaalzentrum' });
  place({ x: 14, y: 25, w: 2, d: 2, type: BType.Uni, variant: 2, floors: 3, year: 2008, name: 'Universitätsbibliothek' });

  // Baulücken: einzelne freie Grundstücke in bebauten Vierteln (dürfen ohne neuen Bebauungsplan bebaut werden)
  {
    const RB = rng(seed, 'baulücken');
    const pid = parcels.length, tiles: number[] = [];
    const ok = new Set([District.Altstadt, District.Gruenderzeit, District.Nachkrieg, District.Bahnhof, District.Neubau, District.Einfamilien]);
    const cand: number[] = [];
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const i = idx(x, y);
      if (ground[i] !== Ground.Grass || tileBuilding[i] >= 0 || parcelOf[i] >= 0 || height[i] !== 0 || !ok.has(district[i] as District)) continue;
      cand.push(i);
    }
    for (let k = cand.length - 1; k > 0; k--) { const j = Math.floor(RB() * (k + 1)); const t = cand[k]; cand[k] = cand[j]; cand[j] = t; }
    for (const i of cand) {
      if (tiles.length >= 18) break;
      const x = i % N, y = Math.floor(i / N);
      if (tiles.some((t) => Math.abs((t % N) - x) + Math.abs(Math.floor(t / N) - y) < 6)) continue; // verstreut
      parcelOf[i] = pid; tiles.push(i);
    }
    parcels.push({ id: pid, name: BAULUECKEN, kind: 'luecke', tiles, cx: 0, cy: 0 });
  }

  // Kachelweise Bebauung nach Bezirk
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    const g = ground[i];
    if (parcelOf[i] >= 0 && g === Ground.Grass) { ground[i] = Ground.Free; continue; }
    if (g !== Ground.Grass || tileBuilding[i] >= 0) continue;
    const dist = district[i] as District;
    const h = height[i];
    const r = R();
    switch (dist) {
      case District.Altstadt: {
        if (inRect(x, y, Z.city)) {
          if (r < 0.16) { ground[i] = Ground.Plaza; if (R() < 0.4) tree(x, y, 0, 2); break; }
          if (r < 0.42) {
            const alt = () => ({ variant: R.int(0, 5), floors: R.int(4, 6), year: R.int(1880, 1913) });
            placeSplit({ x, y, w: 1, d: 1, type: BType.Altbau, ...alt() }, alt);
            break;
          }
          const res = R() < 0.55;
          const nearCore = Math.hypot(x - 36, y - 28) < 4;
          place({ x, y, w: 1, d: 1, type: res ? BType.Hochhaus : BType.Buero, variant: R.int(0, 3), floors: nearCore ? R.int(14, 28) : R.int(7, 16), year: R.int(1968, 2021) });
        } else {
          if (r < 0.06) { ground[i] = Ground.Plaza; break; }
          const alt = () => ({ variant: R.int(0, 5), floors: R.int(3, 5), year: R.int(1600, 1913) });
          placeSplit({ x, y, w: 1, d: 1, type: BType.Altbau, ...alt() }, alt);
        }
        break;
      }
      case District.Bahnhof:
      case District.Gruenderzeit: {
        // Blockrand: die Mitte jedes Blocks ist ein begrünter Innenhof
        if ((x - CENTER.x + 400) % 4 === 2 && (y - CENTER.y + 400) % 4 === 2) { ground[i] = Ground.Park; tree(x, y, 0, R.int(1, 3)); break; }
        if (r < 0.03) { ground[i] = Ground.Park; tree(x, y, 0, 2); break; }
        if (r < 0.06 && footprintFree(x, y, 2, 1)) { place({ x, y, w: 2, d: 1, type: BType.Supermarkt, variant: 1, floors: 1, year: R.int(1990, 2020), name: 'Supermarkt' }); break; }
        const gz = () => ({ variant: R.int(0, 5), floors: R.int(4, 5), year: R.int(1872, 1913) });
        if (r < 0.82) placeSplit({ x, y, w: 1, d: 1, type: BType.Altbau, ...gz() }, gz);
        else { const nk = () => ({ variant: R.int(0, 3), floors: R.int(4, 5), year: R.int(1952, 1969) }); placeSplit({ x, y, w: 1, d: 1, type: BType.Nachkrieg, ...nk() }, nk); }
        break;
      }
      case District.Nachkrieg: {
        // Zeilenbau: Riegel 2 Kacheln lang mit Abstandsgrün
        const vert = h2(Math.floor((x - CENTER.x + 400) / 4), Math.floor((y - CENTER.y + 400) / 4), 5) < 0.45;
        if (vert ? (x - CENTER.x + 400) % 4 === 2 : (y - CENTER.y + 400) % 4 === 2) { ground[i] = Ground.Park; if (R() < 0.5) tree(x, y, 0); break; }
        if (r < 0.04 && footprintFree(x, y, 2, 1)) { place({ x, y, w: 2, d: 1, type: BType.Supermarkt, variant: 0, floors: 1, year: R.int(1975, 2015), name: 'Supermarkt' }); break; }
        if (vert && footprintFree(x, y, 1, 2) && R() < 0.85) place({ x, y, w: 1, d: 2, type: BType.Nachkrieg, variant: R.int(0, 3), floors: R.int(3, 4), year: R.int(1950, 1969) });
        else if (!vert && footprintFree(x, y, 2, 1) && R() < 0.85) place({ x, y, w: 2, d: 1, type: BType.Nachkrieg, variant: R.int(0, 3), floors: R.int(3, 4), year: R.int(1950, 1969) });
        else if (free(x, y)) { const nk = () => ({ variant: R.int(0, 3), floors: R.int(3, 4), year: R.int(1950, 1969) }); placeSplit({ x, y, w: 1, d: 1, type: BType.Nachkrieg, ...nk() }, nk); }
        break;
      }
      case District.Grosssiedlung: {
        // Lange Plattenbauriegel in Reihen, dazwischen Grün; einzelne Punkthochhäuser
        const ry = (y - CENTER.y + 400) % 8, rx = (x - CENTER.x + 400) % 8;
        const pat = Math.floor(h2(Math.floor((x - CENTER.x + 400) / 8), Math.floor((y - CENTER.y + 400) / 8), 9) * 4);
        if (pat === 1) {
          // Hofform: Riegel oben, zwei Flügel, grüner Hof mit Spielplatz
          if (ry === 1 && rx === 1 && footprintFree(x, y, 6, 1)) place({ x, y, w: 6, d: 1, type: BType.Platte, variant: R.int(0, 2), floors: R.int(6, 11), year: R.int(1970, 1986) });
          else if (ry === 2 && (rx === 1 || rx === 6) && footprintFree(x, y, 1, 4)) place({ x, y, w: 1, d: 4, type: BType.Platte, variant: R.int(0, 2), floors: R.int(5, 6), year: R.int(1970, 1986) });
          else if (free(x, y)) { ground[i] = ry === 4 && rx === 3 ? Ground.Sport : Ground.Park; if (R() < 0.4) tree(x, y, 0); }
          break;
        }
        if (pat === 2) {
          // Punkthochhäuser im Grünen
          if ((rx === 2 || rx === 5) && (ry === 2 || ry === 5) && free(x, y)) place({ x, y, w: 1, d: 1, type: BType.Platte, variant: 3, floors: R.int(12, 18), year: R.int(1972, 1985) });
          else if (ry === 7 && rx === 1 && footprintFree(x, y, 6, 1)) place({ x, y, w: 6, d: 1, type: BType.Platte, variant: R.int(0, 2), floors: 6, year: R.int(1970, 1986) });
          else if (free(x, y)) { ground[i] = Ground.Park; if (R() < 0.5) tree(x, y, R() < 0.3 ? 1 : 0); }
          break;
        }
        if (pat === 3) {
          // Zentrum der Siedlung: Schule, Kaufhalle, Sportplatz, Riegel
          if (ry === 1 && rx === 1 && footprintFree(x, y, 3, 2)) { place({ x, y, w: 3, d: 2, type: BType.Schule, variant: 2, floors: 3, year: R.int(1972, 1984), name: 'Schule' }); break; }
          if (ry === 1 && rx === 5 && footprintFree(x, y, 2, 2)) { place({ x, y, w: 2, d: 2, type: BType.Supermarkt, variant: 2, floors: 1, year: R.int(1976, 1990), name: 'Kaufhalle' }); break; }
          if ((ry === 4 || ry === 5) && rx >= 1 && rx <= 3 && free(x, y)) { ground[i] = Ground.Sport; break; }
          if ((ry === 4 || ry === 7) && rx === 5 && footprintFree(x, y, 2, 1)) { place({ x, y, w: 2, d: 1, type: BType.Platte, variant: R.int(0, 2), floors: 11, year: R.int(1975, 1986) }); break; }
          if (ry === 7 && rx === 1 && footprintFree(x, y, 3, 1)) { place({ x, y, w: 3, d: 1, type: BType.Platte, variant: R.int(0, 2), floors: 6, year: R.int(1975, 1986) }); break; }
          if (free(x, y)) { ground[i] = Ground.Park; if (R() < 0.3) tree(x, y, 0); }
          break;
        }
        if ((ry === 1 || ry === 4 || ry === 7) && rx === 1 && footprintFree(x, y, 5, 1)) {
          place({ x, y, w: 5, d: 1, type: BType.Platte, variant: R.int(0, 2), floors: R() < 0.45 ? 11 : 6, year: R.int(1968, 1986) });
        } else if ((ry === 2 || ry === 5) && rx === 7 && R() < 0.8 && free(x, y)) {
          place({ x, y, w: 1, d: 1, type: BType.Platte, variant: 3, floors: R.int(13, 18), year: R.int(1972, 1985) });
        } else if (free(x, y)) {
          ground[i] = Ground.Park; if (R() < 0.35) tree(x, y, 0);
        }
        break;
      }
      case District.Sozial: {
        if ((x + y) % 5 === 0) { ground[i] = Ground.Park; tree(x, y, 0); break; }
        if (footprintFree(x, y, 2, 1) && R() < 0.6) place({ x, y, w: 2, d: 1, type: BType.Sozial, variant: R.int(0, 2), floors: R.int(4, 7), year: R.int(1975, 2019) });
        else if (free(x, y)) { const so = () => ({ variant: R.int(0, 2), floors: R.int(4, 6), year: R.int(1975, 2019) }); placeSplit({ x, y, w: 1, d: 1, type: BType.Sozial, ...so() }, so); }
        break;
      }
      case District.Neubau: {
        if (r < 0.1) { ground[i] = Ground.Park; tree(x, y, 0, 2); break; }
        if (footprintFree(x, y, 2, 1) && R() < 0.4) place({ x, y, w: 2, d: 1, type: BType.NeubauMFH, variant: R.int(0, 3), floors: R.int(4, 6), year: R.int(1996, 2024) });
        else {
          const nb = () => ({ variant: R.int(0, 3), floors: R.int(4, 6), year: R.int(1996, 2024) });
          placeSplit({ x, y, w: 1, d: 1, type: BType.NeubauMFH, ...nb() }, nb);
        }
        break;
      }
      case District.Hafen: {
        if (r < 0.22) { place({ x, y, w: 1, d: 1, type: BType.Container, variant: R.int(0, 5), floors: 1, year: 2000, name: 'Containerlager' }); break; }
        if (footprintFree(x, y, 2, 1) && R() < 0.7) place({ x, y, w: 2, d: 1, type: BType.Lager, variant: R.int(0, 2), floors: R.int(4, 6), year: R.int(1890, 1930) });
        else ground[i] = Ground.Plaza;
        break;
      }
      case District.Gewerbe: {
        if (footprintFree(x, y, 2, 2) && R() < 0.75) place({ x, y, w: 2, d: 2, type: BType.Gewerbe, variant: R.int(0, 3), floors: R.int(1, 2), year: R.int(1960, 2015) });
        else ground[i] = Ground.Plaza;
        break;
      }
      case District.Universitaet: {
        ground[i] = Ground.Park; if (R() < 0.45) tree(x, y, 0);
        break;
      }
      case District.Park: {
        ground[i] = Ground.Park;
        if (R() < 0.6) tree(x, y, R() < 0.2 ? 2 : 0, R.int(1, 3));
        break;
      }
      case District.Huegel: {
        if (h >= 3) { ground[i] = Ground.Forest; tree(x, y, 1, R.int(2, 3)); break; }
        if (h >= 1 && R() < 0.6) {
          const vi = () => ({ variant: R.int(0, 9), floors: 2, year: R.int(1900, 2015) });
          if (h <= 2) placeSplit({ x, y, w: 1, d: 1, type: BType.EFH, ...vi() }, vi); else place({ x, y, w: 1, d: 1, type: BType.EFH, ...vi() });
          if (R() < 0.6) tree(x, y, 0);
        }
        else { ground[i] = Ground.Forest; tree(x, y, R() < 0.6 ? 1 : 0, R.int(1, 2)); }
        break;
      }
      case District.Umland: {
        if (noise2(x, y) > 0.55) { ground[i] = Ground.Forest; tree(x, y, 1, 2); }
        else ground[i] = Ground.Field;
        break;
      }
      case District.Einfamilien:
      default: {
        if (r < 0.05) { ground[i] = Ground.Park; tree(x, y, 0, 2); break; }
        if (r < 0.065 && footprintFree(x, y, 2, 1)) { place({ x, y, w: 2, d: 1, type: BType.Supermarkt, variant: 0, floors: 1, year: R.int(1985, 2020), name: 'Supermarkt' }); break; }
        const ef = () => ({ variant: R.int(0, 9), floors: R.int(1, 2), year: R.int(1950, 2018) });
        placeSplit({ x, y, w: 1, d: 1, type: BType.EFH, ...ef() }, ef);
        if (R() < 0.5) tree(x, y, 0);
        break;
      }
    }
  }
  // Hafenkräne auf dem Kai
  for (let x = 28; x <= 46; x += 3) {
    const y = seaY(x) - 1;
    const i = idx(x, y);
    if (ground[i] === Ground.Quay && tileBuilding[i] < 0) place({ x, y, w: 1, d: 1, type: BType.Hafenkran, variant: x % 2, floors: 1, year: 1975, name: 'Hafenkran' }, true);
  }
  // Straßenbäume an Hauptstraßen und Uferpromenaden
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    if (ground[i] === Ground.Grass && height[i] === 0) {
      const nearWater = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        const nx = x + dx, ny = y + dy;
        return nx >= 0 && ny >= 0 && nx < N && ny < N && isWater(idx(nx, ny));
      });
      if (nearWater && R() < 0.6) tree(x, y, 0);
      else if (R() < 0.15) tree(x, y, 0);
    }
  }

  // --- Lagequalität ---
  const dWater = bfs(N, (i) => isWater(i));
  const dPark = bfs(N, (i) => ground[i] === Ground.Park && (district[i] === District.Park || district[i] === District.Universitaet));
  const dStation = bfs(N, (i) => i === idx(station.x + 1, station.y));
  const dArt = bfs(N, (i) => arterial[i] === 1);
  const dNoise = bfs(N, (i) => district[i] === District.Gewerbe || district[i] === District.Hafen || ground[i] === Ground.Rail);
  const lageRaw = new Float32Array(N * N);
  let lo = 9, hi = -9;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    if (isWater(i)) continue;
    const central = Math.max(0, 1 - Math.hypot(x - CENTER.x, y - CENTER.y) / 32);
    const water = Math.max(0, 1 - dWater[i] / 5);
    const park = Math.max(0, 1 - dPark[i] / 4);
    const view = height[i] >= 1 ? 0.6 + height[i] * 0.1 : 0;
    const amen = Math.max(water, park, view);
    const conn = 0.6 * Math.max(0, 1 - dStation[i] / 22) + 0.4 * Math.max(0, 1 - dArt[i] / 4);
    const nuis = Math.max(0, 1 - dNoise[i] / 5);
    const v = 0.4 * central + 0.2 * amen + 0.25 * conn - 0.15 * nuis;
    lageRaw[i] = v;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const lage = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) lage[i] = isWater(i) ? 0 : Math.min(1, Math.max(0, (lageRaw[i] - lo) / (hi - lo)));

  // --- Gebäudeattribute: Lage, Eigentümer, Wohnungen, Zustand, Bindung ---
  const RO = rng(seed, 'eigentum');
  const ownerPick = (t: BType): Owner => {
    const r = RO();
    switch (t) {
      case BType.EFH: return r < 0.78 ? Owner.Selbstnutzer : Owner.Klein;
      case BType.Altbau: return r < 0.56 ? Owner.Klein : r < 0.665 ? Owner.KonzernA : r < 0.7 ? Owner.KonzernC : r < 0.84 ? Owner.KonzernB : r < 0.92 ? Owner.Stadt : Owner.Genossenschaft;
      case BType.Nachkrieg: return r < 0.3 ? Owner.Genossenschaft : r < 0.55 ? Owner.Stadt : r < 0.8 ? Owner.Klein : Owner.KonzernA;
      case BType.Platte: return r < 0.42 ? Owner.KonzernB : r < 0.75 ? Owner.Stadt : Owner.Genossenschaft;
      case BType.NeubauMFH: return r < 0.55 ? Owner.Klein : r < 0.6 ? Owner.KonzernC : r < 0.82 ? Owner.Stadt : Owner.Genossenschaft;
      case BType.Hochhaus: return r < 0.45 ? Owner.KonzernB : r < 0.48 ? Owner.KonzernC : r < 0.75 ? Owner.Stadt : Owner.Klein;
      case BType.Sozial: return r < 0.65 ? Owner.Stadt : Owner.Genossenschaft;
      default: return Owner.Keiner;
    }
  };
  // Wohnungen pro Etage (Rohwert, wird danach auf TARGET_UNITS skaliert)
  const perFloor: Record<number, number> = {
    [BType.Altbau]: 2.2, [BType.Nachkrieg]: 2.0, [BType.Platte]: 3.0, [BType.NeubauMFH]: 2.4, [BType.Hochhaus]: 1.6, [BType.Sozial]: 2.4,
  };
  let raw = 0, efh = 0;
  for (const b of buildings) {
    b.lage = lage[idx(b.x, b.y)];
    if (!isResidential(b.type)) continue;
    b.owner = ownerPick(b.type);
    const age = 2026 - b.year;
    b.condition = Math.max(0.25, Math.min(0.98, 0.95 - age * 0.004 + (RO() - 0.5) * 0.3 + (b.owner === Owner.Selbstnutzer ? 0.1 : 0)));
    if (b.type === BType.EFH) { b.units = 1; efh++; continue; }
    b.units = perFloor[b.type] * b.floors * Math.max(1, b.w * b.d * (b.w < 1 || b.d < 1 ? 2 : 1)) * (b.w < 1 || b.d < 1 ? 0.5 : 1);
    raw += b.units;
  }
  const scale = (TARGET_UNITS - efh) / raw;
  for (const b of buildings) {
    if (!isResidential(b.type) || b.type === BType.EFH) continue;
    b.units = Math.max(2, Math.round(b.units * scale * (0.85 + RO() * 0.3)));
  }
  // Mögliche Neubauten auf den freien Flächen (unsichtbar, bis gebaut)
  const RP = rng(seed, 'neubau');
  for (const p of parcels) {
    for (const t of p.tiles) {
      if (ground[t] !== Ground.Free) continue;
      const x = t % N, y = Math.floor(t / N);
      const floors = p.name === 'Parkplatz Altstadt' || p.name === 'Güterbahnhof' || p.name === 'Gewerbebrache Süd' ? RP.int(6, 8)
        : p.kind === 'nachverdichtung' ? RP.int(3, 5) : p.kind === 'luecke' ? RP.int(4, 5) : RP.int(4, 6);
      const b: Building = {
        id: buildings.length, x, y, w: 1, d: 1, ox: 0, oy: 0, type: BType.NeubauMFH, variant: RP.int(0, 3), floors,
        year: 0, condition: 1, owner: Owner.Klein, units: Math.max(4, Math.round(perFloor[BType.NeubauMFH] * floors * scale * 0.5)),
        lage: lage[t], district: district[t] as District, socialUntil: 0, planned: true, parcel: p.id,
      };
      buildings.push(b);
    }
  }

  // Sozialbindungen: gestaffeltes Auslaufen 2027–2045, ein Teil bereits ausgelaufen
  for (const b of buildings) {
    if (b.type === BType.Sozial) {
      const r = RO();
      b.socialUntil = r < 0.25 ? 0 : 2027 + Math.floor(RO() * 19);
    } else if (b.type === BType.NeubauMFH && b.owner === Owner.Stadt && RO() < 0.5) {
      b.socialUntil = Math.max(2027, b.year + 25);
    } else if (b.type === BType.Platte && b.owner === Owner.Stadt && RO() < 0.25) {
      b.socialUntil = 2027 + Math.floor(RO() * 8);
    }
  }

  return {
    seed, n: N, ground, height, district, lage, roadMask, bridge, arterial, trees, buildings, tileBuilding,
    parcels, parcelOf, center: CENTER, station,
  };
}

export function cityStats(c: City) {
  const byType: Record<string, { n: number; units: number }> = {};
  const byOwner: Record<string, number> = {};
  let units = 0;
  for (const b of c.buildings) {
    if (b.planned) continue;
    const k = BType[b.type];
    byType[k] ??= { n: 0, units: 0 };
    byType[k].n++;
    byType[k].units += b.units;
    units += b.units;
    if (b.units) byOwner[Owner[b.owner]] = (byOwner[Owner[b.owner]] ?? 0) + b.units;
  }
  return { buildings: c.buildings.filter((b) => !b.planned).length, planned: c.buildings.filter((b) => b.planned).length, plannedUnits: c.buildings.filter((b) => b.planned).reduce((a, b) => a + b.units, 0), trees: c.trees.length, units, byType, byOwner };
}
