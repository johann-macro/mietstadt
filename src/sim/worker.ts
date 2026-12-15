// Web Worker: führt die Simulation aus, damit die Karte flüssig bleibt.
import { Engine, ToEngine } from './engine';

const engine = new Engine((m, transfer) => (self as unknown as Worker).postMessage(m, transfer ?? []));
self.onmessage = (e: MessageEvent<ToEngine>) => engine.handle(e.data);
