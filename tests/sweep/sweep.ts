// Sensitivitätsprüfung: jede Einstellung einzeln (oder in kleinen Gruppen) verändern und Kennzahlen vergleichen.
// Läuft nur mit SWEEP=1 (dauert einige Minuten): SWEEP=1 npx vitest run tests/sweep
import { Engine, Frame, FromEngine } from '../../src/sim/engine';
import { MonthStats } from '../../src/sim/model';
import { DEFAULTS, Settings } from '../../src/sim/params';

export const SEED = 20261220;
export const MONTHS = Number(process.env.SWEEP_MONTHS ?? 120);
const clone = (s: Settings): Settings => JSON.parse(JSON.stringify(s));

export const VARIANTS: [string, (s: Settings) => void][] = [
  ['basis', () => {}],
  ['zuzug 0', (s) => { s.zuzug = 0; }], ['zuzug 1', (s) => { s.zuzug = 1; }], ['zuzug 4', (s) => { s.zuzug = 4; }], ['zuzug 6', (s) => { s.zuzug = 6; }],
  ['einkommen 0', (s) => { s.einkommen = 0; }], ['einkommen 1', (s) => { s.einkommen = 1; }], ['einkommen 4', (s) => { s.einkommen = 4; }], ['einkommen 6', (s) => { s.einkommen = 6; }], ['eink 0 ohneBremse', (s) => { s.einkommen = 0; s.bremse.on = false; }], ['eink 6 ohneBremse', (s) => { s.einkommen = 6; s.bremse.on = false; }],
  ['zins 0.5', (s) => { s.zins = 0.5; }], ['zins 1.5', (s) => { s.zins = 1.5; }], ['zins 5', (s) => { s.zins = 5; }], ['zins 7', (s) => { s.zins = 7; }],
  ['baukosten 2500', (s) => { s.baukosten = 2500; }], ['baukosten 3200', (s) => { s.baukosten = 3200; }], ['baukosten 5000', (s) => { s.baukosten = 5000; }], ['baukosten 6000', (s) => { s.baukosten = 6000; }],
  ['boden 200', (s) => { s.boden = 200; }], ['boden 400', (s) => { s.boden = 400; }], ['boden 1500', (s) => { s.boden = 1500; }], ['boden 2500', (s) => { s.boden = 2500; }],
  ['genehmigung 3', (s) => { s.genehmigung = 3; }], ['genehmigung 6', (s) => { s.genehmigung = 6; }], ['genehmigung 24', (s) => { s.genehmigung = 24; }], ['genehmigung 36', (s) => { s.genehmigung = 36; }],
  ['beschleunigen', (s) => { s.beschleunigen = true; }],
  ['bremse aus', (s) => { s.bremse.on = false; }], ['bremse 0%', (s) => { s.bremse.pct = 0; }], ['bremse 30%', (s) => { s.bremse.pct = 30; }],
  ['einhaltung 0', (s) => { s.bremse.compliance = 0; }], ['einhaltung 100', (s) => { s.bremse.compliance = 100; }],
  ['deckel 7', (s) => { s.deckel.on = true; s.deckel.cap = 7; }], ['deckel 9.5', (s) => { s.deckel.on = true; }], ['deckel 12', (s) => { s.deckel.on = true; s.deckel.cap = 12; }],
  ['deckel absenk', (s) => { s.deckel.on = true; s.deckel.absenkung = true; }],
  ['deckel verkauf0', (s) => { s.deckel.on = true; s.deckel.verkauf = 0; }], ['deckel verkauf40', (s) => { s.deckel.on = true; s.deckel.verkauf = 40; }],
  ['deckel hand0', (s) => { s.deckel.on = true; s.deckel.inserate = 0; }], ['deckel hand60', (s) => { s.deckel.on = true; s.deckel.inserate = 60; }],
  ['deckel instand aus', (s) => { s.deckel.on = true; s.deckel.instandhaltung = false; }],
  ['verges', (s) => { s.vergesellschaftung.on = true; }], ['verges 500', (s) => { s.vergesellschaftung.on = true; s.vergesellschaftung.schwelle = 500; }],
  ['verges 10000', (s) => { s.vergesellschaftung.on = true; s.vergesellschaftung.schwelle = 10000; }], ['verges 20000', (s) => { s.vergesellschaftung.on = true; s.vergesellschaftung.schwelle = 20000; }],
  ['verges ent10', (s) => { s.vergesellschaftung.on = true; s.vergesellschaftung.entschaedigung = 10; }], ['verges ent100', (s) => { s.vergesellschaftung.on = true; s.vergesellschaftung.entschaedigung = 100; }],
  ['verges barzahlung', (s) => { s.vergesellschaftung.on = true; s.vergesellschaftung.kredit = false; }],
  ['förder aus', (s) => { s.foerderung.on = false; }], ['förder 0', (s) => { s.foerderung.zuschuss = 0; }], ['förder 60k', (s) => { s.foerderung.zuschuss = 60000; }], ['förder 300k', (s) => { s.foerderung.zuschuss = 300000; }],
  ['bindung 15', (s) => { s.foerderung.bindung = 15; }], ['bindung 40', (s) => { s.foerderung.bindung = 40; }],
  ['bauland keins', (s) => { s.bauland = []; }], ['bauland alles', (s) => { s.bauland = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]; }], ['bauland +höfe', (s) => { s.bauland = [0, 2, 4, 11, 12]; }],
  ['wohngeld aus', (s) => { s.wohngeld.on = false; }], ['wohngeld 20', (s) => { s.wohngeld.grenze = 20; }], ['wohngeld 45', (s) => { s.wohngeld.grenze = 45; }],
];

export function run(patch: (s: Settings) => void, months = MONTHS): MonthStats[] {
  const set = clone(DEFAULTS); patch(set);
  const frames: Frame[] = [];
  const e = new Engine((m: FromEngine) => { if (m.type === 'frames') for (const f of m.frames) frames[f.t] = f; });
  e.handle({ type: 'init', seed: SEED, settings: set });
  e.handle({ type: 'advance', upTo: months });
  return frames.map((f) => f.stats);
}

export function summary(a: MonthStats[]) {
  const n = a.length, last = a[n - 1];
  const mean = (f: (s: MonthStats) => number, from = 0) => a.slice(from).reduce((x, s) => x + f(s), 0) / (n - from);
  const sum = (f: (s: MonthStats) => number) => a.reduce((x, s) => x + f(s), 0);
  return {
    angebot: mean((s) => s.offer, n - 24), bestand: last.stock, neuvertr: mean((s) => s.newContracts, n - 24),
    starts: sum((s) => s.starts), fertig: sum((s) => s.completions), imBau: last.underConstruction, sozial: last.socialUnits,
    erfolglos: mean((s) => s.unsuccessful, 12), abwand: sum((s) => s.leftCity), leer: mean((s) => s.vacancy, 12) * 100,
    belQ1: last.burdenQ[0] * 100, belNeuQ1: last.burdenNewQ[0] * 100, inserate: sum((s) => s.listings), entzogen: sum((s) => s.withdrawn),
    haushalte: last.households, stadtMio: sum((s) => s.costCity) / 1e6, wgMio: sum((s) => s.costWohngeld) / 1e6, wgHH: last.wohngeldHH,
    bewerber: mean((s) => s.appsPerListing, n - 24), markt: last.market, kauf: sum((s) => s.bought), stockSoz: mean((s) => s.costFoerderung, 0) * n / 1e6,
  };
}
export const COLS = ['angebot', 'bestand', 'neuvertr', 'starts', 'fertig', 'imBau', 'sozial', 'erfolglos', 'abwand', 'leer', 'belQ1', 'belNeuQ1', 'inserate', 'entzogen', 'haushalte', 'stadtMio', 'wgMio', 'wgHH', 'bewerber'] as const;
