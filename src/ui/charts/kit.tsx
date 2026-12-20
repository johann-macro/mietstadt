// Kleine SVG-Diagrammbausteine (ohne Bibliothek): Größe messen, Skalen, Achsen, Tooltip.
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';

// Drei geprüfte Serienfarben auf hellem Grund #fbfaf7 (Kontrast und Farbsehschwäche-Check bestanden).
// Feste Reihenfolge: 1 = Hauptgröße, 2 = Vergleich, 3 = dritte Größe.
export const C1 = '#c2700f';
export const C2 = '#2f7fb8';
export const C3 = '#b3508a';
export const INK = '#1f2326';
export const MUTED = '#5e6469';
export const GRID = '#e6e2da';

// Größe eines Elements messen. Callback-Ref statt useRef: Wird die Zeichenfläche neu eingebaut
// (z. B. nach einem Szenariowechsel, wenn kurz keine Daten da sind), wird auch die neue gemessen.
export function useSize<T extends HTMLElement>() {
  const [size, setSize] = useState({ w: 300, h: 160 });
  const ro = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: T | null) => {
    ro.current?.disconnect();
    ro.current = null;
    if (!el) return;
    const measure = () => {
      // ausgeblendete oder gerade entfernte Fläche (Größe 0) nicht übernehmen
      if (!el.isConnected || el.clientWidth === 0 || el.clientHeight === 0) return;
      const w = Math.max(80, el.clientWidth), h = Math.max(60, el.clientHeight);
      setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
    };
    ro.current = new ResizeObserver(measure);
    ro.current.observe(el);
    measure();
  }, []);
  useEffect(() => () => ro.current?.disconnect(), []);
  return [ref, size] as const;
}

export const lin = (d0: number, d1: number, r0: number, r1: number) => {
  const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0);
  return (v: number) => r0 + (v - d0) * k;
};

// „Schöne“ Achsenschritte
export function niceTicks(lo: number, hi: number, n = 4): number[] {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / n;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  const step = (m >= 5 ? 10 : m >= 2 ? 5 : m >= 1 ? 2 : 1) * p;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toFixed(10));
  return out;
}
export const niceMax = (v: number) => {
  if (v <= 0) return 1;
  const t = niceTicks(0, v * 1.05, 4);
  return t[t.length - 1] >= v ? t[t.length - 1] : v * 1.1;
};

export interface Pad { l: number; r: number; t: number; b: number }
export const PAD: Pad = { l: 44, r: 12, t: 8, b: 20 };

export function YAxis({ ticks, y, x0, x1, fmt }: { ticks: number[]; y: (v: number) => number; x0: number; x1: number; fmt: (v: number) => string }) {
  return (
    <g>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={x0} x2={x1} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
          <text x={x0 - 6} y={y(t) + 3} textAnchor="end">{fmt(t)}</text>
        </g>
      ))}
    </g>
  );
}

export function XAxis({ ticks, x, y0, fmt }: { ticks: number[]; x: (v: number) => number; y0: number; fmt: (v: number) => string }) {
  return (
    <g>
      {ticks.map((t) => <text key={t} x={x(t)} y={y0 + 14} textAnchor="middle">{fmt(t)}</text>)}
    </g>
  );
}

export function ChartCard({ title, sub, legend, children, table }: { title: string; sub?: string; legend?: ReactNode; children: ReactNode; table?: ReactNode }) {
  return (
    <div className="chart-card">
      <div className="chart-title">{title}</div>
      {sub && <div className="chart-sub">{sub}</div>}
      {legend && <div className="chart-legend">{legend}</div>}
      {table ?? children}
    </div>
  );
}

export function LegendItem({ color, label, dashed, box }: { color: string; label: string; dashed?: boolean; box?: boolean }) {
  return (
    <span>
      <i style={box ? { background: color, height: 9, width: 9, verticalAlign: 0 } : dashed ? { background: `repeating-linear-gradient(90deg, ${color} 0 4px, transparent 4px 7px)` } : { background: color }} />
      {label}
    </span>
  );
}

// Tooltip-Box als HTML über dem SVG
export function Tip({ x, y, w, children }: { x: number; y: number; w: number; children: ReactNode }) {
  const left = x > w - 170 ? x - 166 : x + 12;
  return <div className="chart-tip" style={{ left, top: Math.max(0, y - 10) }}>{children}</div>;
}

export function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="chart-table">
      <table>
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
