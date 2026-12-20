// Diagrammleiste unter der Karte: Reiter, ein-/ausklappbar, Tabellenansicht.
import { ChevronDown, ChevronUp, Table2 } from 'lucide-react';
import { useState } from 'react';
import { BurdenGroup, CostGroup, MarketGroup, SearchGroup, WinnersGroup } from './charts/Charts';
import { CityKey, useStore } from './store';

const TABS = [
  ['markt', 'Markt'],
  ['suche', 'Suche und Bauen'],
  ['belastung', 'Mietbelastung'],
  ['wer', 'Gewinner und Verlierer'],
  ['kosten', 'Kosten'],
] as const;
type TabId = (typeof TABS)[number][0];

export function ChartsPanel({ k }: { k: CityKey }) {
  const open = useStore((s) => s.chartsOpen);
  const c = useStore((s) => s.cities[k]);
  useStore((s) => s.version);
  const [tab, setTab] = useState<TabId>('markt');
  const [table, setTable] = useState(false);
  const wg = c.settings.wohngeld.on ? c.settings.wohngeld.grenze / 100 : null;
  return (
    <section className="bottom" aria-label="Diagramme">
      <div className="bottom-head">
        <div className="bottom-tabs" role="tablist">
          {TABS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id && open ? 'on' : ''}
              onClick={() => { setTab(id); useStore.getState().set({ chartsOpen: true }); }}>{label}</button>
          ))}
        </div>
        <span className="bottom-note">1 Wohnung im Modell = 4 echte · Lernmodell, keine Prognose</span>
        {open && (
          <button className={table ? 'btn small on' : 'btn small'} onClick={() => setTable(!table)} title="Werte als Tabelle zeigen">
            <Table2 size={13} /> Tabelle
          </button>
        )}
        <button className="icon-btn small" aria-label={open ? 'Diagramme einklappen' : 'Diagramme ausklappen'} title={open ? 'Einklappen' : 'Ausklappen'}
          onClick={() => useStore.getState().set({ chartsOpen: !open })}>
          {open ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
        </button>
      </div>
      {open && (
        <div className="bottom-body">
          {tab === 'markt' && <MarketGroup c={c} table={table} />}
          {tab === 'suche' && <SearchGroup c={c} table={table} />}
          {tab === 'belastung' && <BurdenGroup c={c} table={table} grenze={wg} />}
          {tab === 'wer' && <WinnersGroup c={c} table={table} />}
          {tab === 'kosten' && <CostGroup c={c} table={table} />}
        </div>
      )}
    </section>
  );
}
