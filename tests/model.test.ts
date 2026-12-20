// Richtungstests: prüfen qualitative Zusammenhänge, keine exakten Zahlen.
import { beforeAll, describe, expect, test } from 'vitest';
import { generateCity } from '../src/city/generate';
import { City } from '../src/city/types';
import { DS, Model, MonthStats, scaleCounts } from '../src/sim/model';
import { DEFAULTS, Settings } from '../src/sim/params';

let city: City;
let base: Model;
beforeAll(() => { city = generateCity(1); base = new Model(city); });

const S = (patch: Partial<Settings> = {}): Settings => ({ ...JSON.parse(JSON.stringify(DEFAULTS)), ...patch });
function run(set: Settings, months: number): { m: Model; stats: MonthStats[] } {
  const m = new Model(city);
  m.restore(base.snapshot());
  const stats: MonthStats[] = [];
  for (let k = 0; k < months; k++) stats.push(scaleCounts(m.step(set)));
  return { m, stats };
}
const mean = (a: MonthStats[], f: (s: MonthStats) => number) => a.reduce((x, s) => x + f(s), 0) / a.length;
const sum = (a: MonthStats[], f: (s: MonthStats) => number) => a.reduce((x, s) => x + f(s), 0);
const units = (m: Model) => { let n = 0; for (let d = 0; d < m.s.dStatus.length; d++) if (m.s.dStatus[d] !== DS.PLANNED) n++; return n; };

describe('Modell (Richtungstests)', () => {
  test('ist deterministisch', () => {
    const a = run(S(), 24).stats, b = run(S(), 24).stats;
    expect(a.map((s) => [s.offer, s.stock, s.moves])).toEqual(b.map((s) => [s.offer, s.stock, s.moves]));
  }, 60000);

  test('Angebotsmieten liegen über Bestandsmieten', () => {
    const { stats } = run(S({ bremse: { ...DEFAULTS.bremse, on: false } }), 36);
    expect(mean(stats.slice(-12), (s) => s.offer)).toBeGreaterThan(mean(stats.slice(-12), (s) => s.stock));
  }, 60000);

  test('mehr Zuzug führt zu höherer Angebotsmiete', () => {
    const lo = run(S({ zuzug: 1.0 }), 48).stats, hi = run(S({ zuzug: 4.5 }), 48).stats;
    expect(mean(hi.slice(-12), (s) => s.offer)).toBeGreaterThan(mean(lo.slice(-12), (s) => s.offer));
    expect(mean(hi.slice(-12), (s) => s.unsuccessful)).toBeGreaterThan(mean(lo.slice(-12), (s) => s.unsuccessful));
  }, 90000);

  test('Neubau reagiert verzögert: Fertigstellungen frühestens nach Genehmigung + Bauzeit', () => {
    const { stats } = run(S({ bauland: [0, 1, 2, 3, 4, 5, 6, 7] }), 48);
    expect(sum(stats.slice(0, 30), (s) => s.completions)).toBe(0);
  }, 60000);

  test('Mietendeckel: niedrigere Bestandsmiete, weniger Inserate, mehr erfolglos Suchende', () => {
    const off = run(S(), 36).stats;
    const on = run(S({ deckel: { on: true, cap: 9.5, absenkung: true, verkauf: 10, inserate: 30, instandhaltung: true } }), 36).stats;
    const last = (a: MonthStats[]) => a.slice(-12);
    expect(mean(last(on), (s) => s.stock)).toBeLessThan(mean(last(off), (s) => s.stock));
    expect(mean(last(on), (s) => s.listings)).toBeLessThan(mean(last(off), (s) => s.listings));
    expect(mean(last(on), (s) => s.unsuccessful)).toBeGreaterThan(mean(last(off), (s) => s.unsuccessful));
    expect(mean(last(on), (s) => s.savings)).toBeGreaterThan(0);
  }, 90000);

  // Neubau ist ausgenommen; über das etwas niedrigere Mietniveau sinkt der Anreiz leicht, aber nicht stark
  test('Mietpreisbremse senkt die Angebotsmiete, ohne den Neubau stark zu bremsen', () => {
    const noB = run(S({ bremse: { on: false, pct: 10, compliance: 70 }, bauland: [0, 1, 2, 3, 4, 5, 6, 7] }), 60).stats;
    const B = run(S({ bremse: { on: true, pct: 10, compliance: 70 }, bauland: [0, 1, 2, 3, 4, 5, 6, 7] }), 60).stats;
    expect(mean(B.slice(-24), (s) => s.offer)).toBeLessThan(mean(noB.slice(-24), (s) => s.offer));
    expect(sum(B, (s) => s.starts)).toBeGreaterThanOrEqual(sum(noB, (s) => s.starts) * 0.85);
  }, 90000);

  test('Vergesellschaftung: gleiche Zahl an Wohnungen, Kosten > 0', () => {
    const off = run(S(), 24), on = run(S({ vergesellschaftung: { on: true, schwelle: 3000, entschaedigung: 40, kredit: true } }), 24);
    expect(units(on.m)).toBe(units(off.m));
    expect(sum(on.stats, (s) => s.costCity)).toBeGreaterThan(0);
    expect(sum(off.stats, (s) => s.costEntschaedigung)).toBe(0);
  }, 90000);

  test('Bauland + Förderung führt nach einer Verzögerung zu mehr Fertigstellungen', () => {
    const none = run(S({ bauland: [], foerderung: { on: false, zuschuss: 0, bindung: 25 } }), 72).stats;
    const plus = run(S({ bauland: [0, 1, 2, 3, 4, 5, 6, 7], foerderung: { on: true, zuschuss: 200000, bindung: 30 } }), 72).stats;
    // ohne Bauland bleiben nur die Baulücken: wenig, aber nicht null
    expect(sum(none.slice(0, 30), (s) => s.completions)).toBe(0); // Genehmigung + 24 Monate Bau: vorher nichts fertig
    expect(sum(plus, (s) => s.completions)).toBeGreaterThan(sum(none, (s) => s.completions) * 2);
  }, 90000);

  test('Lock-in: bei steigendem Mietabstand ziehen weniger Bestandsmieter um', () => {
    const calm = run(S({ zuzug: 1.0 }), 60).stats, tight = run(S({ zuzug: 4.5 }), 60).stats;
    const gap = (a: MonthStats[]) => mean(a.slice(-24), (s) => s.offer / s.stock);
    const moveRate = (a: MonthStats[]) => mean(a.slice(-24), (s) => s.movesInternal / s.households);
    expect(gap(tight)).toBeGreaterThan(gap(calm));
    expect(moveRate(tight)).toBeLessThan(moveRate(calm));
  }, 90000);
});
