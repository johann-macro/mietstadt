// Einstellungen der Simulation: Regler (Markt) und politische Instrumente.
// [A] = Modellannahme, [Q] = Quelle (siehe MODEL.md)

export interface Settings {
  // Markt und Wirtschaft
  zuzug: number; // Zuzug neuer Haushalte, % des Bestands pro Jahr [A]
  einkommen: number; // Einkommenswachstum % pro Jahr [A]
  zins: number; // Bauzins % [Q: IW 2022 ~3 %]
  baukosten: number; // €/m² Wohnfläche [A]
  boden: number; // €/m² Wohnfläche in mittlerer Lage [A]
  genehmigung: number; // Monate [A]
  // Politik
  bremse: { on: boolean; pct: number; compliance: number };
  deckel: { on: boolean; cap: number; absenkung: boolean; verkauf: number; inserate: number; instandhaltung: boolean };
  vergesellschaftung: { on: boolean; schwelle: number; entschaedigung: number; kredit: boolean };
  foerderung: { on: boolean; zuschuss: number; bindung: number };
  bauland: number[]; // ausgewiesene Parzellen
  beschleunigen: boolean;
  wohngeld: { on: boolean; grenze: number };
}

export const DEFAULTS: Settings = {
  zuzug: 2.5,
  einkommen: 2.5,
  zins: 3.0,
  baukosten: 4000,
  boden: 800,
  genehmigung: 12,
  bremse: { on: true, pct: 10, compliance: 70 },
  deckel: { on: false, cap: 9.5, absenkung: false, verkauf: 10, inserate: 30, instandhaltung: true },
  vergesellschaftung: { on: false, schwelle: 3000, entschaedigung: 40, kredit: true },
  foerderung: { on: true, zuschuss: 120000, bindung: 25 },
  bauland: [0, 2, 4],
  beschleunigen: false,
  wohngeld: { on: true, grenze: 30 },
};

// Feste Modellkonstanten (alle [A], außer markiert)
export const K = {
  START_YEAR: 2027,
  MONTHS: 180,
  SCALE: 4, // 1 simulierte Wohnung = 4 echte
  BASE_RENT: 11.0, // €/m² Angebotsmiete einer mittleren Wohnung beim Start
  PAST_GROWTH: 0.045, // Marktanstieg pro Jahr in der Vorgeschichte
  MARKET_ADJ: 0.0025, // Anpassung des Marktniveaus je Monat und ln-Einheit Knappheit
  NORMAL_APPLICANTS: 6, // „übliche“ Bewerber je Inserat
  PRICE_CUT: 0.03, // Preisnachlass je Monat ohne passenden Bewerber
  MAX_APPLICATIONS: 8,
  LAMBDA: 3.0, // Gewicht der Mietbelastung im Nutzen
  KAPPUNG: 0.15, // Kappungsgrenze in 3 Jahren
  RAISE_GAP: 15, // Monate zwischen Erhöhungen
  VERGLEICH_YEARS: 6,
  SOCIAL_RENT: 6.5, // €/m² Sozialmiete im Bestand
  SOCIAL_RENT_NEW: 8.5, // €/m² Einstiegsmiete im geförderten Neubau
  OPEX: 0.2, // Bewirtschaftungskosten-Anteil
  SIDE_COSTS: 0.1, // Nebenkosten auf Bau+Boden
  RISK: 0.7, // Risikoaufschlag in Prozentpunkten (Grundwert)
  GEN_RISK: 0.3, // zusätzlicher Risikoaufschlag je Jahr Genehmigungsdauer (Prozentpunkte)
  KLIMA_DECKEL: 0.4, // Risikoaufschlag, solange ein Mietendeckel gilt (Prozentpunkte)
  KLIMA_VERGES: 0.25, // Risikoaufschlag, wenn vergesellschaftet wurde (Prozentpunkte)
  START_PMAX: 0.6, // höchste Wahrscheinlichkeit, dass ein Projekt in einem Quartal startet
  START_SPREAD: 0.004, // wie stark die Startwahrscheinlichkeit auf die Renditelücke reagiert
  BAU_KAPAZITAET: 5, // Projektstarts je Quartal (Kapazität von Bauwirtschaft und Bauamt)
  KAUF_RATE: 0.012, // Anteil gut verdienender Mieterhaushalte, die pro Jahr Eigentum kaufen (bei 3 % Zins)
  KAUF_ELAST: 0.35, // je Prozentpunkt Zins weniger/mehr Käufe (exponentiell)
  MAX_GROWTH_EXP: 2.0, // erwartetes Mietwachstum höchstens % p. a.
  BUILD_MONTHS: 24,
  ERSTVERMIETUNG: 4, // [A] Monate, über die ein Neubau nach und nach vermarktet wird
  LOTS_PER_PROJECT: 3, // Grundstücke je Projekt auf einer großen Fläche (Nachverdichtung 2, Baulücke 1)
  MULTIPLIER: 22, // Verkehrswert = Jahresmiete × 22
  WEGZUG: 0.014, // Wegzug je Jahr aus anderen Gründen (Arbeit, Familie)
  GIVE_UP: 12, // Monate erfolgloser Suche bis Abwanderung/Aufgeben
  MAX_MONTHLY_ADJ: 0.006, // höchstens ±0,6 % Änderung des Marktniveaus pro Monat
  VACANCY0: 0.02, // Leerstand beim Start (Fluktuationsreserve)
};

export interface Scenario {
  id: string;
  name: string;
  text: string;
  settings: Settings;
  events?: { month: number; patch: Partial<Settings> }[];
}

const clone = (s: Settings): Settings => JSON.parse(JSON.stringify(s));

export const SCENARIOS: Scenario[] = [
  {
    id: 'basis',
    name: 'Ausgangslage',
    text: 'Großstadt 2027: Mietpreisbremse (10 %), Wohngeld, Sozialwohnungsförderung, drei Flächen als Bauland, Bauzins 3 %.',
    settings: clone(DEFAULTS),
  },
  {
    id: 'zinswende',
    name: 'Zinswende wie 2022',
    text: 'Start mit 1 % Bauzins, nach einem Jahr Anstieg auf 3 % (rund verdreifacht wie 2022 laut IW).',
    settings: { ...clone(DEFAULTS), zins: 1.0 },
    events: [{ month: 12, patch: { zins: 3.0 } }],
  },
  {
    id: 'deckel',
    name: 'Mietendeckel wie Berlin 2020',
    text: 'Feste Obergrenze für Wohnungen vor 2014, Mieten über 120 % der Grenze werden abgesenkt. Neubau ausgenommen.',
    settings: { ...clone(DEFAULTS), deckel: { on: true, cap: 9.5, absenkung: true, verkauf: 10, inserate: 30, instandhaltung: true } },
  },
  {
    id: 'bau',
    name: 'Bauoffensive',
    text: 'Alle Flächen und Höfe als Bauland, Genehmigungen beschleunigt, höhere Förderung mit 30 Jahren Bindung.',
    settings: { ...clone(DEFAULTS), bauland: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], beschleunigen: true, foerderung: { on: true, zuschuss: 200000, bindung: 30 } },
  },
];
