import { test } from 'vitest';
import { generateCity, cityStats } from '../../src/city/generate';
import { Ground, idx, Owner } from '../../src/city/types';
test.skipIf(!process.env.MAPDUMP)('map', () => {
  const c = generateCity(20261220);
  const ch: Record<number, string> = { [Ground.Sea]: '~', [Ground.River]: '=', [Ground.Beach]: ',', [Ground.Grass]: '.', [Ground.Road]: '#', [Ground.Rail]: 'R', [Ground.Park]: 'p', [Ground.Forest]: 'F', [Ground.Field]: 'f', [Ground.Plaza]: 'P', [Ground.Quay]: 'Q', [Ground.Lot]: 'L', [Ground.Free]: 'X', [Ground.Sport]: 's', [Ground.Garden]: 'g', [Ground.Cemetery]: 'c' };
  let out = '    ' + Array.from({ length: 64 }, (_, x) => (x % 10).toString()).join('') + '\n';
  for (let y = 0; y < 64; y++) {
    let row = String(y).padStart(3) + ' ';
    for (let x = 0; x < 64; x++) { const i = idx(x, y, 64); row += c.tileBuilding[i] >= 0 && c.ground[i] !== Ground.Free ? 'B' : ch[c.ground[i]] ?? '?'; }
    out += row + '\n';
  }
  console.log(out);
  const st = cityStats(c);
  console.log(JSON.stringify(st.byOwner), st.units, st.planned, st.plannedUnits);
});
