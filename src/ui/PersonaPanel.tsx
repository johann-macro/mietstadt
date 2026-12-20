// Begleitfiguren: Steckbrief, aktuelle Lage, Verlauf und Markierungen auf der Karte.
import { useMemo } from 'react';
import { BTYPE_NAMES, DISTRICT_NAMES } from '../city/types';
import { Marker } from '../render/renderer';
import { PersonaFrame } from '../sim/engine';
import { PERSONAS, PersonaDef } from '../sim/personas';
import { fmt0, fmt1, pct } from './format';
import { Portrait } from './Portrait';
import { CityKey, CitySim, monthLabel, sharedCity, useStore } from './store';

export function personaHistory(c: CitySim, i: number): PersonaFrame[] {
  const out: PersonaFrame[] = [];
  const end = Math.min(c.view, c.frames.length - 1);
  for (let t = 0; t <= end; t++) { const p = c.frames[t]?.personas?.[i]; if (p) out.push(p); }
  return out;
}

const at = (b: number) => { const B = sharedCity.buildings[b]; return { x: B.x + B.ox + B.w / 2 - 0.5, y: B.y + B.oy + B.d / 2 - 0.5 }; };

// Markierungen: Bewerbungen dieses Monats (rot), Zusage/Wohnung (gelb)
export function usePersonaMarkers(k: CityKey): Marker[] | undefined {
  const on = useStore((s) => s.personaOn && s.personaOpen);
  const i = useStore((s) => s.persona);
  const c = useStore((s) => s.cities[k]);
  const f = c.frames[Math.min(c.view, c.frames.length - 1)];
  return useMemo(() => {
    if (!on || !f) return undefined;
    const p = f.personas?.[i];
    if (!p) return [];
    const out: Marker[] = p.appliedB.filter((b) => b !== p.foundB).map((b) => ({ ...at(b), kind: 'reject' as const }));
    if (p.homeB >= 0) out.push({ ...at(p.homeB), kind: 'home' as const });
    return out;
  }, [on, i, f]);
}

const burdenOf = (p: PersonaFrame) => (p.home >= 0 && p.income > 0 ? (p.rent * p.size - p.wg) / p.income : NaN);
const nameOfB = (b: number) => { const B = sharedCity.buildings[b]; return `${B.name ?? BTYPE_NAMES[B.type]}, ${DISTRICT_NAMES[B.district]}`; };

interface Ev { t: number; text: string; tone?: 'good' | 'bad' }
function events(def: PersonaDef, hist: PersonaFrame[]): Ev[] {
  const out: Ev[] = [];
  let prev: PersonaFrame | null = null;
  for (const p of hist) {
    if (!prev) {
      out.push({ t: p.t, text: p.status === 'sucht' ? (p.home >= 0 ? 'Beginnt, eine größere Wohnung zu suchen.' : 'Beginnt die Wohnungssuche.') : `Wohnt ${p.size} m² zu ${fmt1(p.rent)} €/m² (${fmt0(p.rent * p.size)} € kalt).` });
    } else {
      if (p.status === 'gefunden') out.push({ t: p.t, tone: 'good', text: `Zusage nach ${p.applied.length} Bewerbungen in diesem Monat: ${p.size} m², ${fmt1(p.rent)} €/m² (${fmt0(p.rent * p.size)} € kalt) im Haus ${nameOfB(p.foundB)}.` });
      else if (p.status === 'aufgegeben' && prev.status === 'sucht') out.push({ t: p.t, tone: 'bad', text: p.home >= 0 ? `Gibt nach ${prev.search} Monaten auf und bleibt in der bisherigen Wohnung.` : `Gibt nach ${prev.search} Monaten auf. ${def.id === 'lena' ? 'Bleibt bei den Eltern.' : def.id === 'sandra' ? 'Bleibt mit ihrem Sohn bei ihrer Mutter.' : 'Bleibt, wo sie ist.'}` });
      else if (p.status === 'sucht' && prev.status !== 'sucht') out.push({ t: p.t, tone: 'bad', text: p.home >= 0 && burdenOf(prev) > def.maxBurden ? 'Die Miete ist zu hoch geworden: sucht eine günstigere Wohnung.' : 'Sucht wieder eine Wohnung.' });
      if (p.home >= 0 && prev.home === p.home && p.rent > prev.rent * 1.003) out.push({ t: p.t, tone: 'bad', text: `Mieterhöhung auf ${fmt1(p.rent)} €/m² (+${fmt0((p.rent - prev.rent) * p.size)} € im Monat).` });
      if (p.home >= 0 && prev.home === p.home && p.rent < prev.rent * 0.997) out.push({ t: p.t, tone: 'good', text: `Miete sinkt auf ${fmt1(p.rent)} €/m².` });
      if (p.wg > 0 && !(prev.wg > 0)) out.push({ t: p.t, tone: 'good', text: `Bekommt Wohngeld: ${fmt0(p.wg)} € im Monat.` });
      if (!(p.wg > 0) && prev.wg > 0) out.push({ t: p.t, text: 'Bekommt kein Wohngeld mehr.' });
    }
    prev = p;
  }
  return out;
}

function BurdenLine({ hist, def }: { hist: PersonaFrame[]; def: PersonaDef }) {
  const W = 280, H = 96, L = 4, R = 30, T = 6, B = 16;
  const ys = hist.map(burdenOf);
  const max = Math.max(0.5, ...ys.filter((v) => !isNaN(v)).map((v) => v + 0.05));
  const x = (t: number) => L + (t / 179) * (W - L - R);
  const y = (v: number) => H - B - (v / max) * (H - T - B);
  let d = '', pen = false;
  hist.forEach((p, k) => { const v = ys[k]; if (isNaN(v)) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(v).toFixed(1)}`; pen = true; });
  const refs = Math.abs(def.maxBurden - 0.3) < 0.04 ? [def.maxBurden] : [0.3, def.maxBurden];
  return (
    <svg className="p-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Anteil der Kaltmiete am Einkommen im Verlauf">
      <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} className="base" />
      {refs.map((g) => (
        <g key={g}>
          <line x1={L} x2={W - R} y1={y(g)} y2={y(g)} className={g === def.maxBurden ? 'ref max' : 'ref'} />
          <text x={W - R + 4} y={y(g) + 3}>{pct(g, 0)}</text>
        </g>
      ))}
      {[0, 60, 120, 179].map((t) => <text key={t} x={x(t)} y={H - 3} textAnchor={t === 0 ? 'start' : t === 179 ? 'end' : 'middle'}>{monthLabel(t).split(' ')[1]}</text>)}
      <path d={d} className="line" />
      {hist.length > 0 && !isNaN(ys[ys.length - 1]) && <circle cx={x(hist[hist.length - 1].t)} cy={y(ys[ys.length - 1])} r="3.5" className="dot" />}
    </svg>
  );
}

export function PersonaPanel({ k }: { k: CityKey }) {
  const i = useStore((s) => s.persona);
  const on = useStore((s) => s.personaOn);
  const c = useStore((s) => s.cities[k]);
  const def = PERSONAS[i];
  const hist = useMemo(() => personaHistory(c, i), [c, i]);
  const evs = useMemo(() => events(def, hist), [def, hist]);
  const cur = hist[hist.length - 1];
  const applied = hist.reduce((a, p) => a + p.applied.length, 0);
  const found = hist.filter((p) => p.status === 'gefunden').length;
  const rejected = applied - found;
  const searching = cur?.status === 'sucht';
  const b = cur ? burdenOf(cur) : NaN;
  let head: string;
  if (!cur) head = 'Startet mit dem ersten Monat. Drücke auf Abspielen.';
  else if (searching) head = `Sucht seit ${cur.search + 1} ${cur.search === 0 ? 'Monat' : 'Monaten'}${cur.home >= 0 ? ' (wohnt noch in der alten Wohnung)' : ''}.`;
  else if (cur.home >= 0) head = b > def.maxBurden ? 'Wohnt, zahlt aber mehr als sie sich leisten können.' : 'Wohnt.';
  else head = 'Hat die Suche aufgegeben.';
  if (cur && cur.home >= 0 && !searching) head = b > def.maxBurden ? `Wohnt, aber die Miete frisst ${pct(b, 0)} des Einkommens.` : `Wohnt und zahlt ${pct(b, 0)} des Einkommens.`;

  return (
    <div className="persona">
      <div className="p-pick" role="tablist" aria-label="Person wählen">
        {PERSONAS.map((p, n) => (
          <button key={p.id} role="tab" aria-selected={n === i} className={n === i ? 'on' : ''} onClick={() => useStore.getState().set({ persona: n })} title={p.name}>
            <Portrait p={p} size={44} />
            <span>{p.short}</span>
          </button>
        ))}
      </div>

      <div className="p-card">
        <Portrait p={def} size={84} />
        <div className="p-id">
          <h3>{def.name}</h3>
          <div className="p-role">{def.id === 'yilmaz' ? '' : `${def.age} Jahre · `}{def.role}</div>
          <div className="p-role">{def.household}</div>
        </div>
      </div>

      <dl className="kv p-facts">
        <dt>Einkommen</dt><dd>{fmt0(cur?.income ?? def.income)} € netto</dd>
        <dt>Mietgrenze</dt><dd>{pct(def.maxBurden, 0)} des Einkommens</dd>
        <dt>Sucht</dt><dd className="txt">{def.wants}</dd>
        <dt>Ausgangslage</dt><dd className="txt">{def.now}</dd>
      </dl>

      <div className={searching ? 'p-status warn' : cur?.status === 'aufgegeben' || b > def.maxBurden ? 'p-status bad' : 'p-status'}>
        <span className="p-month">{monthLabel(c.view)}</span>{head}
      </div>

      {cur && (
        <dl className="kv">
          {cur.home >= 0 && <>
            <dt>Wohnung</dt><dd className="txt">{nameOfB(cur.homeB)}</dd>
            <dt>Größe</dt><dd>{cur.size} m²</dd>
            <dt>Kaltmiete</dt><dd>{fmt1(cur.rent)} €/m² · {fmt0(cur.rent * cur.size)} €</dd>
            {cur.wg > 0 && <><dt>Wohngeld</dt><dd>{fmt0(cur.wg)} €</dd></>}
            <dt>Anteil am Einkommen</dt><dd>{pct(b, 0)}</dd>
          </>}
          <dt>Bewerbungen</dt><dd>{applied}</dd>
          <dt>Absagen</dt><dd>{rejected}</dd>
        </dl>
      )}

      {hist.length > 1 && (
        <>
          <div className="legend-title">Anteil der Kaltmiete am Einkommen <span className="muted">(gestrichelt rot: {pct(def.maxBurden, 0)}, mehr geht nicht)</span></div>
          <BurdenLine hist={hist} def={def} />
        </>
      )}

      {evs.length > 0 && (
        <>
          <div className="legend-title">Was passiert ist</div>
          <ol className="p-events">
            {evs.slice(-7).reverse().map((e, n) => (
              <li key={n} className={e.tone ?? ''}><span>{monthLabel(e.t)}</span>{e.text}</li>
            ))}
          </ol>
        </>
      )}

      <label className="check">
        <input type="checkbox" checked={on} onChange={(e) => useStore.getState().set({ personaOn: e.target.checked })} />
        Auf der Karte zeigen (rot: Bewerbungen, gelb: Wohnung)
      </label>
      <p className="note">Ausgedachte Figuren. Einkommen und Wünsche sind Modellannahmen, nur Lenas 1.100 € netto sind vorgegeben. Ihr Einkommen bleibt während der Ausbildung gleich, die anderen wachsen mit dem Regler „Einkommen“.</p>
    </div>
  );
}
