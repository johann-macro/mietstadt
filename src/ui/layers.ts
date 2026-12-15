// Kartenebenen: Wert je Gebäude aus dem Monatsbild, Farbskala und Legende.
// Farbskalen sind farbenblind-sicher: sequenziell „cividis“-ähnlich (blau -> gelb), Kategorien nach Okabe-Ito.
import { BType, Building, Owner, isResidential } from '../city/types';
import { Frame } from '../sim/engine';
import { BF, BS, NBF } from '../sim/model';
import { fmt0, fmt1 } from './format';

// sequenziell, gleichmäßig in der Helligkeit (angelehnt an cividis)
export const SEQ = ['#00224e', '#123570', '#3b496c', '#575d6d', '#707173', '#8a8779', '#a69d75', '#c4b56c', '#e4cf5b', '#fee838'];
// Okabe-Ito
export const OI = { orange: '#e69f00', sky: '#56b4e9', green: '#009e73', yellow: '#f0e442', blue: '#0072b2', red: '#d55e00', purple: '#cc79a7', grey: '#999999', black: '#000000' };

export interface Cat { label: string; color: string }
export interface LayerDef {
  id: string;
  name: string;
  short?: string;
  // Wert je Gebäude; null = nicht betroffen (ausgegraut)
  value?: (f: Frame, b: Building) => number | null;
  min?: number; max?: number;
  unit?: string;
  fmt?: (v: number) => string;
  cats?: Cat[]; // Kategorie-Ebene: value liefert den Index
  explain: string;
  filter?: boolean; // Filter (Bereich) möglich
}

const v = (f: Frame, b: Building, k: keyof typeof BF) => f.b[b.id * NBF + BF[k]];
const lived = (f: Frame, b: Building) => isResidential(b.type) && v(f, b, 'units') > 0 && v(f, b, 'state') !== BS.PLANNED && v(f, b, 'state') !== BS.PERMIT && v(f, b, 'state') !== BS.BUILD;

export const OWNER_CATS: Cat[] = [
  { label: 'Kleinvermieter', color: OI.sky },
  { label: 'Wohnkonzern Nord AG', color: OI.red },
  { label: 'Kontor Wohnen SE', color: OI.orange },
  { label: 'Stadtrand Immobilien GmbH', color: OI.yellow },
  { label: 'Städtische Gesellschaft', color: OI.green },
  { label: 'Genossenschaft', color: OI.blue },
  { label: 'Selbstnutzer', color: OI.purple },
];

export const LAYERS: LayerDef[] = [
  { id: 'normal', name: 'Normal', explain: 'Die Stadt in natürlichen Farben.' },
  {
    id: 'miete', name: 'Miete €/m²', unit: '€/m²', min: 7, max: 14, fmt: (x) => fmt1(x), filter: true,
    value: (f, b) => (lived(f, b) && v(f, b, 'rent') > 0 ? v(f, b, 'rent') : null),
    explain: 'Durchschnittliche Nettokaltmiete der bewohnten Mietwohnungen im Gebäude.',
  },
  {
    id: 'belastung', name: 'Mietbelastung', unit: '%', min: 0.15, max: 0.5, fmt: (x) => fmt0(x * 100) + ' %', filter: true,
    value: (f, b) => (lived(f, b) && v(f, b, 'burden') > 0 ? v(f, b, 'burden') : null),
    explain: 'Anteil der Miete am Haushaltsnettoeinkommen (nach Wohngeld), Durchschnitt der Mieter im Gebäude.',
  },
  {
    id: 'leerstand', name: 'Leerstand', unit: '%', min: 0, max: 0.15, fmt: (x) => fmt0(x * 100) + ' %', filter: true,
    value: (f, b) => (lived(f, b) ? v(f, b, 'vacancy') : null),
    explain: 'Anteil leerer Wohnungen (inseriert oder vom Markt genommen).',
  },
  {
    id: 'inserate', name: 'Inserierte Wohnungen', unit: 'Whg.', min: 0, max: 8, fmt: (x) => fmt0(x), filter: true,
    value: (f, b) => (lived(f, b) ? v(f, b, 'listed') * 4 : null),
    explain: 'Wohnungen, die in diesem Monat öffentlich angeboten werden (hochgerechnet: 1 Modellwohnung = 4 echte).',
  },
  {
    id: 'bewerber', name: 'Bewerber pro Wohnung', unit: 'Bew.', min: 0, max: 40, fmt: (x) => fmt0(x), filter: true,
    value: (f, b) => (lived(f, b) && v(f, b, 'listed') > 0 ? v(f, b, 'apps') : null),
    explain: 'Wie viele Suchende sich auf ein Inserat in diesem Gebäude beworben haben. Nur Gebäude mit Inserat.',
  },
  {
    id: 'eigentuemer', name: 'Eigentümer', cats: OWNER_CATS,
    value: (f, b) => (isResidential(b.type) && v(f, b, 'units') > 0 && v(f, b, 'state') !== BS.PLANNED ? Math.max(0, Math.min(6, v(f, b, 'owner'))) : null),
    explain: 'Wem die Wohnungen gehören. Nach einer Vergesellschaftung wechseln Konzernbestände zur städtischen Gesellschaft.',
  },
  {
    id: 'sozial', name: 'Sozialbindung', unit: '%', min: 0, max: 1, fmt: (x) => fmt0(x * 100) + ' %', filter: true,
    value: (f, b) => (lived(f, b) ? v(f, b, 'social') / Math.max(1, v(f, b, 'units')) : null),
    explain: 'Anteil der Wohnungen mit Sozialbindung (Sozialmiete, nur mit Wohnberechtigungsschein).',
  },
  {
    id: 'baujahr', name: 'Baujahr', cats: [
      { label: 'vor 1919', color: '#8c510a' }, { label: '1919–1948', color: '#d8b365' }, { label: '1949–1978', color: '#c7c7c7' },
      { label: '1979–1999', color: '#5ab4ac' }, { label: '2000–2026', color: '#01665e' }, { label: 'Neubau im Spiel', color: OI.orange },
    ],
    value: (f, b) => {
      if (!isResidential(b.type) || v(f, b, 'units') === 0) return null;
      const st = v(f, b, 'state');
      if (b.planned) return st === BS.DONE ? 5 : null;
      const y = b.year;
      return y < 1919 ? 0 : y < 1949 ? 1 : y < 1979 ? 2 : y < 2000 ? 3 : 4;
    },
    explain: 'Baualtersklasse. Neubau aus dem Spiel ist von Mietpreisbremse und Mietendeckel ausgenommen.',
  },
  {
    id: 'einkommen', name: 'Einkommen', unit: '€', min: 1000, max: 5500, fmt: (x) => fmt0(x) + ' €', filter: true,
    value: (f, b) => (lived(f, b) && v(f, b, 'income') > 0 ? v(f, b, 'income') : null),
    explain: 'Durchschnittliches Haushaltsnettoeinkommen der Mieter im Gebäude (Monat).',
  },
  {
    id: 'baustellen', name: 'Baustellen und Bauland', cats: [
      { label: 'Genehmigung läuft', color: OI.yellow }, { label: 'im Bau', color: OI.orange }, { label: 'fertig (Neubau im Spiel)', color: OI.blue },
    ],
    value: (f, b) => {
      if (!b.planned) return null;
      const st = v(f, b, 'state');
      return st === BS.PERMIT ? 0 : st === BS.BUILD ? 1 : st === BS.DONE ? 2 : null;
    },
    explain: 'Freie Flächen, ausgewiesenes Bauland und was Investoren dort bauen. Bauland weist du links unter „Politik“ aus.',
  },
];

export const layerById = (id: string) => LAYERS.find((l) => l.id === id) ?? LAYERS[0];

export function seqColor(t: number) {
  const x = Math.max(0, Math.min(0.9999, t)) * (SEQ.length - 1);
  const i = Math.floor(x), f = x - i;
  const a = parseInt(SEQ[i].slice(1), 16), b = parseInt(SEQ[i + 1].slice(1), 16);
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - f) + ((b >> s) & 255) * f);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

// Farbfunktion für den Renderer
export function colorFn(layer: LayerDef, f: Frame | null, filter: { on: boolean; min: number; max: number }) {
  if (!layer.value || !f) return undefined;
  return (b: Building): string | null => {
    const x = layer.value!(f, b);
    if (x === null || Number.isNaN(x)) return null;
    if (layer.cats) return layer.cats[x]?.color ?? null;
    if (filter.on && (x < filter.min || x > filter.max)) return null;
    return seqColor((x - layer.min!) / (layer.max! - layer.min!));
  };
}

export const isNonRes = (b: Building) => !isResidential(b.type) || b.type === BType.Buero;
export const ownerIsKonzern = (o: Owner) => o === Owner.KonzernA || o === Owner.KonzernB || o === Owner.KonzernC;
