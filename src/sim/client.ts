// Verbindung zur Simulation: bevorzugt im Web Worker (inline gebündelt),
// ersatzweise im Hauptthread, falls ein Browser über file:// keine Worker erlaubt.
import SimWorker from './worker?worker&inline';
import { Engine, FromEngine, ToEngine } from './engine';

export interface SimClient {
  send(m: ToEngine): void;
  onMessage: (m: FromEngine) => void;
  mode: 'worker' | 'main';
  destroy(): void;
}

export function createSimClient(): SimClient {
  const client: SimClient = { send: () => {}, onMessage: () => {}, mode: 'worker', destroy: () => {} };
  const sent: ToEngine[] = [];
  try {
    const w = new SimWorker();
    w.onmessage = (e: MessageEvent<FromEngine>) => client.onMessage(e.data);
    let failed = false;
    w.onerror = (e) => {
      if (failed) return;
      failed = true;
      console.warn('Worker nicht verfügbar, Simulation läuft im Hauptthread.', e.message);
      w.terminate();
      fallback(client, sent);
    };
    client.send = (m) => { if (failed) return; sent.push(m); w.postMessage(m); };
    client.destroy = () => w.terminate();
  } catch {
    fallback(client, []);
  }
  return client;
}

function fallback(client: SimClient, replay: ToEngine[]) {
  client.mode = 'main';
  const engine = new Engine((m) => setTimeout(() => client.onMessage(m), 0));
  const queue: ToEngine[] = [...replay];
  let busy = false;
  const pump = () => {
    if (busy) return;
    const m = queue.shift();
    if (!m) return;
    busy = true;
    setTimeout(() => { engine.handle(m); busy = false; pump(); }, 0);
  };
  client.send = (m) => { queue.push(m); pump(); };
  client.destroy = () => { queue.length = 0; };
  pump();
}
