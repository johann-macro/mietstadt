import { useMemo, useState } from 'react';
import { BTYPE_NAMES, DISTRICT_NAMES, OWNER_NAMES } from '../city/types';
import { MapStyle } from '../render/renderer';
import { BS } from '../sim/model';
import { MapView } from './MapView';
import { MapView3D } from './MapView3D';
import { CityScene3D } from '../render3d/scene3d';
import { RotateCcw } from 'lucide-react';
import { useRef } from 'react';
import { curFrame } from './selectors';
import { CityKey, sharedCity, useStore } from './store';
import { KpiStrip } from './TopBar';
import { BF, NBF } from '../sim/model';

export function CityPane({ k }: { k: CityKey }) {
  const c = useStore((s) => s.cities[k]);
  const selected = useStore((s) => s.selected);
  const gfx = useStore((s) => s.gfx);
  const scene = useRef<CityScene3D | null>(null);
  const [hover, setHover] = useState<{ id: number; x: number; y: number } | null>(null);
  const f = curFrame(c);
  const style: MapStyle = useMemo(() => {
    const hidden = new Set<number>();
    const construction = new Map<number, number>();
    for (const b of sharedCity.buildings) {
      if (!b.planned) continue;
      const st = f ? f.b[b.id * NBF + BF.state] : BS.PLANNED;
      if (st === BS.PLANNED || st === BS.PERMIT) hidden.add(b.id);
      else if (st === BS.BUILD) construction.set(b.id, f!.b[b.id * NBF + BF.progress]);
    }
    return { selected, hidden, construction };
  }, [f, selected]);
  const hb = hover ? sharedCity.buildings[hover.id] : null;
  return (
    <div className="city-pane">
      <KpiStrip k={k} />
      <div className="map-wrap">
        {gfx === '3d' ? (
          <MapView3D city={sharedCity} style={style} rendererRef={(r) => (scene.current = r)}
            onHover={(id, x, y) => setHover(id === null ? null : { id, x, y })}
            onPick={(id) => useStore.getState().select(id)} />
        ) : (
          <MapView city={sharedCity} style={style}
            onHover={(id, x, y) => setHover(id === null ? null : { id, x, y })}
            onPick={(id) => useStore.getState().select(id)} />
        )}
        <div className="map-tools">
          {gfx === '3d' && (
            <button className="btn small" title="Kamera auf die Startansicht zurücksetzen" onClick={() => scene.current?.resetView()}>
              <RotateCcw size={13} /> Ansicht zurücksetzen
            </button>
          )}
          <div className="seg" title="Grafikmodus: 3D oder vereinfachte 2,5D-Ansicht">
            {(['3d', '2d'] as const).map((m) => (
              <button key={m} className={gfx === m ? 'on' : ''} onClick={() => { localStorage.setItem('mietstadt-grafik', m); useStore.getState().set({ gfx: m }); }}>
                {m === '3d' ? '3D' : '2,5D'}
              </button>
            ))}
          </div>
        </div>
        {hb && hover && (
          <div className="tooltip" style={{ left: hover.x + 14, top: hover.y + 14 }}>
            <div className="tt-title">{hb.name ?? BTYPE_NAMES[hb.type]}</div>
            <div className="tt-row">{DISTRICT_NAMES[hb.district]} · Baujahr {hb.year || 'im Bau'}</div>
            {hb.units > 0 && <div className="tt-row">{hb.units * 4} Wohnungen · {OWNER_NAMES[hb.owner]}</div>}
          </div>
        )}
        <div className="scale-note">1 Wohnung im Modell = 4 echte Wohnungen</div>
      </div>
    </div>
  );
}
