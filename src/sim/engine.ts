// Steuert ein Modell über die Zeit: Zeitleiste der Einstellungen, Schnappschüsse, Zurückspulen.
// Läuft im Web Worker (oder ersatzweise im Hauptthread).
import { generateCity } from '../city/generate';
import { City } from '../city/types';
import { LenaEntry, Model, MonthStats, SimState, scaleCounts } from './model';
import { K, Settings } from './params';

export interface LenaFrame extends LenaEntry { appliedB: number[]; foundB: number; searchMonths: number }
export interface Frame { t: number; stats: MonthStats; b: Float32Array; lena: LenaFrame | null }

export type ToEngine =
  | { type: 'init'; seed: number; settings: Settings }
  | { type: 'advance'; upTo: number }
  | { type: 'settings'; from: number; settings: Settings }
  | { type: 'inspect'; b: number; t: number; req: number }
  | { type: 'reset'; settings: Settings };

export type FromEngine =
  | { type: 'ready'; units: number }
  | { type: 'frames'; frames: Frame[] }
  | { type: 'truncate'; from: number }
  | { type: 'inspect'; req: number; data: ReturnType<Model['inspect']> | null };

const KEY_EVERY = 12;

export class Engine {
  city!: City;
  model!: Model;
  private keys = new Map<number, SimState>(); // Zustand zu Beginn von Monat t
  private timeline: { month: number; settings: Settings }[] = [];
  private post: (m: FromEngine, transfer?: Transferable[]) => void;

  constructor(post: (m: FromEngine, transfer?: Transferable[]) => void) { this.post = post; }

  settingsAt(t: number): Settings {
    let s = this.timeline[0].settings;
    for (const e of this.timeline) if (e.month <= t) s = e.settings;
    return s;
  }

  private stepOnce(): Frame {
    const t = this.model.s.t;
    if (t % KEY_EVERY === 0 && !this.keys.has(t)) this.keys.set(t, this.model.snapshot());
    const stats = scaleCounts(this.model.step(this.settingsAt(t)));
    const ms = this.model.s;
    const le = ms.lenaLog.length && ms.lenaLog[ms.lenaLog.length - 1].t === t ? ms.lenaLog[ms.lenaLog.length - 1] : null;
    const lena: LenaFrame | null = le ? { ...le, appliedB: le.applied.map((d) => ms.dB[d]), foundB: le.found >= 0 ? ms.dB[le.found] : -1, searchMonths: ms.lena >= 0 ? ms.hSearch[ms.lena] : 0 } : null;
    return { t, stats, b: this.model.buildingFrame(), lena };
  }

  // Zustand auf Beginn von Monat t bringen (ohne Ausgabe)
  private seek(t: number) {
    let k = Math.floor(t / KEY_EVERY) * KEY_EVERY;
    while (k > 0 && !this.keys.has(k)) k -= KEY_EVERY;
    this.model.restore(this.keys.get(k)!);
    while (this.model.s.t < t) this.model.step(this.settingsAt(this.model.s.t));
    for (const key of [...this.keys.keys()]) if (key > t) this.keys.delete(key);
  }

  handle(msg: ToEngine) {
    switch (msg.type) {
      case 'init': {
        this.city = generateCity(msg.seed);
        this.model = new Model(this.city, msg.seed);
        this.keys.clear();
        this.timeline = [{ month: 0, settings: msg.settings }];
        this.post({ type: 'ready', units: this.model.s.dB.length });
        this.advance(1);
        break;
      }
      case 'reset': {
        this.seek(0);
        this.timeline = [{ month: 0, settings: msg.settings }];
        this.post({ type: 'truncate', from: 0 });
        this.advance(1);
        break;
      }
      case 'advance': this.advance(msg.upTo); break;
      case 'settings': {
        const from = Math.max(0, msg.from);
        if (from < this.model.s.t) {
          this.seek(from);
          this.post({ type: 'truncate', from });
        }
        this.timeline = this.timeline.filter((e) => e.month < from);
        this.timeline.push({ month: from, settings: msg.settings });
        if (!this.timeline.length || this.timeline[0].month !== 0) this.timeline.unshift({ month: 0, settings: msg.settings });
        if (this.model.s.t === from) this.advance(from + 1);
        break;
      }
      case 'inspect': {
        // Details zum angezeigten Monat: Zustand am Ende von Monat t
        const target = msg.t + 1;
        if (target === this.model.s.t) { this.post({ type: 'inspect', req: msg.req, data: this.model.inspect(msg.b) }); break; }
        let k = Math.floor(target / KEY_EVERY) * KEY_EVERY;
        while (k > 0 && !this.keys.has(k)) k -= KEY_EVERY;
        const snap = this.keys.get(k);
        if (!snap || target > this.model.s.t) { this.post({ type: 'inspect', req: msg.req, data: null }); break; }
        const tmp = new Model(this.city, this.city.seed, snap);
        while (tmp.s.t < target) tmp.step(this.settingsAt(tmp.s.t));
        this.post({ type: 'inspect', req: msg.req, data: tmp.inspect(msg.b) });
        break;
      }
    }
  }

  private advance(upTo: number) {
    const end = Math.min(K.MONTHS, upTo);
    const frames: Frame[] = [];
    while (this.model.s.t < end) frames.push(this.stepOnce());
    if (frames.length) this.post({ type: 'frames', frames }, frames.map((f) => f.b.buffer));
  }
}
