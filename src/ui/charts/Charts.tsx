// Diagramme der Stadt: Angebot und Nachfrage, Zeitverläufe, Verteilung, Gewinner und Verlierer, Kosten.
import { useState } from 'react';
import { BIN0, BINS, BINW, HT_NAMES, MonthStats } from '../../sim/model';
import { K } from '../../sim/params';
import { count, fmt0, fmt1, fmt2, money, pct } from '../format';
import { CitySim, monthLabel } from '../store';
import { C1, C2, C3, ChartCard, GRID, INK, LegendItem, MUTED, PAD, Table, Tip, XAxis, YAxis, lin, niceMax, niceTicks, useSize } from './kit';

export const QN = ['1. Fünftel', '2.', '3.', '4.', '5. Fünftel'];
export const QN_LONG = ['ärmstes Fünftel', '2. Fünftel', '3. Fünftel', '4. Fünftel', 'reichstes Fünftel'];
const yearTicks = [0, 36, 72, 108, 144, 179];
const yearLabel = (t: number) => String(K.START_YEAR + Math.floor(t / 12));

export function frameRange(c: CitySim) {
  const end = Math.min(c.view, c.frames.length - 1);
  return { end, frames: c.frames.slice(0, end + 1) };
}

// ---------- Angebot und Nachfrage ----------
export function SupplyDemand({ c, table }: { c: CitySim; table: boolean }) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const [hx, setHx] = useState<number | null>(null);
  const { end } = frameRange(c);
  if (end < 0) return <ChartCard title="Angebot und Nachfrage">{null}</ChartCard>;
  // Mittel der letzten 3 Monate gegen Zufallsrauschen
  const fr = c.frames.slice(Math.max(0, end - 2), end + 1).map((f) => f.stats);
  const avg = (k: 'demand' | 'supply' | 'supplyMarket') => Array.from({ length: BINS }, (_, i) => fr.reduce((s, x) => s + (x[k][i] ?? 0), 0) / fr.length);
  const dem = avg('demand'), sup = avg('supply'), supM = avg('supplyMarket');
  const price = (i: number) => BIN0 + i * BINW;
  // Nachfrage: Suchende, die mindestens p zahlen können; Angebot: Inserate bis p
  const D: number[] = [], S: number[] = [], SM: number[] = [];
  let acc = 0;
  for (let i = BINS - 1; i >= 0; i--) { acc += dem[i]; D[i] = acc; }
  acc = 0; let accM = 0;
  for (let i = 0; i < BINS; i++) { acc += sup[i]; accM += supM[i]; S[i] = acc; SM[i] = accM; }
  const st = fr[fr.length - 1];
  const capOn = st.cap > 0;
  const pRef = capOn ? st.cap : st.offer;
  const iRef = Math.min(BINS - 1, Math.max(0, Math.round((pRef - BIN0) / BINW)));
  const gap = Math.max(0, D[iRef] - S[iRef]);
  const showM = SM.some((v, i) => Math.abs(v - S[i]) > 0.5 * K.SCALE);
  const x0 = 5, x1 = 20;
  const iA = Math.round((x0 - BIN0) / BINW), iB = Math.round((x1 - BIN0) / BINW);
  const ymax = niceMax(Math.max(D[iA], S[iB], showM ? SM[iB] : 0));
  const pad = { ...PAD, l: 48 };
  const x = lin(x0, x1, pad.l, w - pad.r), y = lin(0, ymax, h - pad.b, pad.t);
  const path = (arr: number[]) => arr.slice(iA, iB + 1).map((v, j) => `${j ? 'L' : 'M'}${x(price(iA + j)).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const hi = hx === null ? null : Math.min(iB, Math.max(iA, Math.round((hx - BIN0) / BINW)));
  const title = 'Angebot und Nachfrage';
  const sub = capOn
    ? `Am Deckel (${fmt2(st.cap)} €/m²): ${count(D[iRef])} Suchende könnten zahlen, ${count(S[iRef])} Wohnungen werden angeboten`
    : `Bei ${fmt2(st.offer)} €/m² (Ø Angebotsmiete): ${count(D[iRef])} Suchende könnten zahlen, ${count(S[iRef])} Wohnungen werden angeboten`;
  const legend = <>
    <LegendItem color={C2} label="Nachfrage: Suchende, die mindestens diesen Preis zahlen können" />
    <LegendItem color={C1} label="Angebot: Inserate bis zu diesem Preis" />
    {showM && <LegendItem color={C3} dashed label="Angebot ohne Eingriffe" />}
  </>;
  if (table) return (
    <ChartCard title={title} sub={sub} legend={legend} table={
      <Table head={['€/m²', 'Nachfrage', 'Angebot', ...(showM ? ['ohne Eingriffe'] : [])]}
        rows={Array.from({ length: (iB - iA) / 2 + 1 }, (_, k) => iA + k * 2).map((i) => [fmt1(price(i)), count(D[i]), count(S[i]), ...(showM ? [count(SM[i])] : [])])} />
    }>{null}</ChartCard>
  );
  return (
    <ChartCard title={title} sub={sub} legend={legend}>
      <div className="chart-box" ref={ref} onMouseLeave={() => setHx(null)}
        onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHx(x0 + ((e.clientX - r.left - pad.l) / (w - pad.l - pad.r)) * (x1 - x0)); }}>
        <svg width={w} height={h} role="img" aria-label={`${title}. ${sub}`}>
          <YAxis ticks={niceTicks(0, ymax, 3)} y={y} x0={pad.l} x1={w - pad.r} fmt={(v) => count(v)} />
          <XAxis ticks={[6, 8, 10, 12, 14, 16, 18, 20]} x={x} y0={h - pad.b} fmt={(v) => `${v} €`} />
          {/* Lücke = Wohnungsmangel am Referenzpreis */}
          <rect x={x(price(iRef)) - 5} width={10} y={y(D[iRef])} height={Math.max(0, y(S[iRef]) - y(D[iRef]))} fill={INK} opacity={0.12} />
          <line x1={x(price(iRef))} x2={x(price(iRef))} y1={pad.t} y2={h - pad.b} stroke={capOn ? INK : MUTED} strokeWidth={capOn ? 1.5 : 1} strokeDasharray={capOn ? undefined : '3 3'} />
          <text x={x(price(iRef)) + 4} y={pad.t + 9} style={{ fill: INK }}>{capOn ? 'Deckel' : 'Ø Angebotsmiete'}</text>
          {showM && <path d={path(SM)} fill="none" stroke={C3} strokeWidth={2} strokeDasharray="5 4" />}
          <path d={path(D)} fill="none" stroke={C2} strokeWidth={2} />
          <path d={path(S)} fill="none" stroke={C1} strokeWidth={2} />
          {gap > 0 && (
            <g>
              <line x1={x(price(iRef)) - 7} x2={x(price(iRef)) + 7} y1={y(D[iRef])} y2={y(D[iRef])} stroke={INK} strokeWidth={1.5} />
              <line x1={x(price(iRef)) - 7} x2={x(price(iRef)) + 7} y1={y(S[iRef])} y2={y(S[iRef])} stroke={INK} strokeWidth={1.5} />
              <text x={x(price(iRef)) + 10} y={(y(D[iRef]) + y(S[iRef])) / 2 + 3} style={{ fill: INK }}>Wohnungsmangel {count(gap)}</text>
            </g>
          )}
          {hi !== null && <line x1={x(price(hi))} x2={x(price(hi))} y1={pad.t} y2={h - pad.b} stroke={MUTED} strokeWidth={1} />}
          {hi !== null && [[D, C2], [S, C1]].map(([arr, col], k) => <circle key={k} cx={x(price(hi))} cy={y((arr as number[])[hi])} r={4} fill={col as string} stroke="#fbfaf7" strokeWidth={2} />)}
        </svg>
        {hi !== null && (
          <Tip x={x(price(hi))} y={pad.t} w={w}>
            <b>{fmt1(price(hi))} €/m²</b>
            <div>Nachfrage: {count(D[hi])} Haushalte</div>
            <div>Angebot: {count(S[hi])} Wohnungen</div>
            {showM && <div>ohne Eingriffe: {count(SM[hi])}</div>}
          </Tip>
        )}
      </div>
    </ChartCard>
  );
}

// ---------- Zeitverlauf (Linien) ----------
interface Series { name: string; color: string; get: (s: MonthStats, t: number, all: MonthStats[]) => number; dashed?: boolean }

export function TimeChart({ c, series, ...rest }: { c: CitySim; title: string; sub?: string; series: Series[]; fmt: (v: number) => string; table: boolean; yMin?: number }) {
  const all = frameRange(c).frames.map((f) => f.stats);
  return <LineChart {...rest} series={series.map((s) => ({ name: s.name, color: s.color, dashed: s.dashed, vals: all.map((st, t) => s.get(st, t, all)) }))} />;
}

export interface Line { name: string; color: string; dashed?: boolean; vals: number[]; tag?: string }

export function LineChart({ title, sub, series, fmt, table, yMin }: { title: string; sub?: string; series: Line[]; fmt: (v: number) => string; table: boolean; yMin?: number }) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const [ht, setHt] = useState<number | null>(null);
  const vals = series.map((s) => s.vals);
  const end = Math.max(-1, ...vals.map((v) => v.length - 1));
  let lo = Infinity, hi = -Infinity;
  for (const v of vals) for (const x of v) { if (x < lo) lo = x; if (x > hi) hi = x; }
  if (!isFinite(lo)) { lo = 0; hi = 1; }
  if (yMin !== undefined) lo = Math.min(yMin, lo);
  else { const span = Math.max(hi - lo, Math.abs(hi) * 0.1, 0.5); lo = lo - span * 0.15; hi = hi + span * 0.15; }
  const ticks = niceTicks(lo, hi, 3);
  lo = Math.min(lo, ticks[0]); hi = Math.max(hi, ticks[ticks.length - 1]);
  const pad = { ...PAD, r: 84 };
  const x = lin(0, K.MONTHS - 1, pad.l, w - pad.r), y = lin(lo, hi, h - pad.b, pad.t);
  const legend = series.length > 1 ? series.map((s) => <LegendItem key={s.name} color={s.color} dashed={s.dashed} label={s.name} />) : undefined;
  if (table) {
    const rows: (string | number)[][] = [];
    const cell = (v: number[], t: number) => (t < v.length ? fmt(v[t]) : '–');
    for (let t = 0; t <= end; t += 12) rows.push([monthLabel(t), ...vals.map((v) => cell(v, t))]);
    if (end % 12) rows.push([monthLabel(end), ...vals.map((v) => cell(v, end))]);
    return <ChartCard title={title} sub={sub} legend={legend} table={<Table head={['Monat', ...series.map((s) => s.name)]} rows={rows} />}>{null}</ChartCard>;
  }
  // Endbeschriftungen ohne Überlappung
  const labels = vals.map((v, i) => ({ i, y: v.length ? y(v[v.length - 1]) : 0 })).filter((l) => vals[l.i].length).sort((a, b) => a.y - b.y);
  for (let k = 1; k < labels.length; k++) if (labels[k].y - labels[k - 1].y < 12) labels[k].y = labels[k - 1].y + 12;
  return (
    <ChartCard title={title} sub={sub} legend={legend}>
      <div className="chart-box" ref={ref} onMouseLeave={() => setHt(null)}
        onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const t = Math.round(((e.clientX - r.left - pad.l) / (w - pad.l - pad.r)) * (K.MONTHS - 1)); setHt(t >= 0 && t <= end ? t : null); }}>
        <svg width={w} height={h} role="img" aria-label={title}>
          <YAxis ticks={ticks} y={y} x0={pad.l} x1={w - pad.r} fmt={fmt} />
          <XAxis ticks={yearTicks} x={x} y0={h - pad.b} fmt={yearLabel} />
          {end >= 0 && <line x1={x(end)} x2={x(end)} y1={pad.t} y2={h - pad.b} stroke={GRID} strokeWidth={1} />}
          {vals.map((v, i) => (
            <path key={i} fill="none" stroke={series[i].color} strokeWidth={2} strokeDasharray={series[i].dashed ? '5 4' : undefined} strokeLinejoin="round"
              d={v.map((val, t) => `${t ? 'L' : 'M'}${x(t).toFixed(1)},${y(val).toFixed(1)}`).join('')} />
          ))}
          {end >= 0 && labels.map(({ i, y: ly }) => (
            <text key={i} x={x(end) + 6} y={ly + 3} style={{ fill: INK }}>{series[i].tag ? `${series[i].tag} ` : ''}{fmt(vals[i][vals[i].length - 1])}</text>
          ))}
          {ht !== null && <line x1={x(ht)} x2={x(ht)} y1={pad.t} y2={h - pad.b} stroke={MUTED} strokeWidth={1} />}
          {ht !== null && vals.map((v, i) => ht < v.length && <circle key={i} cx={x(ht)} cy={y(v[ht])} r={4} fill={series[i].color} stroke="#fbfaf7" strokeWidth={2} />)}
        </svg>
        {ht !== null && (
          <Tip x={x(ht)} y={pad.t} w={w}>
            <b>{monthLabel(ht)}</b>
            {series.map((s, i) => <div key={s.name}><i className="sw" style={{ background: s.color }} />{s.name}: {ht < vals[i].length ? fmt(vals[i][ht]) : '–'}</div>)}
          </Tip>
        )}
      </div>
    </ChartCard>
  );
}

// ---------- Balken (gruppiert oder gestapelt) ----------
interface BarSeries { name: string; color: string; values: number[] }

export function Bars({ title, sub, cats, catsLong, series, fmt, table, refLine, stacked, yMax }: {
  title: string; sub?: string; cats: string[]; catsLong?: string[]; series: BarSeries[]; fmt: (v: number) => string; table: boolean;
  refLine?: { v: number; label: string }; stacked?: boolean; yMax?: number;
}) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const [hov, setHov] = useState<number | null>(null);
  const legend = series.length > 1 ? series.map((s) => <LegendItem key={s.name} box color={s.color} label={s.name} />) : undefined;
  if (table) return (
    <ChartCard title={title} sub={sub} legend={legend} table={
      <Table head={['', ...series.map((s) => s.name), ...(stacked && series.length > 1 ? ['Summe'] : [])]}
        rows={cats.map((c, i) => [catsLong?.[i] ?? c, ...series.map((s) => fmt(s.values[i])), ...(stacked && series.length > 1 ? [fmt(series.reduce((a, s) => a + s.values[i], 0))] : [])])} />
    }>{null}</ChartCard>
  );
  const tot = cats.map((_, i) => stacked ? series.reduce((a, s) => a + s.values[i], 0) : Math.max(...series.map((s) => s.values[i])));
  const max = niceMax(Math.max(yMax ?? 0, ...tot, refLine ? refLine.v * 1.1 : 0));
  const pad = { ...PAD, l: 48 };
  const y = lin(0, max, h - pad.b, pad.t);
  const band = (w - pad.l - pad.r) / cats.length;
  const gw = Math.min(band * 0.72, 22 * (stacked ? 1 : series.length) + 8);
  const bw = stacked ? gw : (gw - 2 * (series.length - 1)) / series.length;
  return (
    <ChartCard title={title} sub={sub} legend={legend}>
      <div className="chart-box" ref={ref} onMouseLeave={() => setHov(null)}>
        <svg width={w} height={h} role="img" aria-label={title}>
          <YAxis ticks={niceTicks(0, max, 3)} y={y} x0={pad.l} x1={w - pad.r} fmt={fmt} />
          {cats.map((c, i) => {
            const cx = pad.l + band * (i + 0.5);
            let base = 0;
            return (
              <g key={c} onMouseEnter={() => setHov(i)}>
                <rect x={cx - band / 2} y={pad.t} width={band} height={h - pad.b - pad.t} fill={hov === i ? 'rgba(31,35,38,0.05)' : 'transparent'} />
                {series.map((s, j) => {
                  const v = s.values[i];
                  if (stacked) {
                    const y0 = y(base), y1 = y(base + v); base += v;
                    const hh = Math.max(0, y0 - y1 - (j > 0 ? 2 : 0));
                    return <rect key={j} x={cx - bw / 2} y={y1} width={bw} height={hh} fill={s.color} />;
                  }
                  const bx = cx - gw / 2 + j * (bw + 2);
                  return <rect key={j} x={bx} y={y(v)} width={bw} height={Math.max(0, y(0) - y(v))} fill={s.color} rx={1.5} />;
                })}
                <text x={cx} y={h - pad.b + 14} textAnchor="middle">{c}</text>
              </g>
            );
          })}
          {refLine && (
            <g>
              <line x1={pad.l} x2={w - pad.r} y1={y(refLine.v)} y2={y(refLine.v)} stroke={INK} strokeWidth={1} strokeDasharray="4 3" />
              <text x={w - pad.r} y={y(refLine.v) - 4} textAnchor="end" style={{ fill: INK }}>{refLine.label}</text>
            </g>
          )}
        </svg>
        {hov !== null && (
          <Tip x={pad.l + band * (hov + 0.5)} y={pad.t} w={w}>
            <b>{catsLong?.[hov] ?? cats[hov]}</b>
            {series.map((s) => <div key={s.name}><i className="sw" style={{ background: s.color }} />{s.name}: {fmt(s.values[hov])}</div>)}
            {stacked && series.length > 1 && <div>Summe: {fmt(series.reduce((a, s) => a + s.values[hov], 0))}</div>}
          </Tip>
        )}
      </div>
    </ChartCard>
  );
}

// ---------- Fertige Diagrammgruppen ----------
export const sum12 = (all: MonthStats[], t: number, f: (s: MonthStats) => number) => {
  let s = 0;
  for (let k = Math.max(0, t - 11); k <= t; k++) s += f(all[k]);
  // In den ersten 11 Monaten hochrechnen
  return (s * 12) / Math.min(12, t + 1);
};

// Angebotsmiete gleitend über 6 Monate, gewichtet mit der Zahl neuer Inserate:
// sonst springt sie, wenn ein großer Neubau auf einmal inseriert wird.
export const offer6 = (all: MonthStats[], t: number) => {
  let a = 0, n = 0;
  for (let k = Math.max(0, t - 5); k <= t; k++) { const w = all[k].listings; a += all[k].offer * w; n += w; }
  return n > 0 ? a / n : all[t].offer;
};

export function MarketGroup({ c, table }: { c: CitySim; table: boolean }) {
  return <>
    <SupplyDemand c={c} table={table} />
    <TimeChart c={c} table={table} title="Mieten" sub="nettokalt, €/m² · Angebotsmiete gleitend über 6 Monate" fmt={(v) => fmt2(v)} series={[
      { name: 'Angebotsmiete', color: C1, get: (_, t, all) => offer6(all, t) },
      { name: 'Bestandsmiete', color: C2, get: (s) => s.stock },
      { name: 'Vergleichsmiete', color: C3, get: (s) => s.vergleich, dashed: true },
    ]} />
  </>;
}

export function SearchGroup({ c, table }: { c: CitySim; table: boolean }) {
  return <>
    <TimeChart c={c} table={table} title="Erfolglos Suchende" sub="Haushalte, die seit mindestens 3 Monaten keine Wohnung finden" yMin={0} fmt={count} series={[
      { name: 'erfolglos Suchende', color: C1, get: (s) => s.unsuccessful },
    ]} />
    <TimeChart c={c} table={table} title="Bauen" sub="Wohnungen pro Jahr (gleitende 12 Monate)" yMin={0} fmt={count} series={[
      { name: 'Genehmigt', color: C2, get: (_, t, all) => sum12(all, t, (x) => x.permits) },
      { name: 'Fertiggestellt', color: C1, get: (_, t, all) => sum12(all, t, (x) => x.completions) },
    ]} />
    <TimeChart c={c} table={table} title="Leerstand" sub="Anteil der Mietwohnungen, die leer stehen oder inseriert sind" yMin={0} fmt={(v) => pct(v)} series={[
      { name: 'Leerstand', color: C2, get: (s) => s.vacancy },
    ]} />
  </>;
}

export function BurdenGroup({ c, table, grenze }: { c: CitySim; table: boolean; grenze: number | null }) {
  const { end } = frameRange(c);
  if (end < 0) return null;
  const st = c.frames[end].stats;
  const ref = grenze ? { v: grenze, label: `Wohngeld ab ${fmt0(grenze * 100)} %` } : undefined;
  return <>
    <Bars table={table} title="Mietbelastung nach Einkommen" sub="Anteil der Nettokaltmiete am Haushaltsnettoeinkommen, nach Wohngeld"
      cats={QN} catsLong={QN_LONG} fmt={(v) => pct(v, 0)} refLine={ref} series={[
        { name: 'laufende Verträge', color: C2, values: st.burdenQ },
        { name: 'neue Verträge', color: C1, values: st.burdenNewQ },
      ]} />
    <Bars table={table} title="Mietbelastung nach Haushaltstyp" sub="laufende Verträge, nach Wohngeld"
      cats={['Stud./Azubi', 'Allein', 'Paar', 'Alleinerz.', 'Familie', 'Rentner']} catsLong={HT_NAMES} fmt={(v) => pct(v, 0)} refLine={ref} series={[
        { name: 'Mietbelastung', color: C2, values: st.burdenT },
      ]} />
  </>;
}

export function WinnersGroup({ c, table }: { c: CitySim; table: boolean }) {
  const { end, frames } = frameRange(c);
  if (end < 0) return null;
  const all = frames.map((f) => f.stats);
  const st = all[end];
  const won = [0, 1, 2, 3, 4].map((q) => sum12(all, end, (x) => x.winnersQ[q]));
  const left12 = sum12(all, end, (x) => x.leftCity);
  return <>
    <Bars table={table} title="Wer bekommt die Wohnungen?" sub={`nach Einkommensfünftel · ${count(left12)} Haushalte pro Jahr ziehen wegen Wohnungsmangel weg`}
      cats={QN} catsLong={QN_LONG} fmt={count} series={[
        { name: 'Wohnung gefunden (pro Jahr)', color: C2, values: won },
        { name: 'erfolglos suchend (jetzt)', color: C1, values: st.failedQ },
      ]} />
    <Bars table={table} title="Ersparnis durch Regulierung" sub={`Bestandsmieter zahlen weniger als ohne Eingriffe · ${count(st.savingsHH)} Haushalte`}
      cats={QN} catsLong={QN_LONG} fmt={(v) => money(v)} series={[
        { name: 'Ersparnis pro Jahr', color: C2, values: st.savingsQ.map((v) => v * 12) },
      ]} />
  </>;
}

export function CostGroup({ c, table }: { c: CitySim; table: boolean }) {
  const { end, frames } = frameRange(c);
  if (end < 0) return null;
  const all = frames.map((f) => f.stats);
  const years = Math.floor(end / 12) + 1;
  const yr = (f: (s: MonthStats) => number) => Array.from({ length: years }, (_, k) => all.slice(k * 12, k * 12 + 12).reduce((a, s) => a + f(s), 0));
  const cats = Array.from({ length: years }, (_, k) => String(K.START_YEAR + k).slice(2)).map((s) => `’${s}`);
  const catsLong = Array.from({ length: years }, (_, k) => `${K.START_YEAR + k}${k === years - 1 && (end + 1) % 12 ? ' (bisher)' : ''}`);
  return <>
    <CostCounter c={c} />
    <Bars table={table} stacked title="Kosten der Stadt pro Jahr" cats={cats} catsLong={catsLong} fmt={(v) => money(v)} series={[
      { name: 'Förderung', color: C1, values: yr((s) => s.costFoerderung) },
      { name: 'Entschädigung', color: C2, values: yr((s) => s.costEntschaedigung) },
      { name: 'Zinsen', color: C3, values: yr((s) => s.costZinsen) },
    ]} />
    <Bars table={table} title="Wohngeld pro Jahr" sub="zahlen Bund und Land, nicht die Stadt" cats={cats} catsLong={catsLong} fmt={(v) => money(v)} series={[
      { name: 'Wohngeld', color: C2, values: yr((s) => s.costWohngeld) },
    ]} />
  </>;
}

// Kostenzähler: zwei Zeilen (Stadt; Bund und Land), je pro Jahr und seit Start
export function CostCounter({ c }: { c: CitySim }) {
  const { end, frames } = frameRange(c);
  const all = frames.map((f) => f.stats);
  const last = (f: (s: MonthStats) => number) => all.slice(Math.max(0, end - 11)).reduce((a, s) => a + f(s), 0);
  const cum = (f: (s: MonthStats) => number) => all.reduce((a, s) => a + f(s), 0);
  const st = all[end];
  return (
    <div className="chart-card cost-card">
      <div className="chart-title">Kostenzähler</div>
      <div className="chart-sub">bis {end >= 0 ? monthLabel(end) : '–'} · in echten Euro (hochgerechnet)</div>
      <table className="cost-table">
        <thead><tr><th /><th>letzte 12 Monate</th><th>seit Start</th></tr></thead>
        <tbody>
          <tr className="main"><td>Stadt</td><td>{money(last((s) => s.costCity))}</td><td>{money(cum((s) => s.costCity))}</td></tr>
          <tr><td>Förderung</td><td>{money(last((s) => s.costFoerderung))}</td><td>{money(cum((s) => s.costFoerderung))}</td></tr>
          <tr><td>Entschädigung</td><td>{money(last((s) => s.costEntschaedigung))}</td><td>{money(cum((s) => s.costEntschaedigung))}</td></tr>
          <tr><td>Zinsen</td><td>{money(last((s) => s.costZinsen))}</td><td>{money(cum((s) => s.costZinsen))}</td></tr>
          <tr className="main"><td>Bund und Land</td><td>{money(last((s) => s.costWohngeld))}</td><td>{money(cum((s) => s.costWohngeld))}</td></tr>
          <tr><td>Wohngeld</td><td>{st ? `${count(st.wohngeldHH)} Haushalte` : '–'}</td><td /></tr>
        </tbody>
      </table>
      {st && st.debt > 0 && <div className="chart-sub">Schulden aus Entschädigung: {money(st.debt)}</div>}
    </div>
  );
}
