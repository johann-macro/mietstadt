import { useEffect, useRef } from 'react';
import { City } from '../city/types';
import { MapStyle } from '../render/renderer';
import { Cam3, CityScene3D, prepareWorld } from '../render3d/scene3d';

interface Props {
  city: City;
  style: MapStyle;
  camera?: Cam3; // gemeinsame Kamera (Vergleichsansicht)
  onCamera?: () => void;
  onHover?: (id: number | null, sx: number, sy: number) => void;
  onPick?: (id: number | null, tile: [number, number] | null) => void;
  rendererRef?: (r: CityScene3D | null) => void;
}

// Steuerung: linke Maustaste ziehen = verschieben, rechte Maustaste (oder Strg + ziehen) = drehen/neigen,
// Mausrad = zoomen zum Zeiger, WASD/Pfeile = verschieben, Q/E = drehen, R/F = neigen.
export function MapView3D({ city, style, camera, onCamera, onHover, onPick, rendererRef }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const r = useRef<CityScene3D | null>(null);
  const cb = useRef({ onCamera, onHover, onPick, style });
  cb.current = { onCamera, onHover, onPick, style };

  useEffect(() => {
    let alive = true;
    let cleanup = () => {};
    prepareWorld(city).then((prep) => {
      if (!alive) return;
      const cv = ref.current!;
      const rr = new CityScene3D(cv, prep, camera);
      r.current = rr;
      rendererRef?.(rr);
      rr.resize();
      rr.setStyle(cb.current.style);
      (window as any).__scene3d = rr; (window as any).__make3d = (c: HTMLCanvasElement, cam: any) => new CityScene3D(c, prep, cam);
      const ro = new ResizeObserver(() => rr.resize());
      ro.observe(cv);

      let drag: { x: number; y: number; moved: number; rot: boolean } | null = null;
      const pos = (e: MouseEvent) => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] as const; };
      const down = (e: PointerEvent) => {
        if (e.button !== 0 && e.button !== 2) return;
        cv.setPointerCapture(e.pointerId);
        drag = { x: e.clientX, y: e.clientY, moved: 0, rot: e.button === 2 || e.ctrlKey };
        cv.focus();
      };
      let hoverQueued: [number, number] | null = null;
      const move = (e: PointerEvent) => {
        if (drag) {
          const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
          drag.moved += Math.abs(dx) + Math.abs(dy);
          const b = cv.getBoundingClientRect();
          if (drag.moved > 3) {
            if (drag.rot) rr.rotate(-dx * 0.006, dy * 0.004);
            else rr.panScreen(drag.x - b.left, drag.y - b.top, e.clientX - b.left, e.clientY - b.top);
            cb.current.onCamera?.();
            cv.style.cursor = drag.rot ? 'move' : 'grabbing';
          }
          drag.x = e.clientX; drag.y = e.clientY;
          return;
        }
        hoverQueued = [...pos(e)] as [number, number];
      };
      const up = (e: PointerEvent) => {
        cv.style.cursor = '';
        if (drag && drag.moved <= 3 && !drag.rot) {
          const [sx, sy] = pos(e);
          cb.current.onPick?.(rr.pick(sx, sy), rr.tileAt(sx, sy));
        }
        drag = null;
      };
      const leave = () => { hoverQueued = null; rr.setHover(null); cb.current.onHover?.(null, 0, 0); };
      const wheel = (e: WheelEvent) => {
        e.preventDefault();
        const [sx, sy] = pos(e);
        rr.zoomAt(sx, sy, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)));
        cb.current.onCamera?.();
      };
      const ctx = (e: Event) => e.preventDefault();
      const keys = new Set<string>();
      const kd = (e: KeyboardEvent) => {
        const t = e.target as HTMLElement;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
        const k = e.key.toLowerCase();
        if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', 'q', 'e', 'r', 'f'].includes(k)) { keys.add(k); e.preventDefault(); }
      };
      const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
      let raf = 0, last = performance.now();
      const tick = (t: number) => {
        const dt = Math.min(50, t - last); last = t;
        if (keys.size && cv.offsetParent !== null) {
          const v = 0.9 * dt;
          let dx = 0, dy = 0;
          if (keys.has('arrowleft') || keys.has('a')) dx += v;
          if (keys.has('arrowright') || keys.has('d')) dx -= v;
          if (keys.has('arrowup') || keys.has('w')) dy += v;
          if (keys.has('arrowdown') || keys.has('s')) dy -= v;
          if (dx || dy) rr.panKeys(dx, dy);
          if (keys.has('q')) rr.rotate(dt * 0.0016, 0);
          if (keys.has('e')) rr.rotate(-dt * 0.0016, 0);
          if (keys.has('r')) rr.rotate(0, dt * 0.001);
          if (keys.has('f')) rr.rotate(0, -dt * 0.001);
          cb.current.onCamera?.();
        }
        if (hoverQueued) {
          const [sx, sy] = hoverQueued; hoverQueued = null;
          const id = rr.pick(sx, sy);
          rr.setHover(id);
          cb.current.onHover?.(id, sx, sy);
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      cv.addEventListener('pointerdown', down);
      cv.addEventListener('pointermove', move);
      cv.addEventListener('pointerup', up);
      cv.addEventListener('pointerleave', leave);
      cv.addEventListener('wheel', wheel, { passive: false });
      cv.addEventListener('contextmenu', ctx);
      window.addEventListener('keydown', kd);
      window.addEventListener('keyup', ku);
      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        rr.destroy();
        rendererRef?.(null);
        r.current = null;
        cv.removeEventListener('pointerdown', down);
        cv.removeEventListener('pointermove', move);
        cv.removeEventListener('pointerup', up);
        cv.removeEventListener('pointerleave', leave);
        cv.removeEventListener('wheel', wheel);
        cv.removeEventListener('contextmenu', ctx);
        window.removeEventListener('keydown', kd);
        window.removeEventListener('keyup', ku);
      };
    });
    return () => { alive = false; cleanup(); };
  }, [city]);

  useEffect(() => { r.current?.setStyle(style); }, [style]);

  return <canvas ref={ref} className="map-canvas" tabIndex={0} aria-label="3D-Karte der Modellstadt" />;
}
