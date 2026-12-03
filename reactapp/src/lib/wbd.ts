// reactapp/src/lib/wbd.ts — fetch a HUC8 outline from the public USGS
// Watershed Boundary Dataset service (CORS-enabled). Falls back to the
// watershed's bounding box when the service is slow or down, so the demo never
// shows an empty map.
import type { Feature, FeatureCollection } from 'geojson';
import type { Area } from '../api/types';

const WBD_HUC8 = 'https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer/4/query';
const cache = new Map<string, Promise<Feature>>();

export function bboxFeature(area: Area): Feature {
  const [w, s, e, n] = area.bbox;
  return {
    type: 'Feature',
    properties: { huc8: area.huc8, approximate: true },
    geometry: { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] },
  };
}

async function fetchOutline(area: Area): Promise<Feature> {
  const params = new URLSearchParams({
    where: `huc8='${area.huc8}'`,
    outFields: 'huc8,name',
    outSR: '4326',
    maxAllowableOffset: '0.002',
    f: 'geojson',
  });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(`${WBD_HUC8}?${params}`, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`WBD HTTP ${res.status}`);
    const fc = (await res.json()) as FeatureCollection;
    const f = fc.features?.[0];
    if (!f?.geometry) throw new Error('WBD returned no geometry');
    return { ...f, properties: { huc8: area.huc8 } };
  } finally {
    clearTimeout(timer);
  }
}

export function areaOutline(area: Area): Promise<Feature> {
  let p = cache.get(area.huc8);
  if (!p) {
    p = fetchOutline(area).catch((err: unknown) => {
      console.warn(`Using the bounding box for HUC8 ${area.huc8}:`, err);
      return bboxFeature(area);
    });
    cache.set(area.huc8, p);
  }
  return p;
}
