// Persona Lena: Auszubildende mit 1.100 € netto sucht ihre erste eigene Wohnung.
import { UserRound, X } from 'lucide-react';
import { useMemo } from 'react';
import { Marker } from '../render/renderer';
import { LenaFrame } from '../sim/engine';
import { fmt2, pct } from './format';
import { CityKey, CitySim, monthLabel, sharedCity, useStore } from './store';

export function lenaHistory(c: CitySim): LenaFrame[] {
  const out: LenaFrame[] = [];
  const end = Math.min(c.view, c.frames.length - 1);
  for (let t = 0; t <= end; t++) { const l = c.frames[t]?.lena; if (l) out.push(l); }
  return out;
}

// Markierungen auf der Karte: Bewerbungen dieses Monats, gefundene Wohnung
export function useLenaMarkers(k: CityKey): Marker[] | undefined {
  const on = useStore((s) => s.lenaOn);
  const c = useStore((s) => s.cities[k]);
  return useMemo(() => {
    if (!on) return undefined;
    const hist = lenaHistory(c);
    const last = hist[hist.length - 1];
    if (!last) return [];
    const at = (b: number) => { const B = sharedCity.buildings[b]; return { x: B.x + B.ox + B.w / 2 - 0.5, y: B.y + B.oy + B.d / 2 - 0.5 }; };
    const home = [...hist].reverse().find((l) => l.foundB >= 0);
    if (home) return [{ ...at(home.foundB), kind: 'home' as const }];
    if (last.t !== Math.min(c.view, c.frames.length - 1)) return [];
    return last.appliedB.map((b) => ({ ...at(b), kind: 'reject' as const }));
  }, [on, c]);
}

export function LenaCard({ k }: { k: CityKey }) {
  const on = useStore((s) => s.lenaOn);
  const c = useStore((s) => s.cities[k]);
  if (!on) return null;
  const hist = lenaHistory(c);
  const found = hist.find((l) => l.status === 'gefunden');
  const gaveUp = hist.find((l) => l.status === 'aufgegeben');
  const applied = hist.reduce((a, l) => a + l.applied.length, 0);
  const rejected = hist.reduce((a, l) => a + (l.status === 'gefunden' ? l.applied.length - 1 : l.applied.length), 0);
  const months = found ? found.t + 1 : gaveUp ? gaveUp.t + 1 : hist.length;
  const B = found ? sharedCity.buildings[found.foundB] : null;
  // Bewerbungen pro Monat als Mini-Balken
  const bars = hist.filter((l) => l.status !== 'wohnt').slice(0, 24);
  const maxA = Math.max(4, ...bars.map((l) => l.applied.length));
  let status: string;
  if (found) status = `Hat nach ${months} ${months === 1 ? 'Monat' : 'Monaten'} eine Wohnung gefunden (${monthLabel(found.t)}).`;
  else if (gaveUp) status = `Hat die Suche nach ${months} Monaten ohne Erfolg aufgegeben.`;
  else if (hist.length) status = `Sucht seit ${months} ${months === 1 ? 'Monat' : 'Monaten'}.`;
  else status = 'Beginnt im ersten Monat zu suchen. Starte die Simulation.';
  return (
    <div className="lena-card" role="region" aria-label="Lena">
      <div className="lena-head">
        <h4><UserRound size={15} /> Lena</h4>
        <button className="icon-btn small" aria-label="Lena ausblenden" onClick={() => useStore.getState().set({ lenaOn: false })}><X size={12} /></button>
      </div>
      <div className="lena-sub">Auszubildende, 1.100 € netto im Monat, sucht ihre erste eigene Wohnung (zahlt höchstens 40 % des Einkommens Kaltmiete, Modellannahme)</div>
      <p className="lena-status">{status}</p>
      <dl className="kv">
        <dt>Bewerbungen</dt><dd>{applied}</dd>
        <dt>Absagen</dt><dd>{rejected}</dd>
        {found && <><dt>Miete</dt><dd>{fmt2(found.rent)} €/m²</dd></>}
        {found && <><dt>Anteil am Einkommen</dt><dd>{pct(found.burden, 0)}</dd></>}
        {B && <><dt>Wohnt in</dt><dd className="txt">{B.name ?? 'Mehrfamilienhaus'}</dd></>}
      </dl>
      {bars.length > 1 && (
        <div className="lena-bars" aria-label="Bewerbungen pro Monat">
          {bars.map((l) => (
            <span key={l.t} title={`${monthLabel(l.t)}: ${l.applied.length} Bewerbungen${l.status === 'gefunden' ? ', Zusage' : ''}`}
              className={l.status === 'gefunden' ? 'ok' : ''} style={{ height: `${Math.max(2, (l.applied.length / maxA) * 26)}px` }} />
          ))}
        </div>
      )}
      <div className="lena-legend">{found ? 'Gelber Punkt: Lenas Wohnung' : 'Rote Punkte: Bewerbungen in diesem Monat'}</div>
    </div>
  );
}
