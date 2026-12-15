// Deutsche Zahlenformate
const nf = (d: number) => new Intl.NumberFormat('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const F0 = nf(0), F1 = nf(1), F2 = nf(2);
export const fmt0 = (v: number) => F0.format(Math.round(v));
export const fmt1 = (v: number) => F1.format(v);
export const fmt2 = (v: number) => F2.format(v);
export const eur = (v: number) => `${F0.format(Math.round(v))} €`;
export const eurM2 = (v: number) => `${F2.format(v)} €/m²`;
export const pct = (v: number, d = 1) => `${nf(d).format(v * 100)} %`;
export const signedPct = (v: number, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${nf(d).format(Math.abs(v * 100))} %`;
export const round100 = (v: number) => Math.round(v / 100) * 100;
export function money(v: number) {
  const a = Math.abs(v);
  if (a >= 1e9) return `${F2.format(v / 1e9)} Mrd. €`;
  if (a >= 1e6) return `${F1.format(v / 1e6)} Mio. €`;
  if (a >= 1e3) return `${F0.format(v / 1e3)} Tsd. €`;
  return `${F0.format(v)} €`;
}
// Gerundete Personen-/Wohnungszahlen (Hochrechnung 1:4 täuscht keine Genauigkeit vor)
export const count = (v: number) => F0.format(v >= 1000 ? Math.round(v / 10) * 10 : Math.round(v));
