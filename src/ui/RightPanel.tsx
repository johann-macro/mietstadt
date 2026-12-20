// Rechtes Panel: Kartenebenen mit Legende, Filter, Inspektor für das gewählte Gebäude.
import { X } from 'lucide-react';
import { useEffect } from 'react';
import { BTYPE_NAMES, DISTRICT_NAMES, OWNER_NAMES, Owner, isResidential } from '../city/types';
import { BS, HT_NAMES } from '../sim/model';
import { K } from '../sim/params';
import { fmt0, fmt1, eurM2, pct } from './format';
import { LAYERS, LayerDef, SEQ, layerById } from './layers';
import { Section, Hint } from './LeftPanel';
import { PersonaPanel } from './PersonaPanel';
import { PERSONAS } from '../sim/personas';
import { CityKey, sharedCity, useStore } from './store';

export function Legend({ l }: { l: LayerDef }) {
  const filter = useStore((s) => s.filter);
  if (l.cats) return (
    <div className="legend legend-cats">
      {l.cats.map((c) => <span key={c.label}><i style={{ background: c.color }} />{c.label}</span>)}
      <span className="muted"><i style={{ background: '#b7b6b0' }} />nicht betroffen</span>
    </div>
  );
  if (!l.value) return null;
  const ticks = [l.min!, (l.min! + l.max!) / 2, l.max!];
  return (
    <div className="legend">
      <div className="legend-bar">{SEQ.map((c) => <span key={c} style={{ background: c }} />)}</div>
      <div className="legend-ticks">{ticks.map((t, i) => <span key={i}>{i === 2 ? '≥ ' : i === 0 ? '≤ ' : ''}{l.fmt!(t)}</span>)}</div>
      {l.filter && (
        <div className="filter">
          <label className="check">
            <input type="checkbox" checked={filter.on} onChange={(e) => useStore.getState().setFilter({ on: e.target.checked, ...(e.target.checked && !filter.on ? { min: l.min!, max: l.max! } : {}) })} />
            Nur Bereich zeigen <Hint text="Graut alle Gebäude aus, deren Wert außerhalb des gewählten Bereichs liegt." />
          </label>
          {filter.on && (
            <div className="filter-range">
              <span>{l.fmt!(filter.min)}</span>
              <input type="range" min={l.min} max={l.max} step={(l.max! - l.min!) / 50} value={filter.min} onChange={(e) => useStore.getState().setFilter({ min: Math.min(+e.target.value, filter.max) })} aria-label="Filter von" />
              <input type="range" min={l.min} max={l.max} step={(l.max! - l.min!) / 50} value={filter.max} onChange={(e) => useStore.getState().setFilter({ max: Math.max(+e.target.value, filter.min) })} aria-label="Filter bis" />
              <span>{l.fmt!(filter.max)}</span>
            </div>
          )}
        </div>
      )}
      <div className="legend-cats"><span className="muted"><i style={{ background: '#b7b6b0' }} />nicht betroffen</span></div>
    </div>
  );
}

export function RightPanel({ k }: { k: CityKey }) {
  const layer = useStore((s) => s.layer);
  const l = layerById(layer);
  const sel = useStore((s) => s.selected);
  const persona = useStore((s) => s.persona);
  return (
    <aside className="side right" aria-label="Personen, Karte und Details">
      <Section title="Personen begleiten" sub={PERSONAS[persona].short} onToggle={(v) => useStore.getState().set({ personaOpen: v })}>
        <PersonaPanel k={k} />
      </Section>
      <Section title="Kartenebenen" sub={l.name}>
        <div className="layers" role="radiogroup">
          {LAYERS.map((x) => (
            <button key={x.id} role="radio" aria-checked={x.id === layer} className={x.id === layer ? 'layer on' : 'layer'} onClick={() => useStore.getState().set({ layer: x.id, filter: { on: false, min: x.min ?? 0, max: x.max ?? 1 } })}>
              {x.name}
            </button>
          ))}
        </div>
        <p className="note">{l.explain}</p>
        <Legend l={l} />
      </Section>
      <Section title="Gebäude" sub={sel === null ? 'auf der Karte anklicken' : (sharedCity.buildings[sel].name ?? BTYPE_NAMES[sharedCity.buildings[sel].type])} reveal={sel !== null ? sel + 1 : undefined}>
        <Inspector k={k} />
      </Section>
    </aside>
  );
}

function Inspector({ k }: { k: CityKey }) {
  const sel = useStore((s) => s.selected);
  const c = useStore((s) => s.cities[k]);
  const ins = useStore((s) => s.inspect);
  useEffect(() => { if (sel !== null) useStore.getState().requestInspect(k, sel); }, [sel, c.view, c.frames.length > c.view, k]);
  if (sel === null) return <p className="empty">Klicke auf ein Gebäude, um Mieten, Bewohner und geltende Regeln zu sehen.</p>;
  const b = sharedCity.buildings[sel];
  const d = ins && ins.b === sel ? ins.data : null;
  const res = isResidential(b.type);
  const name = b.name ?? BTYPE_NAMES[b.type];
  const s = c.settings;
  const close = <button className="icon-btn small" aria-label="Auswahl aufheben" onClick={() => useStore.getState().select(null)}><X size={13} /></button>;
  if (!res) return (
    <div>
      <div className="insp-head"><div><div className="insp-title">{name}</div><div className="insp-sub">{DISTRICT_NAMES[b.district]}</div></div>{close}</div>
      <p className="note">Kein Wohngebäude. Es prägt die Lage der Umgebung (Arbeitsplätze, Einkaufen, Uni, Bahnhof).</p>
    </div>
  );
  if (!d) return <div><div className="insp-head"><div className="insp-title">{name}</div>{close}</div><p className="empty">Wird berechnet …</p></div>;
  const year = d.state === BS.DONE && b.planned ? K.START_YEAR + Math.floor(d.done / 12) : b.year;
  const stateText = d.state === BS.PLANNED ? 'freie Fläche' : d.state === BS.PERMIT ? 'Genehmigung läuft' : d.state === BS.BUILD ? 'im Bau' : '';
  const owner = d.ownerNow as Owner, orig = d.ownerOrig as Owner;
  const rules: string[] = [];
  if (d.state === BS.EXIST || d.state === BS.DONE) {
    if (d.social > 0) rules.push(`Sozialbindung: ${fmt0(d.social * 4)} Wohnungen zur Sozialmiete, nur mit Wohnberechtigungsschein, bis ${Math.floor(d.socialUntil)}.`);
    if (d.isNew) rules.push('Neubau: von Mietpreisbremse und Mietendeckel ausgenommen.');
    else {
      if (s.deckel.on) rules.push(`Mietendeckel: höchstens ${fmt1(s.deckel.cap)} €/m², Bestandsmieten eingefroren.`);
      else if (s.bremse.on) rules.push(`Mietpreisbremse: neue Verträge höchstens ${fmt0(s.bremse.pct)} % über Vergleichsmiete (${eurM2(d.vergleich)}), also ${eurM2(d.vergleich * (1 + s.bremse.pct / 100))}.`);
      rules.push('Kappungsgrenze: Bestandsmiete höchstens +15 % in 3 Jahren, nicht über die Vergleichsmiete.');
    }
    if (owner === Owner.Stadt) rules.push('Städtische Gesellschaft: Erhöhung höchstens 2 % pro Jahr, Vergabe nach Bedarf/Los.');
    if (owner === Owner.Genossenschaft) rules.push('Genossenschaft: Miete an Kosten orientiert (etwa 1 % pro Jahr), Vergabe nach Bedarf/Los.');
    if (owner >= Owner.KonzernA && owner <= Owner.KonzernC) rules.push('Konzern: erhöht, sobald es rechtlich erlaubt ist.');
    if (owner === Owner.Klein) rules.push('Kleinvermieter: erhöht seltener (nur etwa jedes zweite Mal, wenn erlaubt).');
  }
  const total = d.types.reduce((a: number, x: number) => a + x, 0);
  return (
    <div>
      <div className="insp-head">
        <div>
          <div className="insp-title">{name}</div>
          <div className="insp-sub">{DISTRICT_NAMES[b.district]} · {stateText || `Baujahr ${year}`} · {fmt0(d.units * 4)} Wohnungen</div>
        </div>
        {close}
      </div>
      <dl className="kv">
        <dt>Eigentümer</dt><dd className="txt">{OWNER_NAMES[owner]}</dd>
        {orig !== owner && <><dt>vorher</dt><dd className="txt">{OWNER_NAMES[orig]}</dd></>}
        {d.state !== BS.PLANNED && d.state !== BS.PERMIT && d.state !== BS.BUILD && <>
          <dt>Ø Bestandsmiete</dt><dd>{d.rentAvg ? eurM2(d.rentAvg) : '–'}</dd>
          <dt>Spanne</dt><dd>{d.rentAvg ? `${fmt1(d.rentMin)} – ${fmt1(d.rentMax)} €/m²` : '–'}</dd>
          <dt>Vergleichsmiete</dt><dd>{eurM2(d.vergleich)}</dd>
          <dt>Marktmiete (frei)</dt><dd>{eurM2(d.market)}</dd>
          <dt>Inseriert</dt><dd>{fmt0(d.listed * 4)} Whg.</dd>
          {d.listed > 0 && <><dt>Bewerber je Inserat</dt><dd>{fmt0(d.appsPerListing)}</dd></>}
          <dt>Leer / vom Markt</dt><dd>{fmt0(d.off * 4)} Whg.</dd>
          <dt>Ø Mietbelastung</dt><dd>{d.burdenAvg ? pct(d.burdenAvg, 0) : '–'}</dd>
          <dt>Ø Einkommen</dt><dd>{d.incomeAvg ? `${fmt0(d.incomeAvg)} €` : '–'}</dd>
          <dt>Zustand</dt><dd>{pct(d.condition, 0)}</dd>
        </>}
        {d.subsidized && <><dt>Gefördert</dt><dd className="txt">ja, mit Sozialbindung</dd></>}
      </dl>
      {total > 0 && (
        <div className="bars" aria-label="Haushalte im Gebäude">
          <div className="legend-title">Wer hier wohnt</div>
          {d.types.map((n: number, i: number) => n > 0 && (
            <div className="bar-row" key={i}><span>{HT_NAMES[i]}</span><span className="track"><span className="fill" style={{ width: `${(n / total) * 100}%` }} /></span><span className="mono">{fmt0(n * 4)}</span></div>
          ))}
        </div>
      )}
      {rules.length > 0 && (<><div className="legend-title" style={{ marginTop: 10 }}>Was hier gilt</div><ul className="rules">{rules.map((r) => <li key={r}>{r}</li>)}</ul></>)}
    </div>
  );
}
