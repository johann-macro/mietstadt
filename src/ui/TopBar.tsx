import { count, eurM2, money, pct } from './format';
import { cumulative, kpis } from './selectors';
import { CityKey, useStore } from './store';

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
      <div className="topbar-right">
        <button className="link-btn" onClick={() => useStore.getState().set({ showModel: true })}>So funktioniert das Modell</button>
        <button className="link-btn" onClick={() => useStore.getState().set({ showHelp: true })}>So spielst du</button>
      </div>
    </header>
  );
}

export function KpiStrip({ k }: { k: CityKey }) {
  const c = useStore((s) => s.cities[k]);
  useStore((s) => s.version);
  const v = kpis(c);
  const cumCity = cumulative(c, (x) => x.costCity), cumBL = cumulative(c, (x) => x.costWohngeld);
  const items: [string, string, string, string?][] = v ? [
    ['Ø Angebotsmiete', eurM2(v.offer), 'Durchschnitt der neu inserierten Wohnungen der letzten 6 Monate, einschließlich Neubau (nettokalt)'],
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
