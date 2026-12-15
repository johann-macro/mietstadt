import { Frame } from '../sim/engine';
import { MonthStats } from '../sim/model';
import { CitySim } from './store';

export const curFrame = (c: CitySim): Frame | null => c.frames[Math.min(c.view, c.frames.length - 1)] ?? null;

// Summe der letzten 12 Monate (bis einschließlich angezeigtem Monat)
export function last12(c: CitySim, f: (s: MonthStats) => number) {
  let s = 0;
  for (let t = Math.max(0, c.view - 11); t <= c.view && t < c.frames.length; t++) s += f(c.frames[t].stats);
  return s;
}
export function cumulative(c: CitySim, f: (s: MonthStats) => number) {
  let s = 0;
  for (let t = 0; t <= c.view && t < c.frames.length; t++) s += f(c.frames[t].stats);
  return s;
}

export interface Kpis {
  offer: number; stock: number; unsuccessful: number; completions12: number; vacancy: number; costYear: number; costYearBL: number;
  apps: number; listings12: number; moves12: number; households: number;
}
export function kpis(c: CitySim): Kpis | null {
  const f = curFrame(c);
  if (!f) return null;
  const s = f.stats;
  return {
    offer: s.offer, stock: s.stock, unsuccessful: s.unsuccessful, vacancy: s.vacancy,
    completions12: last12(c, (x) => x.completions),
    costYear: last12(c, (x) => x.costCity), costYearBL: last12(c, (x) => x.costWohngeld),
    apps: s.appsPerListing, listings12: last12(c, (x) => x.listings), moves12: last12(c, (x) => x.movesInternal), households: s.households,
  };
}
