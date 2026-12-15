// Vergleich: Stadt A und B nebeneinander mit gemeinsamer Kamera, Tabelle A gegen B, überlagerte Diagramme.
import { ChevronDown, ChevronUp, Table2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { BTYPE_NAMES, DISTRICT_NAMES } from '../city/types';
import { Camera, CityRenderer } from '../render/renderer';
import { isoY } from '../render/iso';
import { BF, MonthStats, NBF } from '../sim/model';
import { K, SCENARIOS } from '../sim/params';
import { Bars, LineChart, QN, QN_LONG, frameRange, sum12 } from './charts/Charts';
import { C1, C2 } from './charts/kit';
import { useMapStyle } from './CityPane';
import { count, fmt1, fmt2, money, pct } from './format';
import { LAYERS, layerById } from './layers';
import { MapView } from './MapView';
import { Legend } from './RightPanel';
import { settingRows } from './settingsText';
import { CityKey, CitySim, monthLabel, sharedCity, useStore } from './store';

// Feste Farben je Stadt (Farbe folgt der Stadt, nicht dem Rang)
export const CITY_COLOR: Record<CityKey, string> = { A: C2, B: C1 };
const scenarioName = (c: CitySim) => (c.scenario === 'eigen' ? 'eigene Einstellungen' : SCENARIOS.find((s) => s.id === c.scenario)?.name ?? '');

function CompareMap({ k, cam, renderers }: { k: CityKey; cam: Camera; renderers: React.MutableRefObject<Record<CityKey, CityRenderer | null>> }) {
  const style = useMapStyle(k);
  const c = useStore((s) => s.cities[k]);
  const [hover, setHover] = useState<{ id: number; x: number; y: number } | null>(null);
  const other: CityKey = k === 'A' ? 'B' : 'A';
  const hb = hover ? sharedCity.buildings[hover.id] : null;
  const rentOf = (kk: CityKey) => {
    const cc = useStore.getState().cities[kk];
    const f = cc.frames[Math.min(cc.view, cc.frames.length - 1)];
    return f && hb ? f.b[hb.id * NBF + BF.rent] : 0;
  };
  return (
    <div className="compare-map">
      <MapView city={sharedCity} style={style} camera={cam}
        rendererRef={(r) => { renderers.current[k] = r; }}
        onCamera={() => renderers.current[other]?.invalidate()}
        onHover={(id, x, y) => setHover(id === null ? null : { id, x, y })}
        onPick={() => {}} />
      <div className="compare-label">
        <i className="city-dot" style={{ background: CITY_COLOR[k] }} />
        <b>Stadt {k}</b>
        <select aria-label={`Szenario für Stadt ${k}`} value={c.scenario === 'eigen' ? '' : c.scenario}
          onChange={(e) => e.target.value && useStore.getState().loadScenario(k, e.target.value)}>
          {c.scenario === 'eigen' && <option value="">eigene Einstellungen</option>}
          {SCENARIOS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      {hb && hover && (
        <div className="tooltip" style={{ left: hover.x + 14, top: hover.y + 14 }}>
          <div className="tt-title">{hb.name ?? BTYPE_NAMES[hb.type]}</div>
          <div className="tt-row">{DISTRICT_NAMES[hb.district]}</div>
          {(rentOf('A') > 0 || rentOf('B') > 0) && <>
            <div className="tt-row">Ø Miete in A: {rentOf('A') > 0 ? `${fmt1(rentOf('A'))} €/m²` : '–'}</div>
            <div className="tt-row">Ø Miete in B: {rentOf('B') > 0 ? `${fmt1(rentOf('B'))} €/m²` : '–'}</div>
          </>}
        </div>
      )}
    </div>
  );
}

// ---------- Tabelle A gegen B ----------
interface Metric { name: string; get: (c: CitySim) => number | null; fmt: (v: number) => string; diff: 'pct' | 'abs' | 'pp'; hint?: string }

const at = (c: CitySim): MonthStats | null => { const { end } = frameRange(c); return end >= 0 ? c.frames[end].stats : null; };
const cum = (c: CitySim, f: (s: MonthStats) => number) => frameRange(c).frames.reduce((a, fr) => a + f(fr.stats), 0);
const l12 = (c: CitySim, f: (s: MonthStats) => number) => { const { end, frames } = frameRange(c); return end >= 0 ? sum12(frames.map((x) => x.stats), end, f) : null; };

const METRICS: Metric[] = [
  { name: 'Ø Angebotsmiete', get: (c) => at(c)?.offer ?? null, fmt: (v) => `${fmt2(v)} €/m²`, diff: 'pct' },
  { name: 'Ø Bestandsmiete', get: (c) => at(c)?.stock ?? null, fmt: (v) => `${fmt2(v)} €/m²`, diff: 'pct' },
  { name: 'Inserate pro Jahr', get: (c) => l12(c, (s) => s.listings), fmt: count, diff: 'pct', hint: 'öffentlich inserierte Wohnungen, letzte 12 Monate' },
  { name: 'Erfolglos Suchende', get: (c) => at(c)?.unsuccessful ?? null, fmt: count, diff: 'pct' },
  { name: 'Wegzug wegen Wohnungsmangel', get: (c) => cum(c, (s) => s.leftCity), fmt: count, diff: 'pct', hint: 'Haushalte seit Start' },
  { name: 'Leerstand', get: (c) => at(c)?.vacancy ?? null, fmt: (v) => pct(v), diff: 'pp' },
  { name: 'Fertigstellungen seit Start', get: (c) => cum(c, (s) => s.completions), fmt: count, diff: 'pct' },
  { name: 'Im Bau', get: (c) => at(c)?.underConstruction ?? null, fmt: count, diff: 'pct' },
  { name: 'Sozialwohnungen', get: (c) => at(c)?.socialUnits ?? null, fmt: count, diff: 'pct' },
  { name: 'Mietbelastung ärmstes Fünftel', get: (c) => at(c)?.burdenQ[0] ?? null, fmt: (v) => pct(v), diff: 'pp', hint: 'laufende Verträge, nach Wohngeld' },
  { name: 'Mietbelastung bei Neuvermietung, ärmstes Fünftel', get: (c) => at(c)?.burdenNewQ[0] ?? null, fmt: (v) => pct(v), diff: 'pp' },
  { name: 'Ersparnis der Bestandsmieter pro Jahr', get: (c) => (at(c) ? at(c)!.savings * 12 : null), fmt: money, diff: 'abs', hint: 'gegenüber der Miete ohne Eingriffe' },
  { name: 'Kosten Stadt seit Start', get: (c) => cum(c, (s) => s.costCity), fmt: money, diff: 'abs' },
  { name: 'Wohngeld (Bund und Land) seit Start', get: (c) => cum(c, (s) => s.costWohngeld), fmt: money, diff: 'abs' },
];

function diffText(m: Metric, a: number, b: number) {
  const d = b - a;
  if (Math.abs(d) < 1e-9) return '±0';
  const sign = d > 0 ? '+' : '−';
  if (m.diff === 'pp') return `${sign}${fmt1(Math.abs(d) * 100)} Pp.`;
  if (m.diff === 'abs' || Math.abs(a) < 1e-9) return `${sign}${m.fmt(Math.abs(d))}`;
  return `${sign}${fmt1(Math.abs(d / a) * 100)} %`;
}

function CompareTable({ A, B }: { A: CitySim; B: CitySim }) {
  const ra = settingRows(A.settings), rb = settingRows(B.settings);
  const diffs = ra.map((r, i) => [r[0], r[1], rb[i][1]]).filter((r) => r[1] !== r[2]);
  return (
    <div className="cmp-body">
      <div className="cmp-col">
        <table className="cmp-table">
          <thead><tr><th>Kennzahl ({monthLabel(Math.min(A.view, B.view))})</th><th><i className="city-dot" style={{ background: CITY_COLOR.A }} />Stadt A</th><th><i className="city-dot" style={{ background: CITY_COLOR.B }} />Stadt B</th><th>B gegenüber A</th></tr></thead>
          <tbody>
            {METRICS.map((m) => {
              const a = m.get(A), b = m.get(B);
              return (
                <tr key={m.name} title={m.hint}>
                  <td>{m.name}</td>
                  <td>{a === null ? '–' : m.fmt(a)}</td>
                  <td>{b === null ? '–' : m.fmt(b)}</td>
                  <td className="diff">{a === null || b === null ? '–' : diffText(m, a, b)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="cmp-col narrow">
        <div className="chart-title">Was ist in B anders?</div>
        {diffs.length === 0
          ? <p className="note">Beide Städte haben dieselben Einstellungen. Wähle oben für Stadt B ein anderes Szenario oder ändere im Reiter „Stadt B“ die Regler.</p>
          : (
            <table className="cmp-table set">
              <thead><tr><th /><th>Stadt A</th><th>Stadt B</th></tr></thead>
              <tbody>{diffs.map((r) => <tr key={r[0]}><td>{r[0]}</td><td>{r[1]}</td><td>{r[2]}</td></tr>)}</tbody>
            </table>
          )}
        <p className="note">Beide Städte sind dieselbe Stadt mit denselben Zufallszahlen. Unterschiede entstehen nur durch die Einstellungen.</p>
      </div>
    </div>
  );
}

// ---------- Überlagerte Diagramme ----------
function lines(cs: CitySim[], keys: CityKey[], get: (s: MonthStats, t: number, all: MonthStats[]) => number, dashed = false) {
  return cs.map((c, i) => {
    const all = frameRange(c).frames.map((f) => f.stats);
    return { name: `Stadt ${keys[i]}`, tag: keys[i], color: CITY_COLOR[keys[i]], dashed, vals: all.map((s, t) => get(s, t, all)) };
  });
}

function CompareCharts({ A, B, table }: { A: CitySim; B: CitySim; table: boolean }) {
  const cs = [A, B], ks: CityKey[] = ['A', 'B'];
  const sa = at(A), sb = at(B);
  return <>
    <LineChart table={table} title="Angebotsmiete" sub="nettokalt, €/m²" fmt={fmt2} series={lines(cs, ks, (s) => s.offer)} />
    <LineChart table={table} title="Erfolglos Suchende" sub="seit mindestens 3 Monaten" yMin={0} fmt={count} series={lines(cs, ks, (s) => s.unsuccessful)} />
    <LineChart table={table} title="Fertigstellungen" sub="Wohnungen pro Jahr (gleitend)" yMin={0} fmt={count} series={lines(cs, ks, (_, t, all) => sum12(all, t, (x) => x.completions))} />
    {sa && sb && (
      <Bars table={table} title="Mietbelastung bei Neuvermietung" sub="nach Einkommensfünftel" cats={QN} catsLong={QN_LONG} fmt={(v) => pct(v, 0)} series={[
        { name: 'Stadt A', color: CITY_COLOR.A, values: sa.burdenNewQ },
        { name: 'Stadt B', color: CITY_COLOR.B, values: sb.burdenNewQ },
      ]} />
    )}
  </>;
}

export function CompareView() {
  const A = useStore((s) => s.cities.A), B = useStore((s) => s.cities.B);
  useStore((s) => s.version);
  const layer = useStore((s) => s.layer);
  const open = useStore((s) => s.chartsOpen);
  const [tab, setTab] = useState<'tabelle' | 'diagramme'>('tabelle');
  const [table, setTable] = useState(false);
  const renderers = useRef<Record<CityKey, CityRenderer | null>>({ A: null, B: null });
  // Gemeinsame Kamera: beide Renderer teilen dasselbe Objekt
  const cam = useMemo<Camera>(() => ({ x: 0, y: isoY(sharedCity.n / 2, sharedCity.n / 2), zoom: Math.max(0.22, Math.min(0.6, (window.innerWidth / 2) / 3600)) }), []);
  const l = layerById(layer);
  return (
    <div className="compare">
      <div className="compare-maps">
        <CompareMap k="A" cam={cam} renderers={renderers} />
        <CompareMap k="B" cam={cam} renderers={renderers} />
        <div className="compare-layer">
          <label>Kartenebene
            <select value={layer} onChange={(e) => { const x = layerById(e.target.value); useStore.getState().set({ layer: x.id, filter: { on: false, min: x.min ?? 0, max: x.max ?? 1 } }); }}>
              {LAYERS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </label>
          {l.id !== 'normal' && <Legend l={l} />}
        </div>
        <div className="compare-note">Beide Karten zeigen denselben Ausschnitt · Verschieben und Zoomen wirkt auf beide · 1 Wohnung im Modell = 4 echte</div>
      </div>
      <section className="bottom" aria-label="Vergleich">
        <div className="bottom-head">
          <div className="bottom-tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'tabelle'} className={tab === 'tabelle' && open ? 'on' : ''} onClick={() => { setTab('tabelle'); useStore.getState().set({ chartsOpen: true }); }}>A gegen B</button>
            <button role="tab" aria-selected={tab === 'diagramme'} className={tab === 'diagramme' && open ? 'on' : ''} onClick={() => { setTab('diagramme'); useStore.getState().set({ chartsOpen: true }); }}>Verläufe</button>
          </div>
          <span className="bottom-note">Lernmodell, keine Prognose</span>
          {open && tab === 'diagramme' && (
            <button className={table ? 'btn small on' : 'btn small'} onClick={() => setTable(!table)} title="Werte als Tabelle zeigen"><Table2 size={13} /> Tabelle</button>
          )}
          <button className="icon-btn small" aria-label={open ? 'Einklappen' : 'Ausklappen'} onClick={() => useStore.getState().set({ chartsOpen: !open })}>
            {open ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </button>
        </div>
        {open && (tab === 'tabelle'
          ? <div className="bottom-body tall"><CompareTable A={A} B={B} /></div>
          : <div className="bottom-body"><CompareCharts A={A} B={B} table={table} /></div>)}
      </section>
    </div>
  );
}
