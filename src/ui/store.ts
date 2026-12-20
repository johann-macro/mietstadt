// Zentraler Zustand der Oberfläche (zwei Städte A und B, Ansicht, Zeitsteuerung)
import { create } from 'zustand';
import { generateCity } from '../city/generate';
import { City } from '../city/types';
import { Frame, FromEngine } from '../sim/engine';
import { createSimClient, SimClient } from '../sim/client';
import { DEFAULTS, K, SCENARIOS, Settings } from '../sim/params';

export type CityKey = 'A' | 'B';
export type Tab = 'A' | 'B' | 'V';

export interface CitySim {
  key: CityKey;
  client: SimClient;
  frames: Frame[];
  view: number; // angezeigter Monat
  settings: Settings; // Einstellungen, die ab dem nächsten Monat gelten (für die Anzeige)
  timeline: { month: number; settings: Settings }[]; // wie in der Engine: ab welchem Monat welche Einstellungen gelten
  scenario: string;
  pending: boolean; // wartet auf Worker
  ready: boolean;
}

let inspectReq = 0;
let syncTo: number | null = null; // Vergleich: beide Städte auf denselben Monat bringen
let pendingInspect: { req: number; k: CityKey; b: number; t: number } | null = null;

export const SEED = 20261220;
export const sharedCity: City = generateCity(SEED);

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const settingsAt = (tl: CitySim['timeline'], t: number) => { let s = tl[0].settings; for (const e of tl) if (e.month <= t) s = e.settings; return s; };

interface Store {
  tab: Tab;
  cities: Record<CityKey, CitySim>;
  playing: boolean;
  speed: 1 | 4 | 16;
  layer: string;
  filter: { on: boolean; min: number; max: number };
  selected: number | null;
  zoning: boolean; // Klick-Modus: Bauland ausweisen
  personaOn: boolean; // Markierungen der gewählten Person auf der Karte
  persona: number; // gewählte Begleitfigur
  personaOpen: boolean; // Abschnitt „Personen“ ist aufgeklappt (nur dann Markierungen)
  showHelp: boolean;
  showModel: boolean;
  chartsOpen: boolean;
  gfx: '3d' | '2d'; // Grafikmodus (2,5D bleibt als Rückfallebene)
  version: number; // erhöht sich bei neuen Frames (für Re-Render)
  toast: string | null;
  inspect: { k: CityKey; b: number; t: number; data: any } | null;
  requestInspect(k: CityKey, b: number): void;
  setTab(t: Tab): void;
  setLayer(l: string): void;
  setFilter(f: Partial<Store['filter']>): void;
  select(id: number | null): void;
  setPlaying(p: boolean): void;
  setSpeed(s: 1 | 4 | 16): void;
  setView(key: CityKey | 'both', t: number): void;
  updateSettings(key: CityKey, patch: (s: Settings) => Settings): void;
  loadScenario(key: CityKey, id: string): void;
  restart(key: CityKey | 'both'): void;
  set(p: Partial<Store>): void;
}

function makeCity(key: CityKey, get: () => Store, set: (fn: (s: Store) => Partial<Store>) => void): CitySim {
  const client = createSimClient();
  const settings = clone(DEFAULTS);
  client.onMessage = (m: FromEngine) => {
    set((st) => {
      const c = st.cities[key];
      if (m.type === 'inspect') {
        if (!pendingInspect || m.req !== pendingInspect.req || !m.data) return {};
        return { inspect: { k: pendingInspect.k, b: pendingInspect.b, t: pendingInspect.t, data: m.data } };
      }
      if (m.type === 'ready') return { cities: { ...st.cities, [key]: { ...c, ready: true } } };
      if (m.type === 'truncate') {
        const frames = c.frames.slice(0, m.from);
        return { cities: { ...st.cities, [key]: { ...c, frames, view: Math.min(c.view, Math.max(0, frames.length - 1)) } }, version: st.version + 1 };
      }
      if (m.type === 'frames') {
        const frames = c.frames.slice(0, m.frames[0].t);
        for (const f of m.frames) frames[f.t] = f;
        let view = c.view;
        if (syncTo !== null && st.tab === 'V') view = Math.min(syncTo, frames.length - 1);
        return { cities: { ...st.cities, [key]: { ...c, frames, view, pending: false } }, version: st.version + 1 };
      }
      return {};
    });
  };
  client.send({ type: 'init', seed: SEED, settings });
  return { key, client, frames: [], view: 0, settings, timeline: [{ month: 0, settings }], scenario: 'basis', pending: true, ready: false };
}

export const useStore = create<Store>((set, get) => {
  const s: Store = {
    tab: 'A',
    cities: undefined as unknown as Record<CityKey, CitySim>,
    playing: false,
    speed: 4,
    layer: 'normal',
    filter: { on: false, min: 8, max: 12 },
    selected: null,
    zoning: false,
    personaOn: true,
    persona: 0,
    personaOpen: false,
    showHelp: typeof localStorage !== 'undefined' ? localStorage.getItem('mietstadt-hilfe') !== 'gesehen' : true,
    showModel: false,
    chartsOpen: false,
    gfx: (typeof localStorage !== 'undefined' && localStorage.getItem('mietstadt-grafik') === '3d') ? '3d' : '2d',
    version: 0,
    toast: null,
    inspect: null,
    requestInspect: (k, b) => {
      const c = get().cities[k];
      const t = Math.min(c.view, c.frames.length - 1);
      if (t < 0) return;
      const req = ++inspectReq;
      pendingInspect = { req, k, b, t };
      c.client.send({ type: 'inspect', b, t, req });
    },
    setTab: (tab) => {
      if (tab === 'V') {
        // Im Vergleich zeigen beide Städte denselben Monat
        const cs = get().cities;
        const t = Math.max(cs.A.view, cs.B.view);
        syncTo = t;
        for (const k of ['A', 'B'] as CityKey[]) if (cs[k].frames.length <= t) cs[k].client.send({ type: 'advance', upTo: t + 1 });
        set({ tab });
        get().setView('both', t);
      } else { syncTo = null; set({ tab }); }
    },
    setLayer: (layer) => set({ layer }),
    setFilter: (f) => set((st) => ({ filter: { ...st.filter, ...f } })),
    select: (selected) => set({ selected }),
    setPlaying: (playing) => set({ playing }),
    setSpeed: (speed) => set({ speed }),
    setView: (key, t) => set((st) => {
      if (syncTo !== null && t !== syncTo) syncTo = null;
      const upd = { ...st.cities };
      for (const k of key === 'both' ? (['A', 'B'] as CityKey[]) : [key]) {
        const c = upd[k];
        const view = Math.max(0, Math.min(t, c.frames.length - 1));
        const settings = settingsAt(c.timeline, view + 1);
        upd[k] = { ...c, view, ...(settings !== c.settings ? { settings } : {}) };
      }
      return { cities: upd };
    }),
    updateSettings: (key, patch) => {
      const c = get().cities[key];
      const settings = patch(clone(c.settings));
      const from = c.view + 1;
      c.client.send({ type: 'settings', from, settings });
      const timeline = [...c.timeline.filter((e) => e.month < from), { month: from, settings }];
      set((st) => ({ cities: { ...st.cities, [key]: { ...st.cities[key], settings, timeline, scenario: 'eigen' } } }));
    },
    loadScenario: (key, id) => {
      const sc = SCENARIOS.find((x) => x.id === id)!;
      const c = get().cities[key];
      const settings = clone(sc.settings);
      c.client.send({ type: 'reset', settings });
      const timeline = [{ month: 0, settings }];
      let cur = settings;
      for (const e of sc.events ?? []) {
        cur = { ...clone(cur), ...clone(e.patch) };
        c.client.send({ type: 'settings', from: e.month, settings: cur });
        timeline.push({ month: e.month, settings: cur });
      }
      set((st) => ({ cities: { ...st.cities, [key]: { ...st.cities[key], settings: settingsAt(timeline, 1), timeline, scenario: id, frames: [], view: 0 } } }));
    },
    restart: (key) => {
      for (const k of key === 'both' ? (['A', 'B'] as CityKey[]) : [key]) {
        // Neustart mit derselben Zeitleiste der Einstellungen (z. B. Zinsanstieg im Szenario)
        const c = get().cities[k];
        c.client.send({ type: 'reset', settings: c.timeline[0].settings });
        for (const e of c.timeline.slice(1)) c.client.send({ type: 'settings', from: e.month, settings: e.settings });
        set((st) => ({ cities: { ...st.cities, [k]: { ...st.cities[k], frames: [], view: 0, settings: settingsAt(c.timeline, 1) } } }));
      }
    },
    set: (p) => set(p),
  };
  return s;
});

// Städte erst nach Erzeugung des Stores anlegen (sie schreiben in den Store)
useStore.setState({
  cities: {
    A: makeCity('A', useStore.getState, (fn) => useStore.setState(fn(useStore.getState()))),
    B: makeCity('B', useStore.getState, (fn) => useStore.setState(fn(useStore.getState()))),
  },
});

// Abspielen: Monate pro Sekunde = Geschwindigkeit
let acc = 0, last = performance.now();
function tick(now: number) {
  const st = useStore.getState();
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (st.playing) {
    acc += dt * st.speed;
    const keys: CityKey[] = st.tab === 'V' ? ['A', 'B'] : [st.tab];
    while (acc >= 1) {
      acc -= 1;
      let moved = false, atEnd = true;
      for (const k of keys) {
        const c = useStore.getState().cities[k];
        if (c.view < K.MONTHS - 1) atEnd = false;
        if (c.view + 1 < c.frames.length) { useStore.getState().setView(k, c.view + 1); moved = true; }
      }
      // Vorrechnen anfordern
      for (const k of keys) {
        const c = useStore.getState().cities[k];
        if (c.frames.length < K.MONTHS && c.frames.length - c.view < st.speed + 2) c.client.send({ type: 'advance', upTo: c.frames.length + Math.max(4, st.speed) });
      }
      if (atEnd) { useStore.setState({ playing: false }); acc = 0; break; }
      if (!moved) { acc = Math.min(acc, 1); break; }
    }
  } else acc = 0;
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

export const monthLabel = (t: number) => {
  const M = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
  return `${M[t % 12]} ${K.START_YEAR + Math.floor(t / 12)}`;
};
