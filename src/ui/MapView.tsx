import { useEffect, useRef } from 'react';
import { City } from '../city/types';
import { Camera, CityRenderer, MapStyle } from '../render/renderer';

interface Props {
  city: City;
  style: MapStyle;
  camera?: Camera; // gemeinsame Kamera (Vergleichsansicht)
  onCamera?: () => void;
  onHover?: (id: number | null, sx: number, sy: number) => void;
  onPick?: (id: number | null, tile: [number, number] | null) => void;
  rendererRef?: (r: CityRenderer | null) => void;
}

export function MapView({ city, style, camera, onCamera, onHover, onPick, rendererRef }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const r = useRef<CityRenderer | null>(null);
  const cb = useRef({ onCamera, onHover, onPick });
  cb.current = { onCamera, onHover, onPick };

  useEffect(() => {
    const cv = ref.current!;
    const rr = new CityRenderer(cv, city, camera);
    r.current = rr;
    rendererRef?.(rr);
    rr.resize();
    if (!camera) { rr.cam.zoom = Math.max(0.25, Math.min(1, rr.viewW / 3600)); rr.clampCam(); }
    rr.onCamera = () => cb.current.onCamera?.();
    // Übersicht vorab zeichnen (läuft noch hinter dem Ladebildschirm)
    rr.prepareOverview();
    // Test-Hilfe: Kamera auf Kachel setzen
    (window as any).__rr = rr;
    (window as any).__setCam = (tx: number, ty: number, z: number) => {
      rr.cam.x = (tx - ty) * 32; rr.cam.y = (tx + ty) * 16; rr.cam.zoom = z; rr.clampCam(); rr.invalidate(); cb.current.onCamera?.();
    };
    const ro = new ResizeObserver(() => rr.resize());
    ro.observe(cv);

    let drag: { x: number; y: number; moved: number; hist: [number, number, number][] } | null = null;
    const pos = (e: MouseEvent) => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] as const; };
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      cv.setPointerCapture(e.pointerId); rr.stopMotion();
      drag = { x: e.clientX, y: e.clientY, moved: 0, hist: [[e.clientX, e.clientY, performance.now()]] }; cv.focus();
      if (rr.hover !== null) { rr.hover = null; rr.invalidate(); cb.current.onHover?.(null, 0, 0); }
    };
    const move = (e: PointerEvent) => {
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        drag.moved += Math.abs(dx) + Math.abs(dy);
        drag.x = e.clientX; drag.y = e.clientY;
        const now = performance.now();
        drag.hist.push([e.clientX, e.clientY, now]);
        while (drag.hist.length > 2 && now - drag.hist[0][2] > 90) drag.hist.shift();
        if (drag.moved > 3) { rr.pan(dx, dy); cb.current.onCamera?.(); cv.style.cursor = 'grabbing'; }
        return;
      }
      const [sx, sy] = pos(e);
      const id = rr.pick(sx, sy);
      if (id !== rr.hover) { rr.hover = id; rr.invalidate(); }
      cb.current.onHover?.(id, sx, sy);
    };
    const up = (e: PointerEvent) => {
      cv.style.cursor = '';
      if (drag && drag.moved <= 3) {
        const [sx, sy] = pos(e);
        cb.current.onPick?.(rr.pick(sx, sy), rr.tileAt(sx, sy));
      } else if (drag) {
        // Schwung: Geschwindigkeit der letzten Bewegung weiterlaufen lassen
        const h = drag.hist, a = h[0], b = h[h.length - 1], dt = b[2] - a[2];
        if (dt > 0 && performance.now() - b[2] < 60) {
          const vx = (b[0] - a[0]) / dt, vy = (b[1] - a[1]) / dt;
          const sp = Math.hypot(vx, vy), max = 3;
          if (sp > 0.15) rr.vel = sp > max ? [(vx / sp) * max, (vy / sp) * max] : [vx, vy];
        }
      }
      drag = null;
    };
    const leave = () => { rr.hover = null; rr.invalidate(); cb.current.onHover?.(null, 0, 0); };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const [sx, sy] = pos(e);
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      if (e.ctrlKey) {
        // Zwei-Finger-Zoom auf dem Trackpad (kommt als Mausrad mit Strg)
        rr.stopMotion();
        rr.zoomAt(sx, sy, Math.exp(-e.deltaY * unit * 0.01));
        cb.current.onCamera?.();
      } else if (e.deltaX !== 0 && e.deltaMode === 0) {
        // Zwei-Finger-Wischen auf dem Trackpad: verschieben
        rr.stopMotion();
        rr.pan(-e.deltaX, -e.deltaY);
        cb.current.onCamera?.();
      } else {
        // Mausrad: weich zoomen
        const d = Math.max(-240, Math.min(240, e.deltaY * unit));
        rr.zoomSmooth(sx, sy, Math.exp(-d * 0.0022));
      }
    };
    const keys = new Set<string>();
    const kd = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) { keys.add(k); e.preventDefault(); }
    };
    const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    let raf = 0, last = performance.now();
    // Mit ?fps in der Adresse: Bildrate und Zeichenweg anzeigen (zum Melden von Ruckeln)
    let fpsEl: HTMLDivElement | null = null, fpsN = 0, fpsT = last, worst = 0;
    if (/[?&]fps/.test(location.search) && cv.parentElement) {
      fpsEl = document.createElement('div');
      fpsEl.className = 'fps-meter';
      cv.parentElement.appendChild(fpsEl);
    }
    const tick = (t: number) => {
      const raw = t - last;
      const dt = Math.min(50, raw); last = t;
      if (fpsEl) {
        fpsN++; worst = Math.max(worst, raw);
        if (t - fpsT > 1000) {
          fpsEl.textContent = `${rr.mode3 === 'webgl' ? 'WebGL' : 'Canvas 2D'} · ${Math.round((fpsN * 1000) / (t - fpsT))} fps · max ${Math.round(worst)} ms`;
          fpsN = 0; fpsT = t; worst = 0;
        }
      }
      if (keys.size && cv.offsetParent !== null) {
        const v = 0.9 * dt;
        let dx = 0, dy = 0;
        if (keys.has('arrowleft') || keys.has('a')) dx += v;
        if (keys.has('arrowright') || keys.has('d')) dx -= v;
        if (keys.has('arrowup') || keys.has('w')) dy += v;
        if (keys.has('arrowdown') || keys.has('s')) dy -= v;
        rr.pan(dx, dy); cb.current.onCamera?.();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointerleave', leave);
    cv.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => {
      cancelAnimationFrame(raf);
      fpsEl?.remove();
      ro.disconnect();
      rr.destroy();
      rendererRef?.(null);
      cv.removeEventListener('pointerdown', down);
      cv.removeEventListener('pointermove', move);
      cv.removeEventListener('pointerup', up);
      cv.removeEventListener('pointerleave', leave);
      cv.removeEventListener('wheel', wheel);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    };
  }, [city]);

  useEffect(() => { r.current?.setStyle(style); }, [style]);

  return <canvas ref={ref} className="map-canvas" tabIndex={0} aria-label="Karte der Modellstadt" />;
}
