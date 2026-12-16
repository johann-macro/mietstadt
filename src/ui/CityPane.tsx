import { RotateCcw, UserRound } from 'lucide-react';
import { useMemo, useRef } from 'react';
import { create } from 'zustand';
import { BTYPE_NAMES, DISTRICT_NAMES, OWNER_NAMES, idx } from '../city/types';
import { MapStyle } from '../render/renderer';
import { CityScene3D } from '../render3d/scene3d';
import { BF, BS, NBF } from '../sim/model';
import { fmt1 } from './format';
import { colorFn, layerById } from './layers';
import { LeftPanel, flash } from './LeftPanel';
import { MapView } from './MapView';
import { MapView3D } from './MapView3D';
import { RightPanel } from './RightPanel';
import { curFrame } from './selectors';
import { CityKey, monthLabel, sharedCity, useStore } from './store';
import { KpiStrip } from './TopBar';
import { ChartsPanel } from './ChartsPanel';
import { LenaCard, useLenaMarkers } from './LenaCard';

// Gebäude, die (noch) nicht stehen, und Baustellen aus dem Monatsbild
export function useMapStyle(k: CityKey): MapStyle {
  const c = useStore((s) => s.cities[k]);
  const selected = useStore((s) => s.selected);
  const layer = useStore((s) => s.layer);
  const filter = useStore((s) => s.filter);
  const zoning = useStore((s) => s.zoning);
  const f = curFrame(c);
  const bauland = c.settings.bauland;
  const markers = useLenaMarkers(k);
  return useMemo(() => {
    const hidden = new Set<number>();
    const construction = new Map<number, number>();
    const parcelBuilt = new Map<number, 'building' | 'built'>();
    for (const b of sharedCity.buildings) {
      if (!b.planned) continue;
      const st = f ? f.b[b.id * NBF + BF.state] : BS.PLANNED;
      if (st === BS.PLANNED || st === BS.PERMIT) hidden.add(b.id);
      else if (st === BS.BUILD) construction.set(b.id, f!.b[b.id * NBF + BF.progress]);
      if (b.parcel !== undefined && st !== BS.PLANNED) parcelBuilt.set(b.parcel, st === BS.DONE && parcelBuilt.get(b.parcel) !== 'building' ? 'built' : 'building');
    }
    const l = layerById(layer);
    return {
      selected, hidden, construction, markers,
      colorOf: colorFn(l, f, filter),
      wash: l.id !== 'normal',
      showParcels: zoning || l.id === 'baustellen',
      parcelState: (pid: number) => parcelBuilt.get(pid) ?? (bauland.includes(pid) ? 'zoned' : 'free'),
    };
  }, [f, selected, layer, filter, zoning, bauland, markers]);
}

// Hover-Zustand in eigenem kleinen Store: nur der Tooltip wird neu gezeichnet, nicht die ganze Oberfläche
const useHover = create<{ h: { id: number; x: number; y: number } | null }>(() => ({ h: null }));

function MapTooltip({ k }: { k: CityKey }) {
  const hover = useHover((s) => s.h);
  const c = useStore((s) => s.cities[k]);
  const hb = hover ? sharedCity.buildings[hover.id] : null;
  if (!hb || !hover) return null;
  const f = curFrame(c);
  const unitsReal = hb.units * 4;
  const rent = f ? f.b[hb.id * NBF + BF.rent] : 0;
  return (
    <div className="tooltip" style={{ left: hover.x + 14, top: hover.y + 14 }}>
      <div className="tt-title">{hb.name ?? BTYPE_NAMES[hb.type]}</div>
      <div className="tt-row">{DISTRICT_NAMES[hb.district]}{hb.year && !hb.planned ? ` · Baujahr ${hb.year}` : ''}</div>
      {unitsReal > 0 && <div className="tt-row">{unitsReal} Wohnungen · {OWNER_NAMES[(f ? f.b[hb.id * NBF + BF.owner] : hb.owner) as keyof typeof OWNER_NAMES]}</div>}
      {rent > 0 && <div className="tt-row">Ø Miete {fmt1(rent)} €/m²</div>}
    </div>
  );
}

export function CityPane({ k }: { k: CityKey }) {
  const gfx = useStore((s) => s.gfx);
  const zoning = useStore((s) => s.zoning);
  const toast = useStore((s) => s.toast);
  const lenaOn = useStore((s) => s.lenaOn);
  const scene = useRef<CityScene3D | null>(null);
  const style = useMapStyle(k);
  const f = curFrame(useStore.getState().cities[k]);

  const onPick = (id: number | null, tile: [number, number] | null) => {
    const st = useStore.getState();
    if (st.zoning && tile) {
      const pid = sharedCity.parcelOf[idx(tile[0], tile[1], sharedCity.n)];
      if (pid >= 0) {
        const c = st.cities[k];
        const p = sharedCity.parcels[pid];
        const on = c.settings.bauland.includes(pid);
        const started = sharedCity.buildings.some((b) => b.parcel === pid && f && f.b[b.id * NBF + BF.state] !== BS.PLANNED);
        if (on && started) { flash(`${p.name}: Hier wird schon gebaut, das Bauland bleibt.`); return; }
        st.updateSettings(k, (x) => { x.bauland = on ? x.bauland.filter((q) => q !== pid) : [...x.bauland, pid].sort((a, b) => a - b); return x; });
        flash(on ? `${p.name}: kein Bauland mehr` : `${p.name} ist jetzt Bauland. Investoren prüfen jedes Quartal, ob sich Bauen lohnt.`);
        return;
      }
    }
    st.select(id);
  };
  const onHover = (id: number | null, x: number, y: number) => {
    const cur = useHover.getState().h;
    if (id === null) { if (cur) useHover.setState({ h: null }); return; }
    useHover.setState({ h: { id, x, y } });
  };

  return (
    <div className="city-pane">
      <KpiStrip k={k} />
      <div className="workspace">
        <LeftPanel k={k} />
        <div className="center">
        <div className={zoning ? 'map-wrap zoning' : 'map-wrap'}>
          {gfx === '3d'
            ? <MapView3D city={sharedCity} style={style} rendererRef={(r) => (scene.current = r)} onHover={onHover} onPick={onPick} />
            : <MapView city={sharedCity} style={style} onHover={onHover} onPick={onPick} />}
          <MapTooltip k={k} />
          {zoning && <div className="toast">Bauland-Modus: Klicke auf eine freie Fläche (gestrichelt), um sie auszuweisen oder zurückzunehmen.</div>}
          {!zoning && toast && <div className="toast">{toast}</div>}
          <div className="scale-note">1 Wohnung im Modell = 4 echte Wohnungen · {monthLabel(useStore.getState().cities[k].view)}</div>
          <LenaCard k={k} />
          <div className="map-tools">
            <button className={lenaOn ? 'btn small on' : 'btn small'} title="Lena, Auszubildende mit 1.100 € netto, bei der Wohnungssuche begleiten"
              onClick={() => useStore.getState().set({ lenaOn: !lenaOn })}>
              <UserRound size={13} /> Lena begleiten
            </button>
            {gfx === '3d' && (
              <button className="btn small" title="Kamera auf die Startansicht zurücksetzen" onClick={() => scene.current?.resetView()}>
                <RotateCcw size={13} /> Ansicht zurücksetzen
              </button>
            )}
            <div className="seg" title="Grafikmodus: 3D oder vereinfachte 2,5D-Ansicht">
              {(['2d', '3d'] as const).map((m) => (
                <button key={m} className={gfx === m ? 'on' : ''} onClick={() => { localStorage.setItem('mietstadt-grafik', m); useStore.getState().set({ gfx: m }); }}>
                  {m === '3d' ? '3D (Test)' : '2,5D'}
                </button>
              ))}
            </div>
          </div>
        </div>
        <ChartsPanel k={k} />
        </div>
        <RightPanel k={k} />
      </div>
    </div>
  );
}
