// Linkes Panel: Markt-Regler, politische Instrumente, Szenarien.
import { ChevronDown, MousePointerClick } from 'lucide-react';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { SCENARIOS, Settings } from '../sim/params';
import { fmt0, fmt1 } from './format';
import { CityKey, monthLabel, sharedCity, useStore } from './store';

// Aufklappbarer Abschnitt; startet eingeklappt. reveal: öffnet ihn von außen (z. B. bei Gebäudeauswahl).
export function Section({ title, sub, children, open: open0 = false, reveal, onToggle }: { title: string; sub?: string; children: ReactNode; open?: boolean; reveal?: unknown; onToggle?: (open: boolean) => void }) {
  const [open, setOpenRaw] = useState(open0);
  const setOpen = (v: boolean) => { setOpenRaw(v); onToggle?.(v); };
  useEffect(() => { if (reveal !== undefined && reveal !== null && reveal !== false) setOpen(true); }, [reveal]);
  return (
    <section className={open ? 'sec open' : 'sec'}>
      <button className="sec-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="sec-title">{title}</span>
        {sub && !open && <span className="sec-sub">{sub}</span>}
        <ChevronDown size={15} />
      </button>
      {open && <div className="sec-body">{children}</div>}
    </section>
  );
}

export function Hint({ text }: { text: string }) {
  return <span className="hint" title={text} aria-label={text}>?</span>;
}

// Regler mit Verzögerung: während des Ziehens nur Anzeige, die Simulation rechnet nach kurzer Pause neu
function Slider({ label, hint, value, min, max, step, fmt, onCommit, tag }: {
  label: string; hint: string; value: number; min: number; max: number; step: number; fmt: (v: number) => string; onCommit: (v: number) => void; tag?: string;
}) {
  const [v, setV] = useState(value);
  const timer = useRef<number>(0);
  useEffect(() => setV(value), [value]);
  const change = (x: number) => {
    setV(x);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => onCommit(x), 350);
  };
  return (
    <div className="ctl">
      <div className="ctl-row">
        <span className="ctl-label">{label} <Hint text={hint} />{tag && <span className="tag">{tag}</span>}</span>
        <span className="ctl-val">{fmt(v)}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => change(+e.target.value)} aria-label={label} />
    </div>
  );
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button className={on ? 'switch on' : 'switch'} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

function Check({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="check">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} /> {label} {hint && <Hint text={hint} />}
    </label>
  );
}

function Instrument({ name, hint, on, onToggle, children }: { name: string; hint: string; on: boolean; onToggle: (v: boolean) => void; children?: ReactNode }) {
  return (
    <div className="instr">
      <div className="instr-head">
        <span className="instr-name">{name} <Hint text={hint} /></span>
        <Switch on={on} onChange={onToggle} label={name} />
      </div>
      {children && <div className={on ? 'instr-body' : 'instr-body off'}>{children}</div>}
    </div>
  );
}

function activePolicies(s: Settings): string {
  const on = [s.bremse.on && 'Bremse', s.deckel.on && 'Deckel', s.vergesellschaftung.on && 'Vergesellschaftung', s.foerderung.on && 'Förderung', s.wohngeld.on && 'Wohngeld'].filter(Boolean) as string[];
  return on.length ? on.join(', ') : 'keine Instrumente aktiv';
}

const eurK = (v: number) => `${fmt0(v / 1000)} Tsd. €`;

export function LeftPanel({ k }: { k: CityKey }) {
  const c = useStore((s) => s.cities[k]);
  const zoning = useStore((s) => s.zoning);
  const s = c.settings;
  const up = (patch: (s: Settings) => void) => {
    useStore.getState().updateSettings(k, (x) => { patch(x); return x; });
    flash(`Neu berechnet ab ${monthLabel(c.view + 1)}`);
  };
  return (
    <aside className="side" aria-label="Einstellungen">
      <Section title="Szenarien" sub={c.scenario === 'eigen' ? 'eigene Einstellungen' : SCENARIOS.find((x) => x.id === c.scenario)?.name}>
        {SCENARIOS.map((sc) => (
          <button key={sc.id} className={c.scenario === sc.id ? 'btn scenario on' : 'btn scenario'} onClick={() => { useStore.getState().loadScenario(k, sc.id); flash(`Szenario „${sc.name}“ geladen`); }}>
            <span className="sc-name">{sc.name}</span>
            <span className="sc-text">{sc.text}</span>
          </button>
        ))}
        {c.scenario === 'eigen' && <p className="note">Eigene Einstellungen aktiv.</p>}
      </Section>

      <Section title="Markt" sub={`Zins ${fmt1(s.zins)} % · Genehmigung ${fmt0(s.genehmigung)} Mon.`}>
        <Slider label="Zuzug" tag="A" hint="Wie viele neue Haushalte pro Jahr in die Stadt ziehen wollen, in Prozent des Bestands. Modellannahme." value={s.zuzug} min={0} max={6} step={0.1} fmt={(v) => `${fmt1(v)} % / Jahr`} onCommit={(v) => up((x) => { x.zuzug = v; })} />
        <Slider label="Einkommen" tag="A" hint="Jährliches Wachstum der Haushaltseinkommen. Modellannahme." value={s.einkommen} min={0} max={6} step={0.1} fmt={(v) => `${fmt1(v)} % / Jahr`} onCommit={(v) => up((x) => { x.einkommen = v; })} />
        <Slider label="Bauzins" hint="Zins für Baukredite. Standard 3 % (IW 2022: rund 3 % nach der Zinswende). Höherer Zins: Neubau rechnet sich seltener." value={s.zins} min={0.5} max={7} step={0.1} fmt={(v) => `${fmt1(v)} %`} onCommit={(v) => up((x) => { x.zins = v; })} />
        <Slider label="Baukosten" tag="A" hint="Kosten je m² Wohnfläche ohne Grundstück. Modellannahme." value={s.baukosten} min={2500} max={6000} step={100} fmt={(v) => `${fmt0(v)} €/m²`} onCommit={(v) => up((x) => { x.baukosten = v; })} />
        <Slider label="Bodenpreis" tag="A" hint="Grundstückskosten je m² Wohnfläche in mittlerer Lage; in guter Lage mehr. Modellannahme." value={s.boden} min={200} max={2500} step={50} fmt={(v) => `${fmt0(v)} €/m²`} onCommit={(v) => up((x) => { x.boden = v; })} />
        <Slider label="Genehmigungsdauer" tag="A" hint="Monate vom Bauantrag bis zum Baubeginn. Danach dauert der Bau 24 Monate. Modellannahme." value={s.genehmigung} min={3} max={36} step={1} fmt={(v) => `${fmt0(v)} Monate`} onCommit={(v) => up((x) => { x.genehmigung = v; })} />
      </Section>

      <Section title="Politik" sub={activePolicies(s)}>
        <Instrument name="Mietpreisbremse" hint="Neue Mietverträge dürfen höchstens X % über der ortsüblichen Vergleichsmiete liegen. Neubau ist ausgenommen. Nicht alle Vermieter halten sich daran." on={s.bremse.on} onToggle={(v) => up((x) => { x.bremse.on = v; })}>
          <Slider label="Aufschlag erlaubt" hint="Gesetzlich 10 % über der Vergleichsmiete." value={s.bremse.pct} min={0} max={30} step={1} fmt={(v) => `${fmt0(v)} %`} onCommit={(v) => up((x) => { x.bremse.pct = v; })} />
          <Slider label="Einhaltung" tag="A" hint="Anteil der Vermieter, die sich an die Bremse halten. Modellannahme." value={s.bremse.compliance} min={0} max={100} step={5} fmt={(v) => `${fmt0(v)} %`} onCommit={(v) => up((x) => { x.bremse.compliance = v; })} />
        </Instrument>

        <Instrument name="Mietendeckel" hint="Feste Obergrenze in €/m² für Wohnungen mit Baujahr vor 2014, Bestandsmieten eingefroren (nach Berliner Vorbild 2020). Neubau ausgenommen." on={s.deckel.on} onToggle={(v) => up((x) => { x.deckel.on = v; })}>
          <Slider label="Obergrenze" tag="A" hint="Höchstmiete je m². Modellannahme." value={s.deckel.cap} min={6} max={14} step={0.1} fmt={(v) => `${fmt1(v)} €/m²`} onCommit={(v) => up((x) => { x.deckel.cap = v; })} />
          <Check label="Absenkung zu hoher Mieten" hint="Mieten über 120 % der Obergrenze werden auf 120 % gesenkt." on={s.deckel.absenkung} onChange={(v) => up((x) => { x.deckel.absenkung = v; })} />
          <Slider label="Verkauf an Selbstnutzer" tag="A" hint="Anteil frei werdender gedeckelter Wohnungen, die verkauft statt vermietet werden. Modellannahme." value={s.deckel.verkauf} min={0} max={40} step={1} fmt={(v) => `${fmt0(v)} %`} onCommit={(v) => up((x) => { x.deckel.verkauf = v; })} />
          <Slider label="Vergabe unter der Hand" tag="A" hint="Anteil frei werdender gedeckelter Wohnungen, die nicht öffentlich inseriert, sondern an Bekannte weitergegeben werden. Neu Zugezogene sehen sie nicht. Modellannahme." value={s.deckel.inserate} min={0} max={60} step={5} fmt={(v) => `${fmt0(v)} %`} onCommit={(v) => up((x) => { x.deckel.inserate = v; })} />
          <Check label="Weniger Instandhaltung" hint="Vermieter sparen bei der Instandhaltung: Der Zustand verfällt doppelt so schnell." on={s.deckel.instandhaltung} onChange={(v) => up((x) => { x.deckel.instandhaltung = v; })} />
        </Instrument>

        <Instrument name="Vergesellschaftung" hint="Wohnungen großer Eigentümer gehen gegen Entschädigung an die städtische Gesellschaft. Dadurch entsteht keine einzige neue Wohnung." on={s.vergesellschaftung.on} onToggle={(v) => up((x) => { x.vergesellschaftung.on = v; })}>
          <Slider label="Ab Bestand (echte Whg.)" hint="Eigentümer mit mehr Wohnungen als diese Schwelle sind betroffen (Berliner Initiative: 3.000)." value={s.vergesellschaftung.schwelle} min={500} max={20000} step={500} fmt={(v) => fmt0(v)} onCommit={(v) => up((x) => { x.vergesellschaftung.schwelle = v; })} />
          <Slider label="Entschädigung" tag="A" hint="Anteil des Verkehrswerts (Jahresmiete × 22), den die Stadt zahlt. Modellannahme." value={s.vergesellschaftung.entschaedigung} min={10} max={100} step={5} fmt={(v) => `${fmt0(v)} % des Werts`} onCommit={(v) => up((x) => { x.vergesellschaftung.entschaedigung = v; })} />
          <Check label="Per Kredit finanzieren" hint="Die Stadt leiht sich die Entschädigung zum Bauzins. Die Zinsen erscheinen im Kostenzähler." on={s.vergesellschaftung.kredit} onChange={(v) => up((x) => { x.vergesellschaftung.kredit = v; })} />
        </Instrument>

        <Instrument name="Neubauförderung" hint="Zuschuss je Sozialwohnung. Dafür gilt für die Bindungsdauer eine Sozialmiete. Investoren wählen die Förderung nur, wenn sie sich für sie lohnt." on={s.foerderung.on} onToggle={(v) => up((x) => { x.foerderung.on = v; })}>
          <Slider label="Zuschuss je Wohnung" tag="A" hint="Je echte Wohnung, gezahlt von der Stadt bei Baubeginn. Modellannahme." value={s.foerderung.zuschuss} min={0} max={300000} step={10000} fmt={eurK} onCommit={(v) => up((x) => { x.foerderung.zuschuss = v; })} />
          <Slider label="Bindungsdauer" hint="So lange gilt die Sozialmiete. Längere Bindung macht die Förderung für Investoren unattraktiver." value={s.foerderung.bindung} min={15} max={40} step={1} fmt={(v) => `${fmt0(v)} Jahre`} onCommit={(v) => up((x) => { x.foerderung.bindung = v; })} />
        </Instrument>

        <div className="instr">
          <div className="instr-head">
            <span className="instr-name">Bauland <Hint text="Freie Flächen als Bauland ausweisen. Investoren entscheiden selbst, ob sich Bauen lohnt. Politik kann Bauen ermöglichen, aber nicht befehlen." /></span>
          </div>
          <div className="instr-body">
            <button className={zoning ? 'btn on full' : 'btn full'} onClick={() => useStore.getState().set({ zoning: !zoning })}>
              <MousePointerClick size={13} /> {zoning ? 'Fertig: Flächen anklicken beendet' : 'Flächen auf der Karte anklicken'}
            </button>
            {([['flaeche', 'Freie Flächen'], ['nachverdichtung', 'Nachverdichtung in Höfen']] as const).map(([kind, head]) => (
              <div className="parcels" key={kind}>
                <div className="legend-title">{head}</div>
                {sharedCity.parcels.filter((p) => p.kind === kind).map((p) => (
                  <Check key={p.id} label={p.name} on={s.bauland.includes(p.id)} onChange={(v) => up((x) => { x.bauland = v ? [...x.bauland, p.id].sort((a, b) => a - b) : x.bauland.filter((q) => q !== p.id); })} />
                ))}
              </div>
            ))}
            <p className="note">Dazu kommen {sharedCity.parcels.filter((p) => p.kind === 'luecke').reduce((a, p) => a + p.tiles.length, 0)} Baulücken in der Stadt. Sie sind schon Bauland; ob dort gebaut wird, hängt nur davon ab, ob es sich rechnet.</p>
            <Check label="Genehmigungen beschleunigen" hint="Halbiert die Genehmigungsdauer (mehr Personal im Bauamt)." on={s.beschleunigen} onChange={(v) => up((x) => { x.beschleunigen = v; })} />
          </div>
        </div>

        <Instrument name="Wohngeld" hint="Haushalte mit geringem Einkommen und hoher Mietbelastung bekommen einen Zuschuss. Bezahlt von Bund und Land." on={s.wohngeld.on} onToggle={(v) => up((x) => { x.wohngeld.on = v; })}>
          <Slider label="Ab Mietbelastung" hint="Wohngeld gibt es, wenn die Miete mehr als diesen Anteil des Einkommens ausmacht." value={s.wohngeld.grenze} min={20} max={45} step={1} fmt={(v) => `${fmt0(v)} %`} onCommit={(v) => up((x) => { x.wohngeld.grenze = v; })} />
        </Instrument>
      </Section>
      <p className="note pad">Lernmodell, keine Prognose. Mit [A] markierte Werte sind Modellannahmen.</p>
    </aside>
  );
}

// kurze Rückmeldung oben auf der Karte
let flashTimer = 0;
export function flash(text: string) {
  useStore.getState().set({ toast: text } as any);
  window.clearTimeout(flashTimer);
  flashTimer = window.setTimeout(() => useStore.getState().set({ toast: null } as any), 2200);
}
