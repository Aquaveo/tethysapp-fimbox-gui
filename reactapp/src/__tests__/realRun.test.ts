// The real-run bundle (scripts/export_real_run.py → public/real-run/): parsing,
// adding it to the demo state, and the "no bundle" cases a fresh checkout hits.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadRealRun, parseRealRun } from '../lib/realRun';
import { REAL_RUN_ID, addRealRun, seedState } from '../sim/seed';

function bundle() {
  const square = { type: 'Polygon', coordinates: [[[-78, 35.2], [-77.9, 35.2], [-77.9, 35.3], [-78, 35.3], [-78, 35.2]]] };
  return {
    name: 'Test River', state: 'NC', huc8: '03020202',
    bbox: [-78, 35.2, -77.9, 35.3],
    outline: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: square }] },
    streams: { type: 'FeatureCollection', features: [] },
    flood: { image: 'depth.png', coordinates: [[-78, 35.3], [-77.9, 35.3], [-77.9, 35.2], [-78, 35.2]] },
    stats: { floodedKm2: 1.52, maxDepthM: 6.2, peakFlowCms: 275.8 },
    flow: { reach: '11239689', peakTime: '2019-02-27T14:00', points: [{ t: 0, q: 1 }, { t: 3_600_000, q: 2 }] },
    downloads: { extent: 'extent.tif', depth: 'depth.tif' },
    fimboxVersion: '0.1.14',
  };
}

describe('parseRealRun', () => {
  it('makes a ready area and resolves file names against the bundle folder', () => {
    const real = parseRealRun(bundle(), '/static/x/real-run/');
    expect(real.area).toMatchObject({ huc8: '03020202', name: 'Test River', status: 'ready' });
    expect(real.result.floodImage.url).toBe('/static/x/real-run/depth.png');
    expect(real.result.downloads.depth).toBe('/static/x/real-run/depth.tif');
    expect(real.peakTime).toBe('2019-02-27T14:00');
  });

  it('rejects a bundle without flood image corners', () => {
    const broken = { ...bundle(), flood: { image: 'depth.png', coordinates: [] } };
    expect(() => parseRealRun(broken, '/')).toThrow(/corners/);
  });
});

describe('addRealRun', () => {
  it('adds the area and a finished run that carries the real result', () => {
    const now = Date.parse('2026-12-17T12:00:00Z');
    const real = parseRealRun(bundle(), '/');
    const state = addRealRun(seedState(now), real, now);

    expect(state.areas['03020202'].status).toBe('ready');
    const run = state.runs.find((r) => r.id === REAL_RUN_ID)!;
    expect(run).toMatchObject({ status: 'succeeded', source: 'nwm_retro', datetime: '2019-02-27T14:00' });
    expect(run.result).toBe(real.result);
    expect(run.stages.every((s) => s.state === 'done')).toBe(true);
  });

  it('keeps the seeded runs and stays below the next new run id', () => {
    const now = Date.now();
    const seeded = seedState(now);
    const state = addRealRun(seeded, parseRealRun(bundle(), '/'), now);
    expect(state.runs).toHaveLength(seeded.runs.length + 1);
    expect(REAL_RUN_ID).toBeLessThan(state.nextId);
  });
});

describe('loadRealRun', () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubFetch(body: string, contentType: string, status = 200) {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status, headers: { 'content-type': contentType } })));
  }

  it('returns the run when run.json is there', async () => {
    stubFetch(JSON.stringify(bundle()), 'application/json');
    expect((await loadRealRun('/'))?.area.name).toBe('Test River');
  });

  it('returns null when the dev server answers with index.html (no bundle)', async () => {
    stubFetch('<!doctype html>', 'text/html');
    expect(await loadRealRun('/')).toBeNull();
  });

  it('returns null on a 404', async () => {
    stubFetch('not found', 'application/json', 404);
    expect(await loadRealRun('/')).toBeNull();
  });
});
