// Begleitfiguren: vier ausgedachte Haushalte in sehr unterschiedlichen Lagen.
// Lenas 1.100 € netto sind vorgegeben; alle anderen Werte sind Modellannahmen (zur Veranschaulichung).
import { BType, Owner } from '../city/types';

export type PersonaStatus = 'sucht' | 'gefunden' | 'aufgegeben' | 'wohnt';

export interface PersonaEntry {
  t: number;
  status: PersonaStatus;
  applied: number[]; // Wohnungen, auf die sich der Haushalt in diesem Monat beworben hat
  found: number; // in diesem Monat gefundene Wohnung (-1: keine)
  home: number; // aktuelle Wohnung (-1: keine eigene)
  rent: number; // €/m² nettokalt
  size: number; // m²
  wg: number; // Wohngeld € im Monat
  income: number; // € netto im Monat
  search: number; // Monate auf Wohnungssuche
}

export interface PersonaDef {
  id: string;
  name: string;
  short: string; // Name in Reitern
  age: number;
  role: string;
  household: string;
  income: number; // € netto/Monat beim Start
  maxBurden: number; // höchstens so viel Anteil des Einkommens für die Kaltmiete
  persons: number;
  type: number; // Haushaltstyp (HT)
  start: 'sucht' | 'wohnt-zu-eng' | 'wohnt';
  home?: { types: BType[]; size: [number, number]; owners?: Owner[] };
  giveUp: number; // Monate, nach denen die Suche aufgegeben wird
  wants: string;
  now: string; // Ausgangslage
  incomeGrows: boolean;
  look: { skin: string; hair: string; hairStyle: 'bun' | 'short' | 'long' | 'bob' | 'grey' | 'curly'; shirt: string; glasses?: boolean; beard?: boolean; earrings?: boolean };
}

// HT-Werte: 0 Student/Azubi, 1 Alleinlebend, 2 Paar ohne Kind, 3 Alleinerziehend, 4 Paar mit Kind(ern), 5 Rentner
export const PERSONAS: PersonaDef[] = [
  {
    id: 'lena', name: 'Lena Hoffmann', short: 'Lena', age: 19, role: 'Auszubildende zur Mediengestalterin, 2. Lehrjahr',
    household: 'allein', income: 1100, maxBurden: 0.4, persons: 1, type: 0, start: 'sucht', giveUp: 24, incomeGrows: false,
    wants: 'Ein Zimmer oder kleines Apartment, etwa 30 m², höchstens 440 € kalt',
    now: 'Wohnt noch bei den Eltern am Stadtrand und will näher an den Ausbildungsbetrieb ziehen.',
    look: { skin: '#e8b996', hair: '#6b3e26', hairStyle: 'bun', shirt: '#3e7cb1', earrings: true },
  },
  {
    id: 'yilmaz', name: 'Familie Yılmaz', short: 'Familie Yılmaz', age: 38, role: 'Mehmet fährt Linienbus, Ayşe arbeitet Teilzeit in der Pflege',
    household: 'Paar mit zwei Kindern (4 und 9 Jahre)', income: 4200, maxBurden: 0.35, persons: 4, type: 4, start: 'wohnt-zu-eng', giveUp: 18, incomeGrows: true,
    wants: 'Drei bis vier Zimmer, ab etwa 75 m², gern in der Nähe der Schule',
    now: 'Wohnt seit Jahren zu viert in einer kleinen Zweizimmerwohnung im Nachkriegsbau.',
    home: { types: [BType.Nachkrieg, BType.Platte], size: [50, 60] },
    look: { skin: '#c68e63', hair: '#1f1a17', hairStyle: 'short', shirt: '#4f8a5b', beard: true },
  },
  {
    id: 'sandra', name: 'Sandra Wójcik', short: 'Sandra', age: 34, role: 'Erzieherin in Teilzeit',
    household: 'alleinerziehend mit Sohn (6 Jahre)', income: 2100, maxBurden: 0.4, persons: 2, type: 3, start: 'sucht', giveUp: 24, incomeGrows: true,
    wants: 'Zwei bis drei Zimmer, etwa 60–75 m²; hat einen Wohnberechtigungsschein',
    now: 'Nach der Trennung wohnt sie mit ihrem Sohn vorübergehend bei ihrer Mutter.',
    look: { skin: '#f1c7a5', hair: '#c9a05a', hairStyle: 'long', shirt: '#b5564a' },
  },
  {
    id: 'renate', name: 'Renate Krause', short: 'Renate', age: 72, role: 'Rentnerin, früher Buchhändlerin',
    household: 'allein, verwitwet', income: 1450, maxBurden: 0.4, persons: 1, type: 5, start: 'wohnt', giveUp: 18, incomeGrows: true,
    wants: 'In ihrer Wohnung bleiben, solange sie sich die Miete leisten kann',
    now: 'Wohnt seit 1989 in einer großen Altbauwohnung. Das Haus gehört inzwischen einem Wohnungskonzern.',
    home: { types: [BType.Altbau], size: [85, 105], owners: [Owner.KonzernA, Owner.KonzernB, Owner.KonzernC] },
    look: { skin: '#eac2a4', hair: '#d9d6d0', hairStyle: 'grey', shirt: '#7a5c8c', glasses: true },
  },
];
