// Agentenbasiertes Wohnungsmarktmodell. Siehe MODEL.md für alle Regeln.
// Alle Zustände liegen in typisierten Arrays, damit Schnappschüsse billig sind.
import { BType, City, Owner, isKonzern, isResidential } from '../city/types';
import { Rng, rng } from '../city/rng';
import { DEFAULTS, K, Settings } from './params';
import { PERSONAS, PersonaEntry } from './personas';

// --- Haushaltstypen ---
export enum HT { Student = 0, Single = 1, PaarOK = 2, Allein = 3, PaarMK = 4, Rentner = 5 }
export const HT_NAMES = ['Student/Azubi', 'Alleinlebend', 'Paar ohne Kind', 'Alleinerziehend', 'Paar mit Kind(ern)', 'Rentner'];
// Median Haushaltsnetto/Monat: Destatis EU-SILC 2025 [Q]; Student/Azubi und Rentner [A]
export const MEDIAN = [1100, 1958, 4000, 2872, 5502, 2000];
const SIGMA = 0.45;
const SECURITY = [0.3, 0.8, 0.9, 0.6, 0.85, 0.9];
const ZUZUG_MIX = [0.3, 0.3, 0.18, 0.05, 0.1, 0.07];

export const desiredSize = (t: HT, persons: number) => {
  switch (t) {
    case HT.Student: return 30;
    case HT.Single: return 50;
    case HT.PaarOK: return 70;
    case HT.Allein: return 45 + 15 * persons;
    case HT.PaarMK: return 55 + 15 * persons;
    default: return persons > 1 ? 65 : 55;
  }
};
// Einkommensgrenze für Wohnberechtigungsschein und Wohngeld [A]
export const wbsLimit = (persons: number) => 1600 + 600 * (persons - 1);

// --- Wohnungsstatus ---
export const enum DS { OCC = 0, LISTED = 1, OFF = 2, PLANNED = 3, OWNER = 4 }
// --- Gebäudestatus (Neubau) ---
export const enum BS { EXIST = 0, PLANNED = 1, PERMIT = 2, BUILD = 3, DONE = 4 }

export const BFIELDS = ['rent', 'burden', 'vacancy', 'listed', 'apps', 'income', 'social', 'owner', 'state', 'progress', 'occupied', 'units'] as const;
export const BF = Object.fromEntries(BFIELDS.map((k, i) => [k, i])) as Record<(typeof BFIELDS)[number], number>;
export const NBF = BFIELDS.length;
export const BINS = 56; // Histogramm 2 … 30 €/m² in 0,5er-Schritten
export const BIN0 = 2, BINW = 0.5;

export interface MonthStats {
  t: number;
  offer: number; // Ø Angebotsmiete €/m² (inserierte Wohnungen)
  stock: number; // Ø Bestandsmiete €/m²
  newContracts: number; // Ø Miete neu abgeschlossener Verträge
  market: number; // Marktniveau
  households: number;
  persons: number;
  searching: number;
  unsuccessful: number; // suchen seit ≥ 3 Monaten erfolglos
  failedThisMonth: number;
  leftCity: number; // Abwanderung wegen Wohnungsmangel (Monat)
  gaveUp: number; // Umzugswunsch aufgegeben (Monat)
  listings: number; // neue Inserate in diesem Monat
  openListings: number; // alle offenen Inserate
  appsPerListing: number;
  moves: number; // Umzüge innerhalb der Stadt + Einzüge
  movesInternal: number;
  vacancy: number; // Anteil leer/inseriert am Mietbestand
  permits: number; // Wohnungen (simuliert)
  starts: number;
  completions: number;
  underConstruction: number;
  rentedUnits: number;
  socialUnits: number;
  withdrawn: number; // vom Mietmarkt genommen (Verkauf an Selbstnutzer)
  costCity: number; // € (echt) in diesem Monat
  costFoerderung: number;
  costEntschaedigung: number;
  costZinsen: number;
  costWohngeld: number;
  wohngeldHH: number;
  savings: number; // € (echt) Monatsersparnis der Bestandsmieter ggü. Schattenmiete
  savingsHH: number;
  burdenQ: number[]; // Ø Mietbelastung nach Einkommensfünftel (Bestand)
  burdenNewQ: number[]; // Ø Mietbelastung bei Neuvermietung nach Fünftel (gleitend)
  burdenT: number[]; // nach Haushaltstyp
  savingsQ: number[]; // Ersparnis € (echt)/Monat je Fünftel
  failedQ: number[]; // erfolglos Suchende je Fünftel
  failedT: number[];
  winnersQ: number[]; // Neuvermietungen je Fünftel
  incomeQ: number[]; // Fünftelgrenzen
  demand: number[]; // Zahlungsbereitschaft der Suchenden (Histogramm)
  supply: number[]; // Angebotsmieten der Inserate
  supplyMarket: number[]; // Marktmieten derselben Inserate ohne Eingriffe
  cap: number; // Deckel €/m² (0 = aus)
  vergleich: number; // Ø Vergleichsmiete
  lockedIn: number; // Haushalte mit Umzugswunsch, die bleiben
  debt: number;
  bought: number; // Mieterhaushalte, die Eigentum gekauft haben (Monat)
}


export interface SimState {
  t: number;
  seed: number;
  // Gebäude
  bOwner: Uint8Array; bOrigOwner: Uint8Array; bCond: Float32Array; bState: Uint8Array;
  bPermit: Int32Array; bDone: Int32Array; bStart: Int32Array; bSubs: Uint8Array; bYear: Int32Array;
  // Wohnungen
  dB: Int32Array; dSize: Float32Array; dRent: Float32Array; dShadow: Float32Array; dPrev: Float32Array;
  dStart: Int32Array; dLast: Int32Array; dCapBase: Float32Array; dCapMonth: Int32Array; dCapBaseS: Float32Array;
  dSocial: Int32Array; dStatus: Uint8Array; dTenant: Int32Array; dAsk: Float32Array; dAskM: Float32Array;
  dListed: Int32Array; dApps: Uint16Array; dAppsPrev: Uint16Array; dOffMkt: Uint8Array; dCell: Uint8Array; dTypeF: Float32Array; dSizeF: Float32Array;
  // Haushalte
  hAlive: Uint8Array; hType: Uint8Array; hPersons: Uint8Array; hIncome: Float32Array; hMaxB: Float32Array;
  hHome: Int32Array; hWant: Uint8Array; hSearch: Int16Array; hWG: Float32Array; hNew: Uint8Array;
  hN: number; // genutzte Slots
  free: number[];
  // Markt
  M: number; Mhist: number[]; appsSmooth: number;
  Mseg: number[]; MhistSeg: number[][]; appsSeg: number[]; vergl: Float32Array; verglAll: Float32Array;
  carry: number; debt: number; socialized: boolean; deckelOn: boolean;
  newBurdenQ: number[];
  personas: number[]; // Haushalts-IDs der Begleitfiguren
  cumLeft: number; cumCompl: number;
  incIdx: number; // Einkommensniveau relativ zum Start
}

// --- Hilfen ---
const lageF = (l: number) => 0.65 + 0.7 * l;
const condF = (c: number) => 0.85 + 0.3 * c;
const sizeFactor = (s: number) => (s < 40 ? 1.12 : s < 60 ? 1.04 : s < 90 ? 1 : 0.95);
const typeFactor = (t: BType) => (t === BType.EFH ? 1.05 : t === BType.Altbau ? 1.05 : t === BType.Platte ? 0.9 : t === BType.Sozial ? 0.92 : 1);
const SIZE_RANGE: Record<number, [number, number]> = {
  [BType.EFH]: [105, 140], [BType.Altbau]: [50, 110], [BType.Nachkrieg]: [42, 75], [BType.Platte]: [42, 82],
  [BType.NeubauMFH]: [45, 100], [BType.Hochhaus]: [38, 90], [BType.Sozial]: [42, 88],
};
const triangular = (r: Rng, a: number, c: number, b: number) => {
  const u = r(), f = (c - a) / (b - a);
  return u < f ? a + Math.sqrt(u * (b - a) * (c - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - c));
};
const lognormal = (r: Rng, median: number) => median * Math.exp(SIGMA * r.normal());
export const yearOf = (t: number) => K.START_YEAR + Math.floor(t / 12);

export class Model {
  city: City;
  s: SimState;
  settings: Settings = DEFAULTS;
  private prevSettings: Settings = DEFAULTS;
  // Abgeleitete, feste Gebäudedaten
  private bUnits: Int32Array[] = [];
  private lotsOf = new Map<number, City['buildings']>(); // mögliche Neubauten je Fläche
  private lastStats: MonthStats | null = null;

  constructor(city: City, seed = city.seed, snap?: SimState) {
    this.city = city;
    if (snap) { this.s = null as unknown as SimState; this.restore(snap); this.indexBuildings(); return; }
    this.s = this.init(seed);
    this.indexBuildings();
    this.burnIn();
  }

  // ---------- Initialisierung ----------
  private init(seed: number): SimState {
    const c = this.city;
    const B = c.buildings.length;
    let DN = 0;
    for (const b of c.buildings) if (isResidential(b.type)) DN += b.units;
    const HCAP = Math.ceil(DN * 1.8);
    const s: SimState = {
      t: -24, seed,
      bOwner: new Uint8Array(B), bOrigOwner: new Uint8Array(B), bCond: new Float32Array(B), bState: new Uint8Array(B),
      bPermit: new Int32Array(B), bDone: new Int32Array(B), bStart: new Int32Array(B), bSubs: new Uint8Array(B), bYear: new Int32Array(B),
      dB: new Int32Array(DN), dSize: new Float32Array(DN), dRent: new Float32Array(DN), dShadow: new Float32Array(DN), dPrev: new Float32Array(DN),
      dStart: new Int32Array(DN), dLast: new Int32Array(DN), dCapBase: new Float32Array(DN), dCapMonth: new Int32Array(DN), dCapBaseS: new Float32Array(DN),
      dSocial: new Int32Array(DN), dStatus: new Uint8Array(DN), dTenant: new Int32Array(DN).fill(-1), dAsk: new Float32Array(DN), dAskM: new Float32Array(DN),
      dListed: new Int32Array(DN), dApps: new Uint16Array(DN), dAppsPrev: new Uint16Array(DN), dOffMkt: new Uint8Array(DN), dCell: new Uint8Array(DN), dTypeF: new Float32Array(DN), dSizeF: new Float32Array(DN),
      hAlive: new Uint8Array(HCAP), hType: new Uint8Array(HCAP), hPersons: new Uint8Array(HCAP), hIncome: new Float32Array(HCAP), hMaxB: new Float32Array(HCAP),
      hHome: new Int32Array(HCAP).fill(-1), hWant: new Uint8Array(HCAP), hSearch: new Int16Array(HCAP), hWG: new Float32Array(HCAP), hNew: new Uint8Array(HCAP),
      hN: 0, free: [],
      M: 1, Mhist: [], appsSmooth: K.NORMAL_APPLICANTS,
      Mseg: [1, 1, 1, 1, 1, 1], MhistSeg: [[], [], [], [], [], []], appsSeg: new Array(6).fill(K.NORMAL_APPLICANTS), vergl: new Float32Array(36), verglAll: new Float32Array(3),
      carry: 0, debt: 0, socialized: false, deckelOn: false, newBurdenQ: [0.3, 0.3, 0.3, 0.3, 0.3],
      personas: [], cumLeft: 0, cumCompl: 0, incIdx: 1,
    };
    // Marktgeschichte: früherer Anstieg von 3 % p. a. (für Investorenerwartungen)
    for (let m = -60; m < 0; m++) { const v = Math.pow(1 + K.PAST_GROWTH, m / 12); s.Mhist.push(v); for (const a of s.MhistSeg) a.push(v); }

    const r = rng(seed, 'init');
    let d = 0;
    for (const b of c.buildings) {
      s.bOwner[b.id] = b.owner; s.bOrigOwner[b.id] = b.owner; s.bCond[b.id] = b.condition; s.bYear[b.id] = b.year;
      s.bState[b.id] = b.planned ? BS.PLANNED : BS.EXIST;
      if (!isResidential(b.type)) continue;
      const [lo, hi] = SIZE_RANGE[b.type];
      for (let k = 0; k < b.units; k++, d++) {
        s.dB[d] = b.id;
        const size = Math.round(lo + (hi - lo) * Math.pow(r(), 1.2));
        s.dSize[d] = size;
        s.dSizeF[d] = sizeFactor(size);
        s.dTypeF[d] = typeFactor(b.type);
        const ageCls = b.planned || b.year >= 2014 ? 3 : b.year < 1919 ? 0 : b.year < 1970 ? 1 : 2;
        const lageCls = b.lage < 0.4 ? 0 : b.lage < 0.65 ? 1 : 2;
        const sizeCls = size < 50 ? 0 : size < 80 ? 1 : 2;
        s.dCell[d] = lageCls * 12 + ageCls * 3 + sizeCls;
        if (b.planned) { s.dStatus[d] = DS.PLANNED; continue; }
        if (b.owner === Owner.Selbstnutzer) { s.dStatus[d] = DS.OWNER; continue; }
        s.dSocial[d] = b.socialUntil;
        // Vorgeschichte: Vertragsbeginn, Miete bei Einzug, Erhöhungen seither
        const start = -Math.min(360, Math.floor(-Math.log(Math.max(1e-6, r())) * 110));
        const q = this.qual(s, d);
        let rent = K.BASE_RENT * q * Math.pow(1 + K.PAST_GROWTH, start / 12) * (0.95 + r() * 0.1);
        const years = -start / 12;
        const rate = isKonzern(b.owner) ? 0.019 : b.owner === Owner.Klein ? 0.009 : b.owner === Owner.Stadt ? 0.012 : 0.01;
        rent = Math.min(rent * Math.pow(1 + rate, years), K.BASE_RENT * q * 0.97);
        if (b.socialUntil > 0) rent = K.SOCIAL_RENT * (0.95 + r() * 0.1);
        s.dRent[d] = rent; s.dShadow[d] = rent; s.dPrev[d] = rent;
        s.dStart[d] = start - 24; // Zeit relativ zum Start der Einlaufphase
        s.dLast[d] = Math.max(start, -Math.floor(r() * 15)) - 24;
        s.dCapBase[d] = rent / (1 + r() * 0.06); s.dCapBaseS[d] = s.dCapBase[d];
        s.dCapMonth[d] = -Math.floor(r() * 36) - 24;
        if (r() < K.VACANCY0) {
          s.dStatus[d] = DS.LISTED; s.dListed[d] = -24;
          continue;
        }
        s.dStatus[d] = DS.OCC;
        // Haushalt passend zur Wohnungsgröße
        const h = this.newHousehold(s, r, this.typeForSize(r, size));
        const pay = rent * size;
        for (let tries = 0; tries < 10 && pay > s.hMaxB[h] * s.hIncome[h]; tries++) s.hIncome[h] = lognormal(r, MEDIAN[s.hType[h]]);
        if (pay > s.hMaxB[h] * s.hIncome[h]) s.hIncome[h] = (pay / s.hMaxB[h]) * (1 + r() * 0.15);
        s.hHome[h] = d; s.dTenant[d] = h;
      }
    }
    // Startnachfrage: einige Haushalte suchen bereits (Neuankömmlinge)
    const n0 = Math.round(s.hN * 0.01);
    for (let k = 0; k < n0; k++) {
      const h = this.newHousehold(s, r, this.pickMix(r));
      s.hWant[h] = 2;
    }
    for (let k = 0; k < 36; k++) s.vergl[k] = 0;
    return s;
  }

  private indexBuildings() {
    const c = this.city;
    this.bUnits = c.buildings.map(() => new Int32Array(0));
    const tmp: number[][] = c.buildings.map(() => []);
    for (let d = 0; d < this.s.dB.length; d++) tmp[this.s.dB[d]].push(d);
    this.bUnits = tmp.map((a) => Int32Array.from(a));
    this.lotsOf.clear();
    for (const b of c.buildings) if (b.planned && b.parcel !== undefined) {
      let l = this.lotsOf.get(b.parcel); if (!l) { l = []; this.lotsOf.set(b.parcel, l); } l.push(b);
    }
  }

  unitsOf(b: number) { return this.bUnits[b]; }

  private burnIn() {
    // 24 Monate Einlaufphase mit Ausgangseinstellungen, ohne Neubau; danach t = 0
    const base: Settings = { ...DEFAULTS, bauland: [] };
    this.settings = base; this.prevSettings = base;
    for (let k = 0; k < 24; k++) this.step(base, true);
    this.s.t = 0;
    this.s.Mhist = this.s.Mhist.slice(-60);
    this.s.MhistSeg = this.s.MhistSeg.map((a) => a.slice(-60));
    this.s.cumLeft = 0;
    this.setupPersonas();
  }

  // Begleitfiguren anlegen: suchende Haushalte neu, wohnende übernehmen eine passende Wohnung
  private setupPersonas() {
    const s = this.s, city = this.city;
    const r = rng(s.seed, 'personen');
    const used = new Set<number>();
    s.personas = PERSONAS.map((p) => {
      let h = -1;
      if (p.home) {
        const ok: number[] = [];
        for (let d = 0; d < s.dB.length; d++) {
          if (s.dStatus[d] !== DS.OCC || this.isSocial(d) || s.dTenant[d] < 0) continue;
          const b = city.buildings[s.dB[d]];
          if (!p.home.types.includes(b.type) || s.dSize[d] < p.home.size[0] || s.dSize[d] > p.home.size[1]) continue;
          if (p.home.owners && !p.home.owners.includes(s.bOwner[b.id])) continue;
          if (used.has(b.id)) continue;
          ok.push(d);
        }
        // bei Renate: der älteste Mietvertrag (niedrige Bestandsmiete)
        ok.sort((x, y) => (p.id === 'renate' ? s.dStart[x] - s.dStart[y] : 0));
        const d = p.id === 'renate' ? ok[0] : ok[Math.floor(r() * ok.length)];
        if (d !== undefined) { h = s.dTenant[d]; used.add(s.dB[d]); if (p.id === 'renate') s.dStart[d] = Math.min(s.dStart[d], -12 * 38); }
      }
      if (h < 0) h = this.newHousehold(s, r, p.type);
      s.hType[h] = p.type; s.hPersons[h] = p.persons; s.hIncome[h] = p.income; s.hMaxB[h] = p.maxBurden;
      s.hSearch[h] = 0; s.hNew[h] = 0;
      s.hWant[h] = p.start === 'sucht' ? 2 : p.start === 'wohnt-zu-eng' ? 1 : 0;
      return h;
    });
  }
  personaOf(h: number) { return this.s.personas.indexOf(h); }

  // Lage der Begleitfiguren in diesem Monat (für die Anzeige)
  personaNow: PersonaEntry[] = [];

  private typeForSize(r: Rng, size: number): HT {
    const w = size < 45 ? [0.35, 0.45, 0.1, 0, 0, 0.1]
      : size < 70 ? [0.05, 0.35, 0.3, 0.1, 0, 0.2]
        : size < 95 ? [0, 0.1, 0.35, 0.15, 0.25, 0.15]
          : [0, 0.02, 0.2, 0.1, 0.58, 0.1];
    let u = r();
    for (let i = 0; i < 6; i++) { u -= w[i]; if (u <= 0) return i; }
    return HT.Single;
  }
  private pickMix(r: Rng): HT {
    let u = r();
    for (let i = 0; i < 6; i++) { u -= ZUZUG_MIX[i]; if (u <= 0) return i; }
    return HT.Single;
  }

  private newHousehold(s: SimState, r: Rng, t: HT): number {
    let h: number;
    if (s.free.length) h = s.free.pop()!;
    else {
      if (s.hN >= s.hAlive.length) this.growHouseholds(s);
      h = s.hN++;
    }
    s.hAlive[h] = 1; s.hType[h] = t;
    s.hPersons[h] = t === HT.Student || t === HT.Single ? 1 : t === HT.PaarOK ? 2 : t === HT.Allein ? 2 + (r() < 0.4 ? 1 : 0) : t === HT.PaarMK ? 3 + (r() < 0.45 ? 1 : 0) + (r() < 0.12 ? 1 : 0) : r() < 0.45 ? 2 : 1;
    s.hIncome[h] = lognormal(r, MEDIAN[t]);
    s.hMaxB[h] = triangular(r, 0.25, 0.3, 0.45);
    s.hHome[h] = -1; s.hWant[h] = 0; s.hSearch[h] = 0; s.hWG[h] = 0; s.hNew[h] = 0;
    return h;
  }
  private growHouseholds(s: SimState) {
    const n = s.hAlive.length * 2;
    const g = <T extends Uint8Array | Float32Array | Int32Array | Int16Array>(a: T, fill?: number): T => {
      const b = new (a.constructor as any)(n) as T;
      if (fill !== undefined) b.fill(fill);
      b.set(a);
      return b;
    };
    s.hAlive = g(s.hAlive); s.hType = g(s.hType); s.hPersons = g(s.hPersons); s.hIncome = g(s.hIncome); s.hMaxB = g(s.hMaxB);
    s.hHome = g(s.hHome, -1); s.hWant = g(s.hWant); s.hSearch = g(s.hSearch); s.hWG = g(s.hWG); s.hNew = g(s.hNew);
  }
  private removeHousehold(s: SimState, h: number) {
    const d = s.hHome[h];
    if (d >= 0) this.vacate(s, d);
    s.hAlive[h] = 0; s.hHome[h] = -1; s.hWant[h] = 0;
    s.free.push(h);
  }

  // Hedonischer Faktor einer Wohnung (ohne Marktniveau)
  qual(s: SimState, d: number) {
    const b = this.city.buildings[s.dB[d]];
    const isNew = s.bState[b.id] !== BS.EXIST || b.year >= 2014;
    return lageF(b.lage) * condF(s.bCond[b.id]) * s.dSizeF[d] * s.dTypeF[d] * (isNew ? 1.12 : 1);
  }
  isNewBuild(d: number) {
    const b = this.city.buildings[this.s.dB[d]];
    return this.s.bState[b.id] !== BS.EXIST || b.year >= 2014;
  }
  // Teilmarkt: 3 Lageklassen × Bestand/Neubau
  seg(d: number) { return Math.floor(this.s.dCell[d] / 12) * 2 + (this.isNewBuild(d) ? 1 : 0); }
  marketRent(d: number) { return K.BASE_RENT * this.s.Mseg[this.seg(d)] * this.qual(this.s, d); }
  vergleich(d: number) {
    const v = this.s.vergl[this.s.dCell[d]];
    return v > 0 ? v : this.s.verglAll[Math.floor(this.s.dCell[d] / 12)];
  }
  isSocial(d: number) { return this.s.dSocial[d] > 0 && this.s.dSocial[d] >= yearOf(this.s.t); }
  private moderateOwner(o: number) { return o === Owner.Stadt || o === Owner.Genossenschaft; }

  // Angebotsmiete beim Inserieren (mit und ohne Eingriffe)
  private price(d: number, r: Rng): [number, number] {
    const s = this.s, set = this.settings;
    const b = s.dB[d];
    const market = this.marketRent(d);
    if (this.isSocial(d)) { const sr = this.isNewBuild(d) ? K.SOCIAL_RENT_NEW : K.SOCIAL_RENT; return [sr, sr]; }
    const vg = this.vergleich(d) || market;
    const owner = s.bOwner[b], orig = s.bOrigOwner[b];
    const shadow = this.moderateOwner(orig) ? Math.min(market, vg) : market;
    let ask = this.moderateOwner(owner) ? Math.min(market, vg) : market;
    const isNew = this.isNewBuild(d);
    if (set.bremse.on && !isNew) {
      const cap = Math.max(vg * (1 + set.bremse.pct / 100), s.dPrev[d]);
      if (r() < set.bremse.compliance / 100) ask = Math.min(ask, cap);
    }
    if (set.deckel.on && !isNew) ask = Math.min(ask, set.deckel.cap);
    return [ask, shadow];
  }

  private vacate(s: SimState, d: number) {
    const h = s.dTenant[d];
    if (h >= 0 && s.hHome[h] === d) s.hHome[h] = -1;
    s.dTenant[d] = -1;
    s.dPrev[d] = s.dRent[d];
    s.dStatus[d] = DS.LISTED;
    s.dListed[d] = s.t + 1; // wird ab dem nächsten Monat inseriert
    s.dAsk[d] = 0;
  }

  // ---------- Monatsschritt ----------
  step(set: Settings, burn = false): MonthStats {
    const s = this.s;
    this.settings = set;
    const t = s.t;
    const seed = s.seed;
    const R = (k: string) => rng(seed, `${t}:${k}`);
    const st: MonthStats = emptyStats(t);
    const city = this.city;

    // 0. Einmalige Wirkungen beim Einschalten von Instrumenten
    if (set.deckel.on && !s.deckelOn) {
      s.deckelOn = true;
      if (set.deckel.absenkung) {
        for (let d = 0; d < s.dB.length; d++) {
          if (s.dStatus[d] !== DS.OCC || this.isSocial(d) || this.isNewBuild(d)) continue;
          if (s.dRent[d] > set.deckel.cap * 1.2) s.dRent[d] = set.deckel.cap * 1.2;
        }
      }
    }
    if (!set.deckel.on) s.deckelOn = false;
    if (set.vergesellschaftung.on && !s.socialized && !burn) {
      s.socialized = true;
      const realUnits = new Map<number, number>();
      for (const b of city.buildings) if (b.units && s.bState[b.id] === BS.EXIST) realUnits.set(s.bOwner[b.id], (realUnits.get(s.bOwner[b.id]) ?? 0) + b.units * K.SCALE);
      let value = 0;
      for (const b of city.buildings) {
        const o = s.bOwner[b.id];
        if (!isKonzern(o) || (realUnits.get(o) ?? 0) <= set.vergesellschaftung.schwelle) continue;
        for (const d of this.bUnits[b.id]) {
          const rent = s.dStatus[d] === DS.OCC ? s.dRent[d] : this.marketRent(d);
          value += rent * s.dSize[d] * 12 * K.MULTIPLIER * K.SCALE;
        }
        s.bOwner[b.id] = Owner.Stadt;
      }
      const comp = value * set.vergesellschaftung.entschaedigung / 100;
      st.costEntschaedigung += comp;
      if (set.vergesellschaftung.kredit) s.debt += comp;
    }

    // 1. Vergleichsmiete (vereinfachter Mietspiegel, letzte 6 Jahre)
    {
      const sum = new Float64Array(36), cnt = new Float64Array(36), sA = new Float64Array(3), cA = new Float64Array(3);
      const win = K.VERGLEICH_YEARS * 12;
      for (let d = 0; d < s.dB.length; d++) {
        if (s.dStatus[d] !== DS.OCC || this.isSocial(d)) continue;
        if (t - s.dStart[d] > win && t - s.dLast[d] > win) continue;
        const c = s.dCell[d];
        sum[c] += s.dRent[d]; cnt[c]++;
        sA[(c / 12) | 0] += s.dRent[d]; cA[(c / 12) | 0]++;
      }
      for (let c = 0; c < 36; c++) s.vergl[c] = cnt[c] >= 5 ? sum[c] / cnt[c] : 0;
      for (let k = 0; k < 3; k++) s.verglAll[k] = cA[k] ? sA[k] / cA[k] : K.BASE_RENT;
    }

    // 2. Bevölkerung: Einkommen, Lebensereignisse, Wegzug
    const rE = R('ereignisse');
    const gInc = Math.pow(1 + set.einkommen / 100, 1 / 12);
    const nH = s.hN;
    let households = 0;
    for (let h = 0; h < nH; h++) {
      if (!s.hAlive[h]) continue;
      households++;
      const pi = this.personaOf(h);
      if (pi >= 0) { if (PERSONAS[pi].incomeGrows) s.hIncome[h] *= gInc; continue; }
      s.hIncome[h] *= gInc;
      const ty = s.hType[h] as HT;
      const u = rE();
      const exit = (ty === HT.Student ? 0.1 : K.WEGZUG) + (ty === HT.Rentner ? 0.03 : 0);
      if (u < exit / 12) { this.removeHousehold(s, h); continue; }
      const v = rE();
      if (ty === HT.Student && v < 0.12 / 12) {
        s.hType[h] = HT.Single; s.hIncome[h] = lognormal(rE, MEDIAN[HT.Single]);
        if (rE() < 0.5 && s.hHome[h] >= 0) s.hWant[h] = Math.max(s.hWant[h], 1);
      } else if (ty === HT.PaarOK && v < 0.04 / 12) {
        s.hType[h] = HT.PaarMK; s.hPersons[h] = 3;
      } else if ((ty === HT.PaarOK || ty === HT.PaarMK) && v < 0.06 / 12 && v >= 0.04 / 12) {
        // Trennung: ein neuer Haushalt sucht, der alte wird kleiner
        const n = this.newHousehold(s, rE, HT.Single); s.hWant[n] = 2;
        if (ty === HT.PaarOK) { s.hType[h] = HT.Single; s.hPersons[h] = 1; s.hIncome[h] *= 0.55; }
        else { s.hType[h] = HT.Allein; s.hPersons[h] = Math.max(2, s.hPersons[h] - 1); s.hIncome[h] *= 0.6; }
      } else if (ty === HT.PaarMK && s.hPersons[h] >= 3 && v >= 0.06 / 12 && v < 0.09 / 12) {
        const n = this.newHousehold(s, rE, rE() < 0.5 ? HT.Student : HT.Single); s.hWant[n] = 2;
        s.hPersons[h]--;
        if (s.hPersons[h] <= 2) s.hType[h] = HT.PaarOK;
      } else if (v >= 0.09 / 12 && v < 0.13 / 12 && s.hHome[h] >= 0) {
        s.hWant[h] = Math.max(s.hWant[h], 1); // Jobwechsel, anderer Wohnwunsch
      } else if (ty === HT.Rentner && v >= 0.13 / 12 && v < 0.16 / 12 && s.hHome[h] >= 0 && s.dSize[s.hHome[h]] > 1.4 * desiredSize(ty, s.hPersons[h])) {
        s.hWant[h] = Math.max(s.hWant[h], 1);
      }
    }
    // Eigentumsbildung: gut verdienende Mieterhaushalte kaufen eine Wohnung oder ein Haus und verlassen den Mietmarkt.
    // Niedriger Zins: mehr Käufe; hoher Zins: sie bleiben Mieter (wie nach der Zinswende 2022)
    s.incIdx *= gInc;
    {
      const rK = R('kauf');
      const rate = (K.KAUF_RATE * Math.exp(-K.KAUF_ELAST * (set.zins - 3))) / 12;
      for (let h = 0; h < s.hN; h++) {
        if (!s.hAlive[h] || this.personaOf(h) >= 0) continue;
        const ty = s.hType[h];
        if (ty !== HT.PaarOK && ty !== HT.PaarMK && ty !== HT.Single) continue;
        const d = s.hHome[h];
        if (d < 0 || this.isSocial(d) || s.hIncome[h] < 1.25 * MEDIAN[ty] * s.incIdx) continue;
        if (rK() < rate) { this.removeHousehold(s, h); st.bought++; }
      }
    }
    // Zuzug
    const rZ = R('zuzug');
    s.carry += households * set.zuzug / 100 / 12;
    while (s.carry >= 1) {
      s.carry -= 1;
      const h = this.newHousehold(s, rZ, this.pickMix(rZ));
      s.hWant[h] = 2; s.hNew[h] = 1; // Zugezogene kennen noch niemanden in der Stadt
    }

    // 3. Umzugswünsche durch Wohnsituation
    const rW = R('wunsch');
    const wgOn = set.wohngeld.on, g = set.wohngeld.grenze / 100;
    for (let h = 0; h < s.hN; h++) {
      if (!s.hAlive[h] || s.hHome[h] < 0) continue;
      const d = s.hHome[h];
      const pay = s.dRent[d] * s.dSize[d];
      const net = pay - s.hWG[h];
      if (net > (s.hMaxB[h] + 0.07) * s.hIncome[h]) { s.hWant[h] = 2; continue; }
      const des = desiredSize(s.hType[h], s.hPersons[h]);
      if (s.hWant[h] === 0 && s.dSize[d] < 0.7 * des && rW() < 0.1) s.hWant[h] = 1;
      // schlechter Zustand des Hauses (z. B. wenig Instandhaltung): manche wollen weg
      if (s.hWant[h] === 0 && s.bCond[s.dB[d]] < 0.45 && rW() < 0.015) s.hWant[h] = 1;
    }

    // 4. Inserate: Preise festlegen, Preisnachlässe
    const rP = R('preise');
    const listings: number[] = [];
    const fresh: number[] = []; // in diesem Monat neu inseriert
    const vacancyWithdraw = set.deckel.on ? set.deckel.verkauf / 100 : 0;
    for (let d = 0; d < s.dB.length; d++) {
      if (s.dStatus[d] !== DS.LISTED || s.dListed[d] > t) continue;
      if (s.dAsk[d] === 0) {
        // Mietendeckel: ein Teil der Vermieter verkauft frei werdende Wohnungen an Selbstnutzer
        const own = s.bOwner[s.dB[d]];
        if (vacancyWithdraw > 0 && !this.isNewBuild(d) && !this.isSocial(d) && (own === Owner.Klein || isKonzern(own)) && rP() < vacancyWithdraw) {
          s.dStatus[d] = DS.OFF; st.withdrawn++; continue;
        }
        const [ask, mk] = this.price(d, rP);
        s.dAsk[d] = ask; s.dAskM[d] = mk;
        // Mietendeckel: ein Teil der regulierten Wohnungen wird ohne öffentliches Inserat vermietet
        s.dOffMkt[d] = set.deckel.on && !this.isNewBuild(d) && !this.isSocial(d) && rP() < set.deckel.inserate / 100 ? 1 : 0;
        if (!s.dOffMkt[d]) { st.listings++; fresh.push(d); }
        s.dAppsPrev[d] = 0;
      } else if (s.dApps[d] === 0 && t - s.dListed[d] >= 1 && !this.isSocial(d)) {
        const mk = this.marketRent(d);
        s.dAsk[d] = Math.max(s.dAsk[d] * (1 - K.PRICE_CUT), Math.min(s.dAsk[d], mk * 0.75));
        s.dAskM[d] = Math.max(s.dAskM[d] * (1 - K.PRICE_CUT), mk * 0.75);
      }
      if (s.dAsk[d] > 0 && t > s.dListed[d]) s.dAppsPrev[d] = s.dApps[d];
      s.dApps[d] = 0;
      listings.push(d);
    }

    // 5. Suche, Bewerbung, Auswahl
    const rS = R('suche');
    const searchers: number[] = [];
    for (let h = 0; h < s.hN; h++) if (s.hAlive[h] && s.hWant[h] > 0) searchers.push(h);
    // Reihenfolge mischen (deterministisch)
    for (let i = searchers.length - 1; i > 0; i--) { const j = Math.floor(rS() * (i + 1)); const tmp = searchers[i]; searchers[i] = searchers[j]; searchers[j] = tmp; }
    const apps = new Map<number, number[]>();
    const pApplied: number[][] = s.personas.map(() => []);
    const L = listings.length;
    const demandHist = new Array(BINS).fill(0);
    for (const h of searchers) {
      const inc = s.hIncome[h];
      const ty = s.hType[h] as HT;
      const des = desiredSize(ty, s.hPersons[h]);
      const eligibleWG = wgOn && inc < wbsLimit(s.hPersons[h]);
      const budget = (eligibleWG ? Math.max(s.hMaxB[h], 2 * s.hMaxB[h] - g) : s.hMaxB[h]) * inc;
      const wbs = inc < wbsLimit(s.hPersons[h]);
      {
        const wtp = budget / des;
        const bi = Math.min(BINS - 1, Math.max(0, Math.floor((wtp - BIN0) / BINW)));
        demandHist[bi]++;
      }
      const cur = s.hHome[h];
      let curU = -Infinity;
      if (cur >= 0 && s.hWant[h] === 1) {
        const b = city.buildings[s.dB[cur]];
        curU = -Math.abs(Math.log(s.dSize[cur] / des)) + 0.8 * b.lage - K.LAMBDA * ((s.dRent[cur] * s.dSize[cur] - s.hWG[h]) / inc);
      }
      const cand: [number, number][] = [];
      const tries = Math.min(L, 60);
      for (let k = 0; k < tries; k++) {
        const d = L <= 60 ? listings[k] : listings[Math.floor(rS() * L)];
        const pay = s.dAsk[d] * s.dSize[d];
        if (pay > budget) continue;
        const size = s.dSize[d];
        if (size < 0.55 * des || size > 2.2 * des) continue;
        if (this.isSocial(d) && !wbs) continue;
        if (s.dOffMkt[d] && s.hNew[h]) continue; // ohne Kontakte in der Stadt nicht sichtbar
        const b = city.buildings[s.dB[d]];
        const wg = eligibleWG && pay > g * inc ? 0.5 * (pay - g * inc) : 0;
        const U = -Math.abs(Math.log(size / des)) + 0.8 * b.lage - K.LAMBDA * ((pay - wg) / inc);
        if (U <= curU + 0.05) continue; // freiwilliger Umzug nur bei echter Verbesserung
        // Erwartete Konkurrenz (Bewerber im Vormonat) dämpft die Attraktivität einer Bewerbung
        cand.push([U - 0.12 * Math.log(1 + s.dAppsPrev[d]), d]);
      }
      cand.sort((a, b) => b[0] - a[0]);
      const n = Math.min(K.MAX_APPLICATIONS, cand.length);
      for (let k = 0; k < n; k++) {
        const d = cand[k][1];
        if (k > 0 && cand[k][1] === cand[k - 1][1]) continue;
        let a = apps.get(d); if (!a) { a = []; apps.set(d, a); } a.push(h);
        const pi = this.personaOf(h); if (pi >= 0) pApplied[pi].push(d);
      }
    }
    // Vermieter wählen
    const housed = new Uint8Array(s.hN);
    const rA = R('auswahl');
    let newRentSum = 0, newRentN = 0, moves = 0, movesInt = 0, appsTotal = 0;
    const winnersQ = [0, 0, 0, 0, 0];
    const incomes: number[] = [];
    for (let h = 0; h < s.hN; h++) if (s.hAlive[h] && s.hHome[h] >= 0) incomes.push(s.hIncome[h]);
    incomes.sort((a, b) => a - b);
    const qT = [0.2, 0.4, 0.6, 0.8].map((p) => incomes[Math.floor(p * (incomes.length - 1))] ?? 0);
    const quint = (inc: number) => (inc < qT[0] ? 0 : inc < qT[1] ? 1 : inc < qT[2] ? 2 : inc < qT[3] ? 3 : 4);
    const newBurdenSum = [0, 0, 0, 0, 0], newBurdenN = [0, 0, 0, 0, 0];
    const pFound: number[] = s.personas.map(() => -1);
    for (const d of listings) {
      const list = apps.get(d);
      if (!list) continue;
      s.dApps[d] = Math.min(65535, list.length);
      appsTotal += list.length;
      const own = s.bOwner[s.dB[d]];
      const lottery = this.moderateOwner(own) || this.isSocial(d);
      let best = -1, bestScore = -Infinity;
      for (const h of list) {
        if (housed[h] || !s.hAlive[h]) continue;
        const ratio = (s.dAsk[d] * s.dSize[d]) / s.hIncome[h];
        const score = lottery ? rA() : SECURITY[s.hType[h]] + (1 - ratio / 0.45) + 0.3 * rA();
        if (score > bestScore) { bestScore = score; best = h; }
      }
      if (best < 0) continue;
      const h = best;
      housed[h] = 1;
      const old = s.hHome[h];
      if (old >= 0) { this.vacate(s, old); movesInt++; }
      moves++;
      s.dStatus[d] = DS.OCC; s.dTenant[d] = h; s.hHome[h] = d;
      s.dRent[d] = s.dAsk[d]; s.dShadow[d] = Math.max(s.dAsk[d], s.dAskM[d]);
      s.dStart[d] = t; s.dLast[d] = t; s.dCapBase[d] = s.dRent[d]; s.dCapBaseS[d] = s.dShadow[d]; s.dCapMonth[d] = t;
      s.hWant[h] = 0; s.hSearch[h] = 0; s.hNew[h] = 0;
      newRentSum += s.dRent[d]; newRentN++;
      const q = quint(s.hIncome[h]);
      winnersQ[q]++;
      newBurdenSum[q] += (s.dRent[d] * s.dSize[d]) / s.hIncome[h]; newBurdenN[q]++;
      { const pi = this.personaOf(h); if (pi >= 0) pFound[pi] = d; }
    }
    for (let q = 0; q < 5; q++) if (newBurdenN[q]) s.newBurdenQ[q] = 0.85 * s.newBurdenQ[q] + 0.15 * (newBurdenSum[q] / newBurdenN[q]);
    // Erfolglose Suchende
    const failedQ = [0, 0, 0, 0, 0], failedT = [0, 0, 0, 0, 0, 0];
    for (const h of searchers) {
      if (housed[h] || !s.hAlive[h]) continue;
      s.hSearch[h]++;
      st.failedThisMonth++;
      if (s.hSearch[h] >= 3) { st.unsuccessful++; failedQ[quint(s.hIncome[h])]++; failedT[s.hType[h]]++; }
      if (this.personaOf(h) >= 0) continue;
      if (s.hSearch[h] > K.GIVE_UP) {
        if (s.hHome[h] < 0) { this.removeHousehold(s, h); st.leftCity++; s.cumLeft++; }
        else { s.hWant[h] = 0; s.hSearch[h] = 0; st.gaveUp++; }
      }
    }
    // Begleitfiguren
    if (!burn) {
      this.personaNow = s.personas.map((h, i) => {
        const def = PERSONAS[i];
        let status: PersonaEntry['status'];
        if (pFound[i] >= 0) status = 'gefunden';
        else if (s.hWant[h] > 0) {
          if (s.hSearch[h] > def.giveUp) { s.hWant[h] = 0; s.hSearch[h] = 0; status = 'aufgegeben'; }
          else status = 'sucht';
        } else status = s.hHome[h] >= 0 ? 'wohnt' : 'aufgegeben';
        const d = s.hHome[h];
        return {
          t, status, applied: pApplied[i], found: pFound[i], home: d,
          rent: d >= 0 ? s.dRent[d] : 0, size: d >= 0 ? s.dSize[d] : 0, wg: 0, income: s.hIncome[h], search: s.hSearch[h],
        };
      });
    }

    // 6. Marktniveau je Teilmarkt passt sich der Knappheit an (Bewerber je Inserat)
    const A = listings.length ? appsTotal / listings.length : K.NORMAL_APPLICANTS * 3;
    s.appsSmooth = 0.85 * s.appsSmooth + 0.15 * A;
    {
      const ap = [0, 0, 0, 0, 0, 0], ln = [0, 0, 0, 0, 0, 0];
      for (const d of listings) { const g2 = this.seg(d); ap[g2] += s.dApps[d]; ln[g2]++; }
      let wsum = 0;
      for (let g2 = 0; g2 < 6; g2++) {
        const a = ln[g2] >= 3 ? ap[g2] / ln[g2] : A;
        s.appsSeg[g2] = 0.85 * s.appsSeg[g2] + 0.15 * a;
        const adj = K.MARKET_ADJ * Math.log(Math.max(0.2, s.appsSeg[g2]) / K.NORMAL_APPLICANTS);
        s.Mseg[g2] *= 1 + Math.max(-K.MAX_MONTHLY_ADJ, Math.min(K.MAX_MONTHLY_ADJ, adj));
        s.MhistSeg[g2].push(s.Mseg[g2]);
        if (s.MhistSeg[g2].length > 72) s.MhistSeg[g2].shift();
        wsum += s.Mseg[g2] * (g2 % 2 ? 0.15 : 0.85) / 3;
      }
      s.M = wsum;
    }
    s.Mhist.push(s.M);
    if (s.Mhist.length > 72) s.Mhist.shift();

    // 7. Bestandsmieten: Erhöhung Richtung Vergleichsmiete, Kappungsgrenze; Zustand
    const rR = R('erhoehung');
    const deckelFreeze = set.deckel.on;
    for (let d = 0; d < s.dB.length; d++) {
      if (s.dStatus[d] !== DS.OCC || this.isSocial(d)) continue;
      if (t - s.dLast[d] < K.RAISE_GAP || t - s.dStart[d] < 12) continue;
      if (t - s.dCapMonth[d] >= 36) { s.dCapBase[d] = s.dRent[d]; s.dCapBaseS[d] = s.dShadow[d]; s.dCapMonth[d] = t; }
      const vg = this.vergleich(d);
      const b = s.dB[d];
      const own = s.bOwner[b], orig = s.bOrigOwner[b];
      const months = t - s.dLast[d];
      const limitFor = (o: number, rent: number, capBase: number) => {
        let target = Math.min(vg, capBase * (1 + K.KAPPUNG));
        if (o === Owner.Stadt) target = Math.min(target, rent * Math.pow(1.02, months / 12));
        if (o === Owner.Genossenschaft) target = Math.min(target, rent * Math.pow(1.01, months / 12));
        return target;
      };
      const willRaise = isKonzern(own) || this.moderateOwner(own) || rR() < 0.4;
      const regulated = deckelFreeze && !this.isNewBuild(d);
      let raised = false;
      if (willRaise && !regulated) {
        const target = limitFor(own, s.dRent[d], s.dCapBase[d]);
        if (target > s.dRent[d] * 1.001) { s.dRent[d] = target; raised = true; }
      }
      // Schattenmiete: gleiche Regeln mit ursprünglichem Eigentümer, ohne Deckel
      const tS = Math.min(vg * 1.0, s.dCapBaseS[d] * (1 + K.KAPPUNG));
      const willS = isKonzern(orig) || this.moderateOwner(orig) || willRaise;
      if (willS) {
        const targetS = this.moderateOwner(orig) ? limitFor(orig, s.dShadow[d], s.dCapBaseS[d]) : tS;
        if (targetS > s.dShadow[d]) s.dShadow[d] = targetS;
      }
      if (s.dShadow[d] < s.dRent[d]) s.dShadow[d] = s.dRent[d];
      if (raised || willRaise) s.dLast[d] = raised ? t : t - 3;
    }
    for (let b = 0; b < city.buildings.length; b++) {
      if (s.bState[b] !== BS.EXIST && s.bState[b] !== BS.DONE) continue;
      const own = s.bOwner[b];
      const neglect = set.deckel.on && set.deckel.instandhaltung && (own === Owner.Klein || isKonzern(own)) && !(city.buildings[b].year >= 2014 || s.bState[b] === BS.DONE);
      s.bCond[b] = Math.max(0.2, s.bCond[b] - (neglect ? 0.008 : 0.004) / 12);
    }

    // 8. Neubau
    if (!burn) this.construction(set, st, R('bau'));

    // 9. Sozialbindungen laufen aus (automatisch über isSocial), Zählung
    // 10. Wohngeld und Kosten
    let wg = 0, wgHH = 0;
    for (let h = 0; h < s.hN; h++) {
      s.hWG[h] = 0;
      if (!s.hAlive[h] || s.hHome[h] < 0 || !wgOn) continue;
      const d = s.hHome[h];
      const inc = s.hIncome[h];
      if (inc >= wbsLimit(s.hPersons[h])) continue;
      const pay = s.dRent[d] * s.dSize[d];
      if (pay > g * inc) { s.hWG[h] = 0.5 * (pay - g * inc); wg += s.hWG[h]; wgHH++; }
    }
    for (const e of this.personaNow) { const h = s.personas[this.personaNow.indexOf(e)]; e.wg = s.hWG[h]; }
    st.costWohngeld = wg * K.SCALE;
    st.wohngeldHH = wgHH * K.SCALE;
    if (s.debt > 0) st.costZinsen = (s.debt * set.zins) / 100 / 12;
    st.costCity = st.costFoerderung + st.costEntschaedigung + st.costZinsen;
    st.debt = s.debt;

    // 11. Statistik
    this.collect(st, listings, fresh, demandHist, quint, qT, failedQ, failedT, winnersQ);
    st.newContracts = newRentN ? newRentSum / newRentN : this.lastStats?.newContracts ?? 0;
    st.moves = moves * K.SCALE; st.movesInternal = movesInt * K.SCALE;
    st.appsPerListing = A;
    st.searching = searchers.length;
    st.market = s.M;
    st.cap = set.deckel.on ? set.deckel.cap : 0;
    this.lastStats = st;
    this.prevSettings = set;
    s.t++;
    return st;
  }

  private construction(set: Settings, st: MonthStats, r: Rng) {
    const s = this.s, t = s.t, city = this.city;
    // Fortschritt laufender Projekte
    for (const b of city.buildings) {
      if (!b.planned) continue;
      const id = b.id;
      if (s.bState[id] === BS.PERMIT && t >= s.bPermit[id]) { s.bState[id] = BS.BUILD; st.permits += b.units; }
      if (s.bState[id] === BS.BUILD && t >= s.bDone[id]) {
        s.bState[id] = BS.DONE; s.bYear[id] = yearOf(t); st.completions += b.units; s.cumCompl += b.units;
        // Erstvermietung: die Wohnungen eines Neubaus gehen über einige Monate verteilt in die Vermarktung
        const us = this.bUnits[id];
        for (let k = 0; k < us.length; k++) {
          const d = us[k];
          s.dStatus[d] = DS.LISTED; s.dListed[d] = t + Math.floor((k * K.ERSTVERMIETUNG) / us.length); s.dAsk[d] = 0; s.dPrev[d] = 0;
          s.dSocial[d] = s.bSubs[id] ? yearOf(t) + set.foerderung.bindung : 0;
        }
      }
    }
    if (t % 3 !== 0) return;
    // Investoren prüfen jedes Quartal alle bebaubaren Grundstücke (ausgewiesenes Bauland und Baulücken).
    // Statt Ja/Nein: Je größer die Renditelücke, desto wahrscheinlicher startet ein Projekt (stetige Reaktion).
    const G = Math.round(set.genehmigung * (set.beschleunigen ? 0.5 : 1));
    const climate = (set.deckel.on ? K.KLIMA_DECKEL : 0) + (s.socialized ? K.KLIMA_VERGES : 0);
    const open = new Set(set.bauland);
    const cands: { lots: typeof city.buildings; m: number; subs: boolean }[] = [];
    for (const p of city.parcels) {
      if (p.kind !== 'luecke' && !open.has(p.id)) continue;
      const free = (this.lotsOf.get(p.id) ?? []).filter((b) => s.bState[b.id] === BS.PLANNED);
      if (!free.length) continue;
      const size = p.kind === 'luecke' ? 1 : p.kind === 'nachverdichtung' ? 2 : K.LOTS_PER_PROJECT;
      // höchstens zwei Projekte je Fläche und Quartal prüfen
      const groups = p.kind === 'luecke' ? free.map((b) => [b]) : [free.slice(0, size), free.slice(size, 2 * size)].filter((g) => g.length);
      for (const lots of groups) {
        const lage = lots.reduce((a, b) => a + b.lage, 0) / lots.length;
        const ev = this.evaluate(set, lage, G, climate);
        const pStart = K.START_PMAX / (1 + Math.exp(-ev.m / K.START_SPREAD));
        if (r() < pStart) cands.push({ lots, ...ev });
      }
    }
    // Begrenzte Kapazität: die rentabelsten Projekte zuerst
    cands.sort((a, b) => b.m - a.m);
    for (const { lots, subs } of cands.slice(0, K.BAU_KAPAZITAET)) {
      for (const b of lots) {
        s.bState[b.id] = BS.PERMIT; s.bStart[b.id] = t; s.bPermit[b.id] = t + G; s.bDone[b.id] = t + G + K.BUILD_MONTHS;
        s.bSubs[b.id] = subs ? 1 : 0;
        s.bOwner[b.id] = subs ? (r() < 0.5 ? Owner.Stadt : Owner.Genossenschaft) : r() < 0.6 ? Owner.Klein : Owner.KonzernC;
        s.bOrigOwner[b.id] = s.bOwner[b.id];
        st.starts += b.units;
        if (subs) st.costFoerderung += set.foerderung.zuschuss * b.units * K.SCALE;
      }
    }
  }

  // Rendite eines Neubauprojekts gegen die Mindestrendite (Hürde); m > 0 heißt: lohnt sich
  evaluate(set: Settings, lage: number, G: number, climate: number) {
    const s = this.s;
    const trendOf = (h: number[]) => (h.length >= 37 ? Math.pow(h[h.length - 1] / h[h.length - 37], 1 / 3) - 1 : 0);
    const qNew = lageF(lage) * condF(1) * 1.12;
    const sg = (lage < 0.4 ? 0 : lage < 0.65 ? 1 : 2) * 2 + 1;
    const gExp = Math.max(0, Math.min(K.MAX_GROWTH_EXP / 100, trendOf(s.MhistSeg[sg])));
    const i = set.zins / 100;
    const rentM = K.BASE_RENT * s.Mseg[sg] * qNew;
    const bodenL = set.boden * (0.5 + lage);
    // Kosten je m²: Bau + Boden + Nebenkosten, dazu Zinsen auf das Grundstück während der Genehmigung
    // und auf die halbe Bausumme während der Bauzeit
    const cost = (set.baukosten + bodenL) * (1 + K.SIDE_COSTS) + bodenL * i * (G / 12) + set.baukosten * i * (K.BUILD_MONTHS / 12) * 0.5;
    const risk = K.RISK / 100 + (K.GEN_RISK / 100) * (G / 12) + climate / 100;
    const yM = (rentM * 12 * (1 - K.OPEX)) / cost;
    const mM = yM - (i + risk - gExp);
    let m = mM, subs = false;
    if (set.foerderung.on && set.foerderung.zuschuss > 0) {
      // Gefördert: Zuschuss senkt die Kosten, dafür Sozialmiete während der Bindung (Betrachtung über 40 Jahre)
      const H = 40, bind = Math.min(H, set.foerderung.bindung);
      const costS = Math.max(cost * 0.3, cost - set.foerderung.zuschuss / 70);
      const avgRent = (bind * K.SOCIAL_RENT_NEW + (H - bind) * rentM) / H;
      const yS = (avgRent * 12 * (1 - K.OPEX)) / costS;
      const after = (H - bind) / H;
      // Sichere Miete ohne Leerstandsrisiko: halber Risikoaufschlag
      const mS = yS - (i + risk * 0.5 - gExp * after);
      if (mS > mM) { m = mS; subs = true; }
    }
    return { m, subs, yM, rentM, cost };
  }

  private collect(st: MonthStats, listings: number[], fresh: number[], demandHist: number[], quint: (i: number) => number, qT: number[], failedQ: number[], failedT: number[], winnersQ: number[]) {
    const s = this.s;
    let offerSum = 0;
    const sup = new Array(BINS).fill(0), supM = new Array(BINS).fill(0);
    for (const d of listings) {
      if (s.dStatus[d] !== DS.LISTED && s.dTenant[d] < 0) continue;
      offerSum += s.dAsk[d];
      const bi = (v: number) => Math.min(BINS - 1, Math.max(0, Math.floor((v - BIN0) / BINW)));
      sup[bi(s.dAsk[d])]++; supM[bi(Math.max(s.dAsk[d], s.dAskM[d]))]++;
    }
    // Ø Angebotsmiete: nur die in diesem Monat neu inserierten Wohnungen (keine Verzerrung durch lange liegende Inserate)
    let fs = 0; for (const d of fresh) fs += s.dAsk[d];
    st.offer = fresh.length ? fs / fresh.length : this.lastStats?.offer ?? (listings.length ? offerSum / listings.length : 0);
    st.openListings = listings.length * K.SCALE;
    let stockSum = 0, stockN = 0, rented = 0, vacant = 0, social = 0, uc = 0, lockedIn = 0;
    const bq = [0, 0, 0, 0, 0], bqn = [0, 0, 0, 0, 0], bt = [0, 0, 0, 0, 0, 0], btn = [0, 0, 0, 0, 0, 0], sq = [0, 0, 0, 0, 0];
    let savings = 0, savingsHH = 0, vgSum = 0, vgN = 0;
    for (let d = 0; d < s.dB.length; d++) {
      const stt = s.dStatus[d];
      if (stt === DS.PLANNED || stt === DS.OWNER) { if (stt === DS.PLANNED && s.bState[s.dB[d]] >= BS.PERMIT) uc++; continue; }
      if (stt === DS.OFF) continue;
      rented++;
      if (this.isSocial(d)) social++;
      if (stt === DS.LISTED) { vacant++; continue; }
      stockSum += s.dRent[d]; stockN++;
      const v = this.vergleich(d); if (v) { vgSum += v; vgN++; }
      const h = s.dTenant[d];
      if (h < 0) continue;
      const burden = (s.dRent[d] * s.dSize[d] - s.hWG[h]) / s.hIncome[h];
      const q = quint(s.hIncome[h]);
      bq[q] += burden; bqn[q]++;
      bt[s.hType[h]] += burden; btn[s.hType[h]]++;
      const sav = (s.dShadow[d] - s.dRent[d]) * s.dSize[d];
      if (sav > 0.5) { savings += sav; savingsHH++; sq[q] += sav * K.SCALE; }
      if (s.hWant[h] === 1 && s.hSearch[h] >= 2) lockedIn++;
    }
    let hh = 0, persons = 0;
    for (let h = 0; h < s.hN; h++) if (s.hAlive[h]) { hh++; persons += s.hPersons[h]; }
    st.stock = stockN ? stockSum / stockN : 0;
    st.households = hh * K.SCALE; st.persons = persons * K.SCALE;
    st.rentedUnits = rented * K.SCALE; st.vacancy = rented ? vacant / rented : 0;
    st.socialUnits = social * K.SCALE;
    st.underConstruction = uc * K.SCALE;
    st.burdenQ = bq.map((v, i) => (bqn[i] ? v / bqn[i] : 0));
    st.burdenNewQ = [...s.newBurdenQ];
    st.burdenT = bt.map((v, i) => (btn[i] ? v / btn[i] : 0));
    st.savings = savings * K.SCALE; st.savingsHH = savingsHH * K.SCALE;
    st.savingsQ = sq;
    st.failedQ = failedQ.map((v) => v * K.SCALE); st.failedT = failedT.map((v) => v * K.SCALE);
    st.winnersQ = winnersQ.map((v) => v * K.SCALE);
    st.incomeQ = qT;
    st.demand = demandHist.map((v) => v * K.SCALE); st.supply = sup.map((v) => v * K.SCALE); st.supplyMarket = supM.map((v) => v * K.SCALE);
    st.vergleich = vgN ? vgSum / vgN : 0;
    st.lockedIn = lockedIn * K.SCALE;
    // Hochrechnen der Zählgrößen
    st.searching *= 1; // wird im Aufrufer gesetzt und dort skaliert
  }

  // Gebäudeaggregate für die Karte
  buildingFrame(): Float32Array {
    const s = this.s, city = this.city;
    const B = city.buildings.length;
    const out = new Float32Array(B * NBF);
    for (let b = 0; b < B; b++) {
      const o = b * NBF;
      out[o + BF.owner] = s.bOwner[b];
      out[o + BF.state] = s.bState[b];
      if (s.bState[b] === BS.PERMIT || s.bState[b] === BS.BUILD) {
        out[o + BF.progress] = s.bState[b] === BS.PERMIT ? 0 : Math.min(1, (s.t - s.bPermit[b]) / K.BUILD_MONTHS);
      }
      const units = this.bUnits[b];
      if (!units.length) continue;
      let rent = 0, n = 0, burden = 0, bn = 0, listed = 0, vac = 0, apps = 0, inc = 0, soc = 0, occ = 0;
      for (const d of units) {
        const stt = s.dStatus[d];
        if (stt === DS.PLANNED) continue;
        if (this.isSocial(d)) soc++;
        if (stt === DS.OWNER) { occ++; continue; }
        if (stt === DS.OFF) { vac++; continue; }
        if (stt === DS.LISTED) { listed++; vac++; apps += s.dApps[d]; continue; }
        occ++;
        rent += s.dRent[d]; n++;
        const h = s.dTenant[d];
        if (h >= 0) { burden += (s.dRent[d] * s.dSize[d] - s.hWG[h]) / s.hIncome[h]; inc += s.hIncome[h]; bn++; }
      }
      out[o + BF.rent] = n ? rent / n : 0;
      out[o + BF.burden] = bn ? burden / bn : 0;
      out[o + BF.income] = bn ? inc / bn : 0;
      out[o + BF.vacancy] = units.length ? vac / units.length : 0;
      out[o + BF.listed] = listed;
      out[o + BF.apps] = listed ? apps / listed : 0;
      out[o + BF.social] = soc;
      out[o + BF.occupied] = occ;
      out[o + BF.units] = units.length;
    }
    return out;
  }

  // Details zu einem Gebäude für den Inspektor
  inspect(b: number) {
    const s = this.s;
    const units = this.bUnits[b];
    const rents: number[] = [], types = [0, 0, 0, 0, 0, 0], burdens: number[] = [], incomes: number[] = [];
    let listed = 0, off = 0, social = 0, socialUntil = 0, owner = 0, apps = 0;
    for (const d of units) {
      const stt = s.dStatus[d];
      if (this.isSocial(d)) { social++; socialUntil = Math.max(socialUntil, s.dSocial[d]); }
      if (stt === DS.OWNER) { owner++; continue; }
      if (stt === DS.OFF) { off++; continue; }
      if (stt === DS.LISTED) { listed++; apps += s.dApps[d]; continue; }
      if (stt !== DS.OCC) continue;
      rents.push(s.dRent[d]);
      const h = s.dTenant[d];
      if (h >= 0) { types[s.hType[h]]++; burdens.push((s.dRent[d] * s.dSize[d] - s.hWG[h]) / s.hIncome[h]); incomes.push(s.hIncome[h]); }
    }
    const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    rents.sort((a, b) => a - b);
    const d0 = units[0];
    return {
      units: units.length, listed, off, owner, social, socialUntil,
      rentAvg: avg(rents), rentMin: rents[0] ?? 0, rentMax: rents[rents.length - 1] ?? 0,
      vergleich: d0 !== undefined ? this.vergleich(d0) : 0,
      market: d0 !== undefined ? this.marketRent(d0) : 0,
      types, burdenAvg: avg(burdens), incomeAvg: avg(incomes), appsPerListing: listed ? apps / listed : 0,
      ownerNow: s.bOwner[b], ownerOrig: s.bOrigOwner[b], condition: s.bCond[b], state: s.bState[b],
      permit: s.bPermit[b], done: s.bDone[b], subsidized: s.bSubs[b] === 1, isNew: d0 !== undefined && this.isNewBuild(d0),
      year: s.bYear[b],
    };
  }

  // ---------- Schnappschüsse ----------
  snapshot(): SimState {
    const s = this.s;
    const out: any = {};
    for (const [k, v] of Object.entries(s)) {
      if (ArrayBuffer.isView(v)) out[k] = (v as any).slice();
      else if (Array.isArray(v)) out[k] = JSON.parse(JSON.stringify(v));
      else out[k] = v;
    }
    return out as SimState;
  }
  restore(snap: SimState) {
    const out: any = {};
    for (const [k, v] of Object.entries(snap)) {
      if (ArrayBuffer.isView(v)) out[k] = (v as any).slice();
      else if (Array.isArray(v)) out[k] = JSON.parse(JSON.stringify(v));
      else out[k] = v;
    }
    this.s = out as SimState;
    this.lastStats = null;
  }
}

export function emptyStats(t: number): MonthStats {
  const z5 = () => [0, 0, 0, 0, 0];
  return {
    t, offer: 0, stock: 0, newContracts: 0, market: 1, households: 0, persons: 0, searching: 0, unsuccessful: 0, failedThisMonth: 0,
    leftCity: 0, gaveUp: 0, listings: 0, openListings: 0, appsPerListing: 0, moves: 0, movesInternal: 0, vacancy: 0, permits: 0, starts: 0, completions: 0,
    underConstruction: 0, rentedUnits: 0, socialUnits: 0, withdrawn: 0, costCity: 0, costFoerderung: 0, costEntschaedigung: 0, costZinsen: 0,
    costWohngeld: 0, wohngeldHH: 0, savings: 0, savingsHH: 0, burdenQ: z5(), burdenNewQ: z5(), burdenT: [0, 0, 0, 0, 0, 0], savingsQ: z5(),
    failedQ: z5(), failedT: [0, 0, 0, 0, 0, 0], winnersQ: z5(), incomeQ: [0, 0, 0, 0], demand: [], supply: [], supplyMarket: [], cap: 0,
    vergleich: 0, lockedIn: 0, debt: 0, bought: 0,
  };
}

// Skaliert Zählgrößen auf echte Haushalte/Wohnungen (1 simuliert = 4 echt)
export function scaleCounts(st: MonthStats) {
  st.searching *= K.SCALE; st.unsuccessful *= K.SCALE; st.failedThisMonth *= K.SCALE; st.leftCity *= K.SCALE;
  st.gaveUp *= K.SCALE; st.bought *= K.SCALE; st.listings *= K.SCALE; st.permits *= K.SCALE; st.starts *= K.SCALE; st.completions *= K.SCALE; st.withdrawn *= K.SCALE;
  return st;
}
