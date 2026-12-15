import { useMemo, useState } from 'react';
import { BTYPE_NAMES, DISTRICT_NAMES, OWNER_NAMES } from '../city/types';
import { MapStyle } from '../render/renderer';
import { BS } from '../sim/model';
import { MapView } from './MapView';
import { curFrame } from './selectors';
import { CityKey, sharedCity, useStore } from './store';
import { KpiStrip } from './TopBar';
import { BF, NBF } from '../sim/model';

export function CityPane({ k }: { k: CityKey }) {
  const c = useStore((s) => s.cities[k]);
  const selected = useStore((s) => s.selected);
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
        <MapView city={sharedCity} style={style}
          onHover={(id, x, y) => setHover(id === null ? null : { id, x, y })}
          onPick={(id) => useStore.getState().select(id)} />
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
