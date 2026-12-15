// Ladebildschirm: zeigt Fortschritt, bis Stadt, Grafik und erste Simulationsmonate bereit sind.
export function bootStep(text: string, pct: number) {
  const s = document.getElementById('boot-step'), b = document.getElementById('boot-bar');
  if (s) s.textContent = text;
  if (b) b.style.width = `${pct}%`;
}
export function bootDone() {
  const el = document.getElementById('boot');
  if (!el) return;
  bootStep('Fertig', 100);
  el.style.opacity = '0';
  setTimeout(() => el.remove(), 400);
}
export const nextPaint = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));
