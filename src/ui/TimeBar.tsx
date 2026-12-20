// Zeitsteuerung unten auf der Karte: Abspielen, Tempo, Monat und Zeitleiste mit Jahresmarken.
import { Pause, Play, RotateCcw } from 'lucide-react';
import { K } from '../sim/params';
import { CityKey, monthLabel, useStore } from './store';

const YEARS = Array.from({ length: K.MONTHS / 12 }, (_, i) => K.START_YEAR + i);

export function TimeBar() {
  const tab = useStore((s) => s.tab);
  const playing = useStore((s) => s.playing);
  const speed = useStore((s) => s.speed);
  const keys: CityKey[] = tab === 'V' ? ['A', 'B'] : [tab];
  const view = useStore((s) => s.cities[keys[0]].view);
  const computed = useStore((s) => Math.min(...keys.map((k) => s.cities[k].frames.length)));
  const st = useStore.getState();
  const last = K.MONTHS - 1;
  const seek = (t: number) => {
    st.setPlaying(false);
    for (const k of keys) {
      const cc = useStore.getState().cities[k];
      if (t >= cc.frames.length) cc.client.send({ type: 'advance', upTo: t + 1 });
    }
    st.setView(tab === 'V' ? 'both' : keys[0], t);
  };
  const [mon, year] = monthLabel(view).split(' ');
  return (
    <div className="timebar" role="group" aria-label="Zeitsteuerung">
      <button className={playing ? 'tb-play on' : 'tb-play'} title={playing ? 'Pause (Leertaste)' : 'Abspielen (Leertaste)'} aria-label={playing ? 'Pause' : 'Abspielen'}
        onClick={() => st.setPlaying(!playing)}>
        {playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" style={{ marginLeft: 2 }} />}
      </button>
      <div className="tb-date" aria-live="off">
        <span className="tb-mon">{mon}</span>
        <span className="tb-year">{year}</span>
      </div>
      <div className="tb-track" style={{ ['--played' as string]: `${(view / last) * 100}%`, ['--computed' as string]: `${Math.min(1, computed / K.MONTHS) * 100}%` }}>
        <div className="tb-rail"><span className="tb-computed" /><span className="tb-played" /></div>
        <input type="range" min={0} max={last} value={view} aria-label="Zeitleiste" aria-valuetext={monthLabel(view)} onChange={(e) => seek(+e.target.value)} />
        <div className="tb-years" aria-hidden="true">
          {YEARS.map((y, i) => (
            <button key={y} tabIndex={-1} style={{ left: `${((i * 12) / last) * 100}%` }} className={view >= i * 12 ? 'past' : ''} onClick={() => seek(i * 12)}>
              {i % 2 === 0 || YEARS.length < 10 ? y : ''}
            </button>
          ))}
        </div>
      </div>
      <div className="tb-speed" role="group" aria-label="Geschwindigkeit">
        {([1, 4, 16] as const).map((v) => (
          <button key={v} className={speed === v ? 'on' : ''} onClick={() => st.setSpeed(v)} title={`${v} ${v === 1 ? 'Monat' : 'Monate'} pro Sekunde`}>{v}×</button>
        ))}
      </div>
      <button className="tb-reset" title="Neu starten (Ausgangszustand)" aria-label="Neu starten"
        onClick={() => { st.setPlaying(false); st.restart(tab === 'V' ? 'both' : keys[0]); }}>
        <RotateCcw size={15} />
      </button>
    </div>
  );
}
