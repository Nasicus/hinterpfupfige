import { lazy, Suspense, useLayoutEffect, useRef } from 'react';
import type { Town } from '../data';
import { formatNumber } from '../geo';
import { useT } from '../i18n';

const TownMap = lazy(() => import('./TownMap').then(m => ({ default: m.TownMap }))); // brings Leaflet

export function TownDialog({ town, onClose }: { town: Town; onClose: () => void }) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);
  // layout effect: open before the map measures itself
  useLayoutEffect(() => { if (!ref.current!.open) ref.current!.showModal(); }, []);
  return (
    <dialog ref={ref} className="towndialog" aria-labelledby="towndialog-name" closedby="any" onClose={onClose}>
      <header>
        <h2 id="towndialog-name">{town.name}</h2>
        <span>{t.inhabitants(formatNumber(town.pop))}</span>
        <button type="button" className="btn" onClick={handleClose}>{t.close}</button>
      </header>
      <div className="towndialog-map"><Suspense fallback={<p className="notice">{t.loading}</p>}><TownMap town={town} /></Suspense></div>
    </dialog>
  );

  // not onClose directly: only a real close gives the focus back to the list
  function handleClose() {
    ref.current!.close();
  }
}
