// Begleitfiguren in mehreren Szenarien: Status, Suchdauer, Mietbelastung am Ende (nur mit PERSONA=1).
import { test } from 'vitest';
import { Engine, Frame, FromEngine } from '../../src/sim/engine';
import { SCENARIOS } from '../../src/sim/params';
import { PERSONAS } from '../../src/sim/personas';
import { SEED } from './sweep';

test.skipIf(!process.env.PERSONA)('Begleitfiguren', () => {
  for (const sc of SCENARIOS) {
    const frames: Frame[] = [];
    const e = new Engine((m: FromEngine) => { if (m.type === 'frames') for (const f of m.frames) frames[f.t] = f; });
    e.handle({ type: 'init', seed: SEED, settings: JSON.parse(JSON.stringify(sc.settings)), events: sc.events } as any);
    e.handle({ type: 'advance', upTo: 180 });
    const rows = PERSONAS.map((p, i) => {
      const h = frames.map((f) => f.personas[i]);
      const found = h.find((x) => x.status === 'gefunden');
      const gave = h.find((x) => x.status === 'aufgegeben');
      const last = h[h.length - 1];
      const b = last.home >= 0 ? (last.rent * last.size - last.wg) / last.income : NaN;
      const ups = h.filter((x, t) => t > 0 && x.home >= 0 && x.home === h[t - 1].home && x.rent > h[t - 1].rent * 1.003).length;
      return `${p.short.padEnd(14)} gefunden:${found ? found.t : '-'} aufgegeben:${gave ? gave.t : '-'} Ende:${last.status} ${last.size}m² ${last.rent.toFixed(2)}€ Belastung:${isNaN(b) ? '-' : (b * 100).toFixed(0) + '%'} WG:${last.wg.toFixed(0)} Erhöhungen:${ups} Bewerbungen:${h.reduce((a, x) => a + x.applied.length, 0)}`;
    });
    console.log(`\n== ${sc.name}\n` + rows.join('\n'));
  }
}, 600000);
