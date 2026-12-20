import { test } from 'vitest';
import { K } from '../../src/sim/params';
import { run } from './sweep';
const V: [string, Partial<typeof K>][] = JSON.parse(process.env.CALIB ?? '[]');
test.skipIf(!process.env.CALIB)('Kalibrierung', () => {
  const base = { ...K };
  for (const [name, patch] of V) {
    Object.assign(K, base, patch);
    const a = run(() => {}, 120);
    const yr = [0, 24, 48, 72, 96, 119].map((t) => a[t]);
    console.log(name.padEnd(16), 'Markt', yr.map((s) => s.market.toFixed(2)).join(' '), '| Angebot', yr.map((s) => s.offer.toFixed(1)).join(' '),
      '| Bew', (a.slice(-24).reduce((x, s) => x + s.appsPerListing, 0) / 24).toFixed(1), '| Leer', (a.slice(12).reduce((x, s) => x + s.vacancy, 0) / 108 * 100).toFixed(1),
      '| Start', a.reduce((x, s) => x + s.starts, 0), '| Erfgl', (a.slice(12).reduce((x, s) => x + s.unsuccessful, 0) / 108).toFixed(0), '| HH', a[119].households);
  }
  Object.assign(K, base);
}, 3600000);
