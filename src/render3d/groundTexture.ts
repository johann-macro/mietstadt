// Draufsicht-Textur des Bodens für die 3D-Karte: Wiesen, Felder, Parks, Plätze,
// Straßen (als durchgehende Linien mit runden Anschlüssen), Bahn, Ufer.
// Eine Kachel = PX Pixel. Wasser wird hier nur als Grund gezeichnet; die Wasserfläche
// ist ein eigenes, leicht durchsichtiges Netz darüber.
import { City, District, Ground, idx } from '../city/types';

export const PX = 32;

const C = {
  grass: [147, 184, 99], park: [124, 170, 82], forest: [92, 134, 62], sand: [226, 211, 160], quay: [170, 165, 154],
  asphalt: '#5f6469', asphaltArt: '#555a60', walk: '#c4c0b5', plaza: [214, 205, 184], field1: [199, 192, 120], field2: [170, 176, 104],
  free: [186, 190, 128], courtyard: [190, 181, 162], garden: [156, 192, 104], lawn: [150, 186, 100], concrete: [172, 170, 162],
  ballast: '#8c857a', rail: '#4d4a46', sleeper: '#6e655a', seabed: [96, 120, 110], riverbed: [100, 122, 104],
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

const rgb = (c: number[], f = 1) => `rgb(${Math.round(c[0] * f)},${Math.round(c[1] * f)},${Math.round(c[2] * f)})`;

export function paintGround(city: City, wash: boolean): HTMLCanvasElement {
  const n = city.n;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n * PX;
  const g = cv.getContext('2d')!;
  const G = (x: number, y: number) => (x < 0 || y < 0 || x >= n || y >= n ? Ground.Grass : (city.ground[idx(x, y, n)] as Ground));

  // 1. Flächen
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = idx(x, y, n), gr = city.ground[i] as Ground, v = hash(x, y);
    const X = x * PX, Y = y * PX;
    let col: number[];
    switch (gr) {
      case Ground.Sea: col = C.seabed; break;
      case Ground.River: col = C.riverbed; break;
      case Ground.Beach: col = C.sand; break;
      case Ground.Park: col = C.park; break;
      case Ground.Forest: col = C.forest; break;
      case Ground.Field: col = v < 0.5 ? C.field1 : C.field2; break;
      case Ground.Plaza: col = C.plaza; break;
      case Ground.Quay: col = C.quay; break;
      case Ground.Lot: col = lotColor(city.district[i] as District); break;
      case Ground.Free: col = C.free; break;
      default: col = C.grass;
    }
    g.fillStyle = rgb(col, 0.97 + v * 0.06);
    g.fillRect(X, Y, PX, PX);
    // Feinstruktur
    if (gr === Ground.Field) {
      g.strokeStyle = rgb(col, 0.88); g.lineWidth = 2;
      const vert = v < 0.5;
      for (let k = 3; k < PX; k += 6) { g.beginPath(); if (vert) { g.moveTo(X + k, Y); g.lineTo(X + k, Y + PX); } else { g.moveTo(X, Y + k); g.lineTo(X + PX, Y + k); } g.stroke(); }
    } else if (gr === Ground.Grass || gr === Ground.Park || gr === Ground.Forest || gr === Ground.Free || gr === Ground.Lot) {
      for (let k = 0; k < 10; k++) {
        const a = hash(x * 31 + k, y * 17 - k);
        g.fillStyle = rgb(col, 0.9 + a * 0.18);
        g.fillRect(X + hash(x + k * 7, y) * PX, Y + hash(x, y + k * 5) * PX, 3, 3);
      }
      if (gr === Ground.Lot && (city.district[i] === District.Einfamilien || city.district[i] === District.Huegel)) { g.strokeStyle = 'rgba(70,110,50,0.55)'; g.lineWidth = 2; g.strokeRect(X + 1, Y + 1, PX - 2, PX - 2); }
      if (gr === Ground.Free) { g.strokeStyle = 'rgba(120,110,70,0.35)'; g.setLineDash([3, 3]); g.strokeRect(X + 1.5, Y + 1.5, PX - 3, PX - 3); g.setLineDash([]); }
    } else if (gr === Ground.Plaza || gr === Ground.Quay) {
      g.strokeStyle = rgb(col, 0.92); g.lineWidth = 1;
      for (let k = 0; k <= PX; k += 8) { g.beginPath(); g.moveTo(X + k, Y); g.lineTo(X + k, Y + PX); g.moveTo(X, Y + k); g.lineTo(X + PX, Y + k); g.stroke(); }
    }
  }
  // weiche Ufer: Sand an Wasserkanten
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const gr = G(x, y);
    if (gr !== Ground.Sea && gr !== Ground.River) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const o = G(x + dx, y + dy);
      if (o === Ground.Sea || o === Ground.River || o === Ground.Quay || o === Ground.Road || o === Ground.Rail) continue;
      const X = x * PX + (dx === 1 ? PX - 6 : 0), Y = y * PX + (dy === 1 ? PX - 6 : 0);
      g.fillStyle = 'rgba(210,198,150,0.9)';
      g.fillRect(X, Y, dx ? 6 : PX, dy ? 6 : PX);
    }
  }
  // Parkwege
  g.strokeStyle = 'rgba(222,212,182,0.95)'; g.lineWidth = 3; g.lineCap = 'round';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (G(x, y) !== Ground.Park || hash(x, y) > 0.45) continue;
    const X = x * PX, Y = y * PX;
    g.beginPath(); g.moveTo(X, Y + PX * hash(x, y + 3)); g.quadraticCurveTo(X + PX / 2, Y + PX / 2, X + PX, Y + PX * hash(x + 1, y + 3)); g.stroke();
  }

  // 2. Bahn
  const isRail = (x: number, y: number) => G(x, y) === Ground.Rail;
  const railSeg = (w: number, col: string, dash?: number[]) => {
    g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash ?? []); g.lineCap = dash ? 'butt' : 'round';
    g.beginPath();
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (!isRail(x, y)) continue;
      const cx = (x + 0.5) * PX, cy = (y + 0.5) * PX;
      if (isRail(x + 1, y) || G(x + 1, y) === Ground.Road) { g.moveTo(cx, cy); g.lineTo(cx + PX, cy); }
      if (isRail(x, y + 1) || G(x, y + 1) === Ground.Road) { g.moveTo(cx, cy); g.lineTo(cx, cy + PX); }
    }
    g.stroke(); g.setLineDash([]);
  };
  railSeg(PX * 0.62, C.ballast);
  railSeg(PX * 0.42, C.sleeper, [2, 3]);
  railSeg(PX * 0.3, C.rail);
  railSeg(PX * 0.18, C.ballast);

  // 3. Straßen: Gehweg, dann Fahrbahn, dann Markierung
  const isRoad = (x: number, y: number) => G(x, y) === Ground.Road;
  const art = (x: number, y: number) => x >= 0 && y >= 0 && x < n && y < n && city.arterial[idx(x, y, n)] === 1;
  const roads = (width: (a: boolean) => number, col: (a: boolean) => string) => {
    for (const pass of [false, true]) {
      g.strokeStyle = col(pass); g.lineWidth = width(pass); g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath();
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        if (!isRoad(x, y)) continue;
        const cx = (x + 0.5) * PX, cy = (y + 0.5) * PX;
        const a = art(x, y);
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          if (!isRoad(x + dx, y + dy)) continue;
          const segArt = a && art(x + dx, y + dy);
          if (segArt !== pass) continue;
          g.moveTo(cx, cy); g.lineTo(cx + dx * PX, cy + dy * PX);
        }
        if (!pass && !isRoad(x + 1, y) && !isRoad(x - 1, y) && !isRoad(x, y + 1) && !isRoad(x, y - 1)) { g.moveTo(cx, cy); g.lineTo(cx + 0.1, cy); }
      }
      g.stroke();
    }
  };
  roads((a) => PX * (a ? 0.98 : 0.78), () => C.walk);
  roads((a) => PX * (a ? 0.78 : 0.56), (a) => (a ? C.asphaltArt : C.asphalt));
  // Mittellinie auf Hauptstraßen
  g.strokeStyle = 'rgba(235,232,220,0.85)'; g.lineWidth = 1.5; g.setLineDash([5, 6]); g.lineCap = 'butt';
  g.beginPath();
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!isRoad(x, y) || !art(x, y)) continue;
    const cx = (x + 0.5) * PX, cy = (y + 0.5) * PX;
    if (isRoad(x + 1, y) && art(x + 1, y)) { g.moveTo(cx, cy); g.lineTo(cx + PX, cy); }
    if (isRoad(x, y + 1) && art(x, y + 1)) { g.moveTo(cx, cy); g.lineTo(cx, cy + PX); }
  }
  g.stroke(); g.setLineDash([]);

  if (wash) {
    // Boden zurücknehmen, damit Ebenenfarben lesbar sind
    g.globalCompositeOperation = 'saturation'; g.fillStyle = 'rgba(128,128,128,0.75)'; g.fillRect(0, 0, cv.width, cv.height);
    g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(236,234,226,0.35)'; g.fillRect(0, 0, cv.width, cv.height);
  }
  return cv;
}
