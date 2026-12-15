// Szenarien über die Engine (wie in der App): Richtung der Wirkung prüfen.
import { beforeAll, describe, expect, test } from 'vitest';
import { Engine, Frame, FromEngine } from '../src/sim/engine';
import { MonthStats } from '../src/sim/model';
import { SCENARIOS } from '../src/sim/params';

const SEED = 20261220, MONTHS = 96;
const res: Record<string, MonthStats[]> = {};

function runScenario(id: string): MonthStats[] {
  const sc = SCENARIOS.find((s) => s.id === id)!;
  const frames: Frame[] = [];
  const e = new Engine((m: FromEngine) => { if (m.type === 'frames') for (const f of m.frames) frames[f.t] = f; });
  e.handle({ type: 'init', seed: SEED, settings: sc.settings });
  let cur = sc.settings;
  for (const ev of sc.events ?? []) { cur = { ...JSON.parse(JSON.stringify(cur)), ...ev.patch }; e.handle({ type: 'settings', from: ev.month, settings: cur }); }
  e.handle({ type: 'advance', upTo: MONTHS });
  return frames.map((f) => f.stats);
}
const sum = (a: MonthStats[], f: (s: MonthStats) => number, from = 0, to = a.length) => a.slice(from, to).reduce((x, s) => x + f(s), 0);
const mean = (a: MonthStats[], f: (s: MonthStats) => number, from = 0, to = a.length) => sum(a, f, from, to) / (to - from);

describe('Szenarien', () => {
  beforeAll(() => {
    for (const s of SCENARIOS) res[s.id] = runScenario(s.id);
    const row = (id: string) => {
      const a = res[id];
      return [id.padEnd(10), mean(a, (s) => s.offer, 12).toFixed(2), mean(a, (s) => s.stock, 12).toFixed(2), sum(a, (s) => s.listings).toFixed(0),
        sum(a, (s) => s.starts).toFixed(0), sum(a, (s) => s.completions).toFixed(0), mean(a, (s) => s.unsuccessful, 12).toFixed(0),
        (sum(a, (s) => s.costCity) / 1e6).toFixed(1), (sum(a, (s) => s.costWohngeld) / 1e6).toFixed(1)].join('  ');
    };
    console.log('id          Angebot Bestand Inserate Starts Fertig Erfolglos StadtMio WGMio\n' + SCENARIOS.map((s) => row(s.id)).join('\n'));
  }, 300000);

  test('Mietendeckel senkt Angebotsmieten und verknappt Inserate', () => {
    expect(mean(res.deckel, (s) => s.offer, 12)).toBeLessThan(mean(res.basis, (s) => s.offer, 12));
    expect(sum(res.deckel, (s) => s.listings)).toBeLessThan(sum(res.basis, (s) => s.listings));
  });
  test('Bauoffensive bringt mehr Fertigstellungen', () => {
    expect(sum(res.bau, (s) => s.completions)).toBeGreaterThan(sum(res.basis, (s) => s.completions));
  });
  test('Zinswende: weniger Baubeginne nach dem Anstieg als im ersten Jahr', () => {
    const before = sum(res.zinswende, (s) => s.starts, 0, 12), after = sum(res.zinswende, (s) => s.starts, 24, 36);
    expect(before).toBeGreaterThanOrEqual(sum(res.basis, (s) => s.starts, 0, 12));
    expect(after).toBeLessThanOrEqual(before);
  });
});
