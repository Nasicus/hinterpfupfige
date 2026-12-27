import L from 'leaflet';
import { CANTON_SHAPES } from './cantonShapes';
import type { Pt } from './geo';

export const CH = L.latLngBounds([45.82, 5.95], [47.81, 10.5]);
export const MAP_LIMITS: L.MapOptions = {
  zoomSnap: 1, zoomDelta: 1, wheelPxPerZoomLevel: 90, // fractional zoom leaves seams between tiles
  minZoom: 7, maxZoom: 18, maxBounds: CH.pad(0.3), maxBoundsViscosity: 0.7, // the light map sets no limit of its own
};
export const LEAFLET_PREFIX = '<a href="https://leafletjs.com">Leaflet</a>';

export const toLatLng = (p: Pt): [number, number] => [p.lat, p.lon];
export const makeTooltip = (cls: string): L.TooltipOptions => ({ permanent: true, direction: 'right', offset: [11, 0], className: 'tt ' + cls, interactive: false });
export const makeDot = (p: Pt, radius: number, cls: string) => L.circleMarker(toLatLng(p), { radius, className: cls, interactive: false });
export const makeCanton = (c: number, cls: string) => L.polygon(CANTON_SHAPES[c], { className: 'm-canton ' + cls, interactive: false });
export const makeLine = (a: Pt, b: Pt, cls: string) => L.polyline([toLatLng(a), toLatLng(b)], { className: 'm-line ' + cls, interactive: false });
