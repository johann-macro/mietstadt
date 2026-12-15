import { Pause, Play, RotateCcw } from 'lucide-react';
import { K } from '../sim/params';
import { count, eurM2, money, pct } from './format';
import { cumulative, kpis } from './selectors';
import { CityKey, monthLabel, useStore } from './store';

export function TopBar() {
  const tab = useStore((s) => s.tab);
  const setTab = useStore((s) => s.setTab);
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-name">Mietstadt</span>
        <span className="brand-sub">Wohnungsmarkt-Simulator</span>
      </div>
      <nav className="tabs" role="tablist">
        {([['A', 'Stadt A'], ['B', 'Stadt B'], ['V', 'Vergleich']] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'tab on' : 'tab'} onClick={() => setTab(k)}>{label}</button>
        ))}
      </nav>
      <TimeControl />
      <div className="topbar-right">
        <button className="link-btn" onClick={() => useStore.getState().set({ showModel: true })}>So funktioniert das Modell</button>
        <button className="link-btn" onClick={() => useStore.getState().set({ showHelp: true })}>So spielst du</button>
      </div>
    </header>
  );
}

export function TimeControl() {
  const tab = useStore((s) => s.tab);
  const playing = useStore((s) => s.playing);
  const speed = useStore((s) => s.speed);
  const keys: CityKey[] = tab === 'V' ? ['A', 'B'] : [tab];
  const c = useStore((s) => s.cities[keys[0]]);
  const computed = useStore((s) => Math.min(...keys.map((k) => s.cities[k].frames.length)));
  const st = useStore.getState();
  return (
    <div className="time">
      <button className="icon-btn" title={playing ? 'Pause (Leertaste)' : 'Abspielen (Leertaste)'} aria-label={playing ? 'Pause' : 'Abspielen'}
        onClick={() => st.setPlaying(!playing)}>
        {playing ? <Pause size={16} /> : <Play size={16} />}
      </button>
      <div className="seg" role="group" aria-label="Geschwindigkeit">
        {([1, 4, 16] as const).map((v) => (
          <button key={v} className={speed === v ? 'on' : ''} onClick={() => st.setSpeed(v)} title={`${v} ${v === 1 ? 'Monat' : 'Monate'} pro Sekunde`}>{v}×</button>
        ))}
      </div>
      <span className="month mono">{monthLabel(c.view)}</span>
      <div className="timeline">
        <input type="range" min={0} max={K.MONTHS - 1} value={c.view} aria-label="Zeitleiste"
          onChange={(e) => {
            const t = +e.target.value;
            st.setPlaying(false);
            for (const k of keys) {
              const cc = useStore.getState().cities[k];
              if (t >= cc.frames.length) cc.client.send({ type: 'advance', upTo: t + 1 });
            }
            st.setView(tab === 'V' ? 'both' : keys[0], t);
          }} />
        <div className="timeline-computed" style={{ width: `${(computed / K.MONTHS) * 100}%` }} />
      </div>
      <button className="icon-btn" title="Neu starten (Ausgangszustand)" aria-label="Neu starten"
        onClick={() => { st.setPlaying(false); st.restart(tab === 'V' ? 'both' : keys[0]); }}>
        <RotateCcw size={15} />
      </button>
    </div>
  );
}

export function KpiStrip({ k }: { k: CityKey }) {
  const c = useStore((s) => s.cities[k]);
  useStore((s) => s.version);
  const v = kpis(c);
  const cumCity = cumulative(c, (x) => x.costCity), cumBL = cumulative(c, (x) => x.costWohngeld);
  const items: [string, string, string, string?][] = v ? [
    ['Ø Angebotsmiete', eurM2(v.offer), 'Durchschnitt der in diesem Monat inserierten Wohnungen (nettokalt)'],
    ['Ø Bestandsmiete', eurM2(v.stock), 'Durchschnitt aller laufenden Mietverträge (nettokalt)'],
    ['Erfolglos Suchende', count(v.unsuccessful), 'Haushalte, die seit mindestens 3 Monaten erfolglos eine Wohnung suchen'],
    ['Fertigstellungen / Jahr', count(v.completions12), 'Neu gebaute Wohnungen in den letzten 12 Monaten'],
    ['Leerstand', pct(v.vacancy), 'Anteil der Mietwohnungen, die gerade leer stehen oder inseriert sind'],
    ['Kosten Stadt', money(v.costYear), 'Förderung, Entschädigung und Zinsen: letzte 12 Monate und seit Start', money(cumCity)],
    ['Wohngeld (Bund und Land)', money(v.costYearBL), 'Wohngeld: letzte 12 Monate und seit Start. Zahlen Bund und Länder, nicht die Stadt.', money(cumBL)],
  ] : [];
  return (
    <div className="kpis">
      {items.map(([l, val, tip, cum]) => (
        <div className="kpi" key={l} title={tip}>
          <span className="kpi-label">{l}</span>
          {cum === undefined
            ? <span className="kpi-val mono">{val}</span>
            : <span className="kpi-val mono">{val}<small> / Jahr</small><span className="kpi-cum"> · {cum}<small> gesamt</small></span></span>}
        </div>
      ))}
      {!v && <span className="muted">Simulation wird vorbereitet …</span>}
    </div>
  );
}
