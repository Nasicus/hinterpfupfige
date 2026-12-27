import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { attachBasemap, escapeHtml, hideGemeindeLabels } from '../basemap';
import { getPinName, type Town } from '../data';
import { LEAFLET_PREFIX, makeCanton, makeDot, makeTooltip, MAP_LIMITS } from '../overlay';

// one Gemeinde within its canton, to look at
export function TownMap({ town }: { town: Town }) {
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [base, setBase] = useState('light');

  useEffect(() => {
    const map = L.map(mapEl.current!, MAP_LIMITS);
    map.attributionControl.setPrefix(LEAFLET_PREFIX);
    const canton = makeCanton(town.c, 'answer').addTo(map);
    map.fitBounds(canton.getBounds(), { padding: [16, 16] });
    for (const p of town.also ?? []) makeDot(p, 6, 'm-target').addTo(map);
    makeDot(town, 9, 'm-target').bindTooltip(escapeHtml(getPinName(town)), { ...makeTooltip('t-target'), direction: 'auto' }).addTo(map);
    hideGemeindeLabels([town.name]);
    mapRef.current = map;
    return () => { map.remove(); mapRef.current = null; };
  }, [town]);

  useEffect(() => attachBasemap(mapRef.current!, base, () => setBase('osm')), [town, base]);

  return <div ref={mapEl} className="map" />;
}
