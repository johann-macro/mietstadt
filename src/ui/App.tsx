import { useMemo, useState } from 'react';
import { generateCity } from '../city/generate';
import { BTYPE_NAMES, DISTRICT_NAMES, OWNER_NAMES } from '../city/types';
import { MapView } from './MapView';

export function App() {
  const city = useMemo(() => generateCity(1), []);
  const [hover, setHover] = useState<{ id: number; x: number; y: number } | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const style = useMemo(() => ({ selected: sel, showParcels: false }), [sel]);
  const hb = hover ? city.buildings[hover.id] : null;
  return (
    <div className="app">
      <div className="map-wrap">
        <MapView city={city} style={style}
          onHover={(id, x, y) => setHover(id === null ? null : { id, x, y })}
          onPick={(id) => setSel(id)} />
        {hb && hover && (
          <div className="tooltip" style={{ left: hover.x + 14, top: hover.y + 14 }}>
            <div className="tt-title">{hb.name ?? BTYPE_NAMES[hb.type]}</div>
            <div className="tt-row">{DISTRICT_NAMES[hb.district]} · Baujahr {hb.year}</div>
            {hb.units > 0 && <div className="tt-row">{hb.units * 4} Wohnungen · {OWNER_NAMES[hb.owner]}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
