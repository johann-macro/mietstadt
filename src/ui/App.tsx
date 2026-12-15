import { useEffect } from 'react';
import { bootDone, nextPaint } from '../boot';
import { CityPane } from './CityPane';
import { CompareView } from './CompareView';
import { HelpModal, ModelModal } from './Modals';
import { useStore } from './store';
import { TopBar } from './TopBar';

export function App() {
  const tab = useStore((s) => s.tab);
  const ready = useStore((s) => s.cities.A.frames.length > 0);
  useEffect(() => { if (ready) nextPaint().then(nextPaint).then(bootDone); }, [ready]);
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'BUTTON')) return;
      const st0 = useStore.getState();
      if (st0.showHelp || st0.showModel) return;
      if (e.code === 'Space') { e.preventDefault(); const s = useStore.getState(); s.setPlaying(!s.playing); }
    };
    window.addEventListener('keydown', kd);
    return () => window.removeEventListener('keydown', kd);
  }, []);
  return (
    <div className="app">
      <TopBar />
      {tab === 'V' ? <CompareView /> : <CityPane k={tab} key={tab} />}
      <HelpModal />
      <ModelModal />
    </div>
  );
}
