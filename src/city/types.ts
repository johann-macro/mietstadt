export const MAP_N = 64;

export enum Ground {
  Sea = 0,
  River = 1,
  Beach = 2,
  Grass = 3,
  Road = 4,
  Rail = 5,
  Park = 6,
  Forest = 7,
  Field = 8,
  Plaza = 9,
  Quay = 10,
  Lot = 11, // Grundstück mit Gebäude (Hof/Garten)
  Free = 12, // freie Fläche (mögliches Bauland)
  Sport = 13, // Sportplatz
  Garden = 14, // Kleingärten
  Cemetery = 15, // Friedhof
}

export enum District {
  None = 0,
  Altstadt,
  Gruenderzeit,
  Nachkrieg,
  Grosssiedlung,
  Neubau,
  Sozial,
  Einfamilien,
  Gewerbe,
  Hafen,
  Universitaet,
  Park,
  Bahnhof,
  Huegel,
  Umland,
}

export const DISTRICT_NAMES: Record<District, string> = {
  [District.None]: '',
  [District.Altstadt]: 'Altstadt',
  [District.Gruenderzeit]: 'Gründerzeitviertel',
  [District.Nachkrieg]: 'Nachkriegssiedlung',
  [District.Grosssiedlung]: 'Großwohnsiedlung Ostfeld',
  [District.Neubau]: 'Neubaugebiet',
  [District.Sozial]: 'Siedlung am Westhang',
  [District.Einfamilien]: 'Einfamilienhausgebiet',
  [District.Gewerbe]: 'Gewerbegebiet',
  [District.Hafen]: 'Hafen',
  [District.Universitaet]: 'Universität',
  [District.Park]: 'Stadtpark',
  [District.Bahnhof]: 'Bahnhofsviertel',
  [District.Huegel]: 'Burgberg',
  [District.Umland]: 'Stadtrand',
};

export enum BType {
  EFH = 0,
  Altbau = 1,
  Nachkrieg = 2,
  Platte = 3,
  NeubauMFH = 4,
  Hochhaus = 5,
  Sozial = 6,
  // Nichtwohngebäude
  Buero = 10,
  Gewerbe = 11,
  Lager = 12,
  Bahnhof = 13,
  Uni = 14,
  Kirche = 15,
  Rathaus = 16,
  Schule = 17,
  Supermarkt = 18,
  Hafenkran = 19,
  Container = 20,
}

export const BTYPE_NAMES: Record<number, string> = {
  [BType.EFH]: 'Einfamilienhaus',
  [BType.Altbau]: 'Gründerzeit-Altbau',
  [BType.Nachkrieg]: 'Nachkriegs-Mehrfamilienhaus',
  [BType.Platte]: 'Großwohnsiedlung (Plattenbau)',
  [BType.NeubauMFH]: 'Neubau-Mehrfamilienhaus',
  [BType.Hochhaus]: 'Wohnhochhaus',
  [BType.Sozial]: 'Sozialwohnungsbau',
  [BType.Buero]: 'Bürohaus',
  [BType.Gewerbe]: 'Gewerbehalle',
  [BType.Lager]: 'Hafenspeicher',
  [BType.Bahnhof]: 'Hauptbahnhof',
  [BType.Uni]: 'Universität',
  [BType.Kirche]: 'Marienkirche',
  [BType.Rathaus]: 'Rathaus',
  [BType.Schule]: 'Schule',
  [BType.Supermarkt]: 'Supermarkt',
  [BType.Hafenkran]: 'Hafenkran',
  [BType.Container]: 'Containerlager',
};

export const isResidential = (t: BType) => t <= BType.Sozial;

export enum Owner {
  Klein = 0,
  KonzernA = 1,
  KonzernB = 2,
  KonzernC = 3,
  Stadt = 4,
  Genossenschaft = 5,
  Selbstnutzer = 6,
  Keiner = 7,
}

export const OWNER_NAMES: Record<Owner, string> = {
  [Owner.Klein]: 'Kleinvermieter',
  [Owner.KonzernA]: 'Wohnkonzern Nord AG',
  [Owner.KonzernB]: 'Kontor Wohnen SE',
  [Owner.KonzernC]: 'Stadtrand Immobilien GmbH',
  [Owner.Stadt]: 'Städtische Wohnungsgesellschaft',
  [Owner.Genossenschaft]: 'Wohnungsgenossenschaft',
  [Owner.Selbstnutzer]: 'Selbstnutzer',
  [Owner.Keiner]: '–',
};

export const isKonzern = (o: Owner) => o === Owner.KonzernA || o === Owner.KonzernB || o === Owner.KonzernC;

export interface Building {
  id: number;
  x: number; // Kachel (Ursprungsecke des Grundrisses)
  y: number;
  w: number; // Grundriss in Kacheln (auch 0,5 bei geteilten Grundstücken)
  d: number;
  ox: number; // Versatz innerhalb der Kachel (0 oder 0,5)
  oy: number;
  type: BType;
  variant: number; // Grafikvariante
  floors: number;
  year: number;
  condition: number; // 0..1
  owner: Owner;
  units: number; // simulierte Wohnungen (1 = 4 echte)
  lage: number; // 0..1
  district: District;
  socialUntil: number; // Jahr, 0 = keine Bindung
  name?: string;
  planned?: boolean; // möglicher Neubau auf Bauland (erst sichtbar, wenn gebaut)
  parcel?: number;
}

export type ParcelKind = 'flaeche' | 'nachverdichtung' | 'luecke';
export interface Parcel {
  id: number;
  name: string;
  kind: ParcelKind; // Brache/Feld, Nachverdichtung (Höfe) oder Baulücken (immer bebaubar)
  tiles: number[]; // Kachelindizes
  cx: number;
  cy: number;
}

export interface City {
  seed: number;
  n: number;
  ground: Uint8Array;
  height: Uint8Array;
  district: Uint8Array;
  lage: Float32Array;
  roadMask: Uint8Array; // Bits: 1=N(-y) 2=E(+x) 4=S(+y) 8=W(-x)
  bridge: Uint8Array; // 1 = Straßen-/Bahnbrücke über Wasser
  arterial: Uint8Array;
  trees: { x: number; y: number; kind: number; s: number }[];
  buildings: Building[];
  tileBuilding: Int32Array; // Kachel -> Gebäude-ID oder -1
  parcels: Parcel[];
  parcelOf: Int16Array; // Kachel -> Parzellen-ID oder -1
  center: { x: number; y: number };
  station: { x: number; y: number };
}

export const idx = (x: number, y: number, n = MAP_N) => y * n + x;
