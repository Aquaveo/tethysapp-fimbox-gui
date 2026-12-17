// reactapp/src/components/AreaMap.tsx — MapLibre map of HUC8 watersheds
// coloured by area-build status (design plan §6.1), optionally with a run's
// flood depth bands and stream. A run with real FIMbox output passes its depth
// picture and streams instead (floodImage, streams). Phase 1 swaps both for the
// WMS layers GeoServer publishes; the outline/status logic stays.
import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource, MapLayerMouseEvent } from 'maplibre-gl';
// MapLibre parses GeoJSON in a web worker. Under Vite the default worker URL
// doesn't resolve (dev pre-bundling, Tethys static paths in prod), so hand it
// an explicit one, as FIMsim GUI does. Without this, no GeoJSON layer draws
// and the map's load event never fires.
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type { Feature, FeatureCollection } from 'geojson';
import type { Area } from '../api/types';
import { api } from '../api/client';
import { DEPTH_CLASSES, type SyntheticFlood } from '../lib/syntheticFlood';
import { AREA_STATUS_COLOR, AREA_STATUS_LABEL } from './StatusChip';

// Esri tiles need no API key (same server FIMsim GUI uses). CARTO's basemaps
// now return an "API KEY REQUIRED" image with HTTP 200, so don't use them
// without a key.
// Topo is the default: rivers, lakes, forest cover and hillshade are the
// context a flood map needs.
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';
const BASEMAPS = {
  topo: {
    label: 'Topo',
    tiles: [`${ESRI}/World_Topo_Map/MapServer/tile/{z}/{y}/{x}`],
    attribution: 'Esri, HERE, Garmin, USGS, NGA, EPA, USDA, NPS',
  },
  street: {
    label: 'Street',
    tiles: [`${ESRI}/World_Street_Map/MapServer/tile/{z}/{y}/{x}`],
    attribution: 'Esri, HERE, Garmin, USGS, EPA',
  },
  satellite: {
    label: 'Satellite',
    tiles: [`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`],
    attribution: 'Esri, Maxar, Earthstar Geographics',
  },
} as const;
type BasemapKey = keyof typeof BASEMAPS;

maplibregl.setWorkerUrl(maplibreWorkerUrl);

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] };

interface Props {
  areas: Area[];
  selected?: string;
  onSelect?: (huc8: string) => void;
  /** Watershed to zoom to; otherwise the map frames every area. */
  focus?: string;
  flood?: SyntheticFlood | null;
  /** Real FIMbox depth as a picture, drawn instead of `flood`'s corridors. */
  floodImage?: { url: string; coordinates: [number, number][] };
  /** Real stream network; overrides `flood`'s synthetic river. */
  streams?: FeatureCollection;
  floodOpacity?: number;
  showDepth?: boolean;
  showStream?: boolean;
  className?: string;
}

function unionBbox(areas: Area[]): [number, number, number, number] {
  return areas.reduce<[number, number, number, number]>(
    (b, a) => [Math.min(b[0], a.bbox[0]), Math.min(b[1], a.bbox[1]), Math.max(b[2], a.bbox[2]), Math.max(b[3], a.bbox[3])],
    [180, 90, -180, -90],
  );
}

export default function AreaMap({
  areas, selected, onSelect, focus, flood, floodImage, streams, floodOpacity = 0.8, showDepth = true, showStream = true,
  className,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const onSelectRef = useRef(onSelect);
  const [ready, setReady] = useState(false);
  const [outlines, setOutlines] = useState<Record<string, Feature>>({});
  const [basemap, setBasemap] = useState<BasemapKey>('topo');

  useEffect(() => { onSelectRef.current = onSelect; });

  // ── Build the map once ──
  useEffect(() => {
    if (!container.current) return;
    const map = new maplibregl.Map({
      container: container.current,
      style: {
        version: 8,
        sources: {
          basemap: { type: 'raster', tiles: [...BASEMAPS.topo.tiles], tileSize: 256, attribution: BASEMAPS.topo.attribution },
          areas: { type: 'geojson', data: EMPTY },
          flood: { type: 'geojson', data: EMPTY },
          stream: { type: 'geojson', data: EMPTY },
        },
        layers: [
          { id: 'basemap', type: 'raster', source: 'basemap' },
          {
            id: 'area-fill', type: 'fill', source: 'areas',
            paint: {
              'fill-color': ['get', 'color'],
              'fill-opacity': ['case', ['get', 'selected'], 0.32, 0.14],
            },
          },
          {
            // Depth corridors: widthM metres wide at every zoom (px0 · 2^zoom).
            id: 'flood-fill', type: 'line', source: 'flood',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': ['match', ['get', 'depthClass'],
                0, DEPTH_CLASSES[0].color, 1, DEPTH_CLASSES[1].color, DEPTH_CLASSES[2].color],
              'line-width': ['interpolate', ['exponential', 2], ['zoom'],
                0, ['get', 'px0'], 22, ['*', ['get', 'px0'], 4194304]],
              'line-opacity': 0.8,
            },
          },
          {
            id: 'stream', type: 'line', source: 'stream',
            paint: { 'line-color': '#123458', 'line-width': 2 },
          },
          {
            id: 'area-line', type: 'line', source: 'areas',
            paint: {
              'line-color': ['get', 'color'],
              'line-width': ['case', ['get', 'selected'], 3.5, 2],
            },
          },
        ],
      },
      bounds: [-125, 24, -66, 50],
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    const hover = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
    map.on('mousemove', 'area-fill', (e: MapLayerMouseEvent) => {
      const p = e.features?.[0]?.properties;
      if (!p) return;
      map.getCanvas().style.cursor = onSelectRef.current ? 'pointer' : '';
      hover.setLngLat(e.lngLat)
        .setHTML(`<strong>${p.name}</strong><br>HUC8 ${p.huc8} · ${p.statusLabel}`)
        .addTo(map);
    });
    map.on('mouseleave', 'area-fill', () => {
      map.getCanvas().style.cursor = '';
      hover.remove();
    });
    map.on('click', 'area-fill', (e: MapLayerMouseEvent) => {
      const huc8 = e.features?.[0]?.properties?.huc8;
      if (huc8) onSelectRef.current?.(String(huc8));
    });
    map.on('click', 'flood-fill', (e: MapLayerMouseEvent) => {
      const deepest = Math.max(...(e.features ?? []).map((f) => Number(f.properties?.depthClass ?? 0)));
      const cls = DEPTH_CLASSES[deepest];
      hover.remove();
      new maplibregl.Popup({ offset: 6 })
        .setLngLat(e.lngLat)
        .setHTML(`Depth here: <strong>${cls.label}</strong><br><small>Simulated demo layer</small>`)
        .addTo(map);
    });
    map.on('load', () => setReady(true));
    mapRef.current = map;
    return () => {
      hover.remove();
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, []);

  // ── Load watershed outlines (live from USGS WBD, bbox fallback) ──
  const hucKey = areas.map((a) => a.huc8).join(',');
  useEffect(() => {
    let cancelled = false;
    const hucs = hucKey ? hucKey.split(',') : [];
    Promise.all(hucs.map((h) => api.areaGeometry(h).then((f) => [h, f] as const))).then((pairs) => {
      if (!cancelled) setOutlines(Object.fromEntries(pairs));
    });
    return () => { cancelled = true; };
  }, [hucKey]);

  // ── Push status/selection into the areas layer ──
  useEffect(() => {
    const src = mapRef.current?.getSource<GeoJSONSource>('areas');
    if (!ready || !src) return;
    src.setData({
      type: 'FeatureCollection',
      features: areas.filter((a) => outlines[a.huc8]).map((a) => ({
        ...outlines[a.huc8],
        properties: {
          huc8: a.huc8,
          name: a.name,
          color: AREA_STATUS_COLOR[a.status],
          statusLabel: AREA_STATUS_LABEL[a.status],
          selected: a.huc8 === selected,
        },
      })),
    });
  }, [ready, areas, outlines, selected]);

  // ── Flood layers ──
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    map.getSource<GeoJSONSource>('flood')?.setData(flood && showDepth ? flood.depth : EMPTY);
    const stream = streams ?? flood?.stream;
    map.getSource<GeoJSONSource>('stream')?.setData(stream && showStream ? stream : EMPTY);
    map.setPaintProperty('flood-fill', 'line-opacity', floodOpacity);
  }, [ready, flood, streams, showDepth, showStream, floodOpacity]);

  // ── Real flood picture (an image source can't change its URL, so re-add it) ──
  const imageKey = floodImage ? `${floodImage.url}|${floodImage.coordinates.join(';')}` : '';
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !imageKey) return;
    const [url, corners] = imageKey.split('|');
    const coordinates = corners.split(';').map((c) => c.split(',').map(Number)) as
      [[number, number], [number, number], [number, number], [number, number]];
    map.addSource('flood-image', { type: 'image', url, coordinates });
    map.addLayer(
      { id: 'flood-image', type: 'raster', source: 'flood-image', paint: { 'raster-resampling': 'nearest' } },
      'area-line', // above the streams: real flooding follows them and would be hidden
    );
    return () => {
      if (mapRef.current !== map) return; // the whole map was removed
      map.removeLayer('flood-image');
      map.removeSource('flood-image');
    };
  }, [ready, imageKey]);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map?.getLayer('flood-image')) return;
    map.setPaintProperty('flood-image', 'raster-opacity', floodOpacity);
    map.setLayoutProperty('flood-image', 'visibility', showDepth ? 'visible' : 'none');
  }, [ready, imageKey, floodOpacity, showDepth]);

  // ── Frame the focus area, or all areas ──
  const focusArea = areas.find((a) => a.huc8 === focus);
  const frame = focusArea ? focusArea.bbox : areas.length ? unionBbox(areas) : null;
  const frameKey = frame?.join(',');
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !frameKey) return;
    const [w, s, e, n] = frameKey.split(',').map(Number);
    map.fitBounds([[w, s], [e, n]], { padding: 40, duration: 600, maxZoom: 14 });
  }, [ready, frameKey]);

  // ── Basemap toggle ──
  useEffect(() => {
    const src = mapRef.current?.getSource('basemap') as maplibregl.RasterTileSource | undefined;
    if (ready && src) src.setTiles([...BASEMAPS[basemap].tiles]);
  }, [ready, basemap]);

  return (
    <div className={'area-map ' + (className ?? '')}>
      <div ref={container} className="area-map-canvas" />
      <div className="area-map-basemaps" role="group" aria-label="Basemap">
        {(Object.keys(BASEMAPS) as BasemapKey[]).map((k) => (
          <button key={k} type="button" className={k === basemap ? 'is-active' : ''} onClick={() => setBasemap(k)}>
            {BASEMAPS[k].label}
          </button>
        ))}
      </div>
    </div>
  );
}
