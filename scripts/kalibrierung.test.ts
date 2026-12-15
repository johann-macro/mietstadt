import { test } from 'vitest';
import { generateCity } from '../src/city/generate';
import { Model, MonthStats, scaleCounts } from '../src/sim/model';
import { DEFAULTS, Settings } from '../src/sim/params';
test('vergleich', () => {
  const city = generateCity(1);
  const runs: Record<string, Partial<Settings>> = {
    ohneEingriffe: { bremse: { on: false, pct: 10, compliance: 70 }, wohngeld: { on: false, grenze: 30 }, foerderung: { on: false, zuschuss: 0, bindung: 25 } },
    basis: {},
    deckel: { deckel: { on: true, cap: 9.5, absenkung: true, verkauf: 10, inserate: 30, instandhaltung: true } },
    zins1: { zins: 1.0 },
    vergesell: { vergesellschaftung: { on: true, schwelle: 3000, entschaedigung: 40, kredit: true } },
  };
  for (const [name, patch] of Object.entries(runs)) {
    const m = new Model(city);
    const set = { ...DEFAULTS, ...patch } as Settings;
    const all: MonthStats[] = [];
    for (let k = 0; k < 60; k++) all.push(scaleCounts(m.step(set)));
    const y = (a: number, b: number, f: (s: MonthStats) => number) => all.slice(a, b).reduce((x, s) => x + f(s), 0) / (b - a);
    const sum = (f: (s: MonthStats) => number) => all.reduce((x, s) => x + f(s), 0);
    console.log(`${name.padEnd(13)} J1 off ${y(0, 12, (s) => s.offer).toFixed(2)} J3 off ${y(24, 36, (s) => s.offer).toFixed(2)} newC ${y(24, 36, (s) => s.newContracts).toFixed(2)} stock ${y(24, 36, (s) => s.stock).toFixed(2)} gap ${((y(24, 36, (s) => s.offer) / y(24, 36, (s) => s.stock) - 1) * 100).toFixed(0)}% neueInserate/M ${y(24, 36, (s) => s.listings).toFixed(0)} bewerber ${y(24, 36, (s) => s.appsPerListing).toFixed(1)} erfolglos ${y(24, 36, (s) => s.unsuccessful).toFixed(0)} umzug%/J ${(y(24, 36, (s) => s.movesInternal / s.households) * 1200).toFixed(1)} starts ${sum((s) => s.starts)} compl ${sum((s) => s.completions)} kostenStadt ${(sum((s) => s.costCity) / 1e6).toFixed(0)}M WG ${(sum((s) => s.costWohngeld) / 1e6).toFixed(0)}M sav/M ${(y(24, 36, (s) => s.savings) / 1e6).toFixed(2)}M bNeu ${y(24, 36, (s) => s.burdenNewQ[1]).toFixed(2)} bBest ${y(24, 36, (s) => s.burdenQ[1]).toFixed(2)}`);
  }
}, 300000);
