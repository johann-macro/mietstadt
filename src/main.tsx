import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './styles.css';
import { bootStep, nextPaint } from './boot';

// Schrittweise laden, damit der Ladebildschirm zwischendurch gezeichnet wird
(async () => {
  bootStep('Schriften werden geladen …', 15);
  await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 1500))]);
  bootStep('Stadt wird erzeugt …', 30);
  await nextPaint();
  const { App } = await import('./ui/App'); // erzeugt Stadt und startet die Simulation
  bootStep('Gebäude werden gezeichnet, Simulation rechnet die Vorgeschichte …', 60);
  await nextPaint();
  createRoot(document.getElementById('root')!).render(<App />);
})();
