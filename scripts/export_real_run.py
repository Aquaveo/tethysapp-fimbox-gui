"""Export one finished FIMbox run as a small bundle the front-end demo can show.

Run it in the FIMbox environment (it needs rasterio, geopandas and pandas),
never in the portal's:

    python scripts/export_real_run.py ~/fimbox-runs/nwm_11239459and2more \
        --name "Neuse River near Goldsboro" --state NC --huc8 03020202

It writes reactapp/public/real-run/ (git-ignored: run output is geospatial
data and stays out of the repo):

    run.json     area, stats, AOI outline, streams, hourly flows around the peak
    depth.png    depth in the app's three classes, warped to Web Mercator
    extent.tif   FIMbox's extent raster, copied for the Download buttons
    depth.tif    FIMbox's depth raster (int16, millimetres), copied likewise

The demo loads the bundle at start-up when it is there (reactapp/src/lib/
realRun.ts) and adds it as a finished run; without it the demo is unchanged.
"""
import argparse
import json
import shutil
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
DEFAULT_OUT = REPO / "reactapp" / "public" / "real-run"

# Must match DEPTH_CLASSES in reactapp/src/lib/syntheticFlood.ts.
DEPTH_CLASSES = [  # (upper bound in metres, RGB)
    (1.0, (0x9E, 0xCA, 0xE1)),
    (2.0, (0x42, 0x92, 0xC6)),
    (float("inf"), (0x08, 0x51, 0x9C)),
]
ALPHA = 220
HYDROGRAPH_DAYS = 7
MAX_PNG_PX = 8192  # WebGL's usual max texture size; bigger won't draw


def depth_scale(src):
    """Divisor to metres: FIMbox writes int16 millimetres in int16 mode, else float metres."""
    return 1000.0 if src.dtypes[0] == "int16" else 1.0


def depth_png(depth_tif, png_path):
    """Warp the depth raster to EPSG:3857, colour it, return its corners."""
    import numpy as np
    import rasterio
    from PIL import Image
    from rasterio.warp import Resampling, calculate_default_transform, reproject, transform_bounds

    with rasterio.open(depth_tif) as src:
        transform, width, height = calculate_default_transform(
            src.crs, "EPSG:3857", src.width, src.height, *src.bounds)
        if max(width, height) > MAX_PNG_PX:
            raise SystemExit(f"Depth picture would be {width}x{height} px, over {MAX_PNG_PX}; "
                             "add downsampling before exporting an area this big")
        depth = np.zeros((height, width), dtype=np.float32)
        reproject(
            source=rasterio.band(src, 1), destination=depth,
            dst_transform=transform, dst_crs="EPSG:3857",
            src_nodata=src.nodata, dst_nodata=0, resampling=Resampling.nearest)
        depth_m = depth / depth_scale(src)

    rgba = np.zeros((height, width, 4), dtype=np.uint8)
    lower = 0.0
    for upper, rgb in DEPTH_CLASSES:
        mask = (depth_m > lower) & (depth_m <= upper)
        rgba[mask, :3] = rgb
        rgba[mask, 3] = ALPHA
        lower = upper
    Image.fromarray(rgba, "RGBA").save(png_path, optimize=True)

    west, north = transform * (0, 0)
    east, south = transform * (width, height)
    w, s, e, n = transform_bounds("EPSG:3857", "EPSG:4326", west, south, east, north)
    # MapLibre image source order: top-left, top-right, bottom-right, bottom-left.
    return [[w, n], [e, n], [e, s], [w, s]]


def depth_stats(depth_tif):
    import rasterio

    with rasterio.open(depth_tif) as src:
        depth = src.read(1, masked=True).compressed()
        cell_km2 = abs(src.res[0] * src.res[1]) / 1e6
        scale = depth_scale(src)
    wet = depth[depth > 0]
    return {
        "floodedKm2": round(float(wet.size * cell_km2), 2),
        "maxDepthM": round(float(wet.max()) / scale, 1) if wet.size else 0.0,
    }


def vector_geojson(path):
    import geopandas as gpd

    gdf = gpd.read_file(path).to_crs(4326)
    return json.loads(gdf[["geometry"]].to_json())


def hydrograph(aoi):
    """Hourly flows on the biggest reach, HYDROGRAPH_DAYS around its peak."""
    import pandas as pd

    parquets = sorted((aoi / "streamflow").rglob("*.parquet"))
    if len(parquets) != 1:
        raise SystemExit(f"Expected one streamflow parquet under {aoi / 'streamflow'}, "
                         f"found {len(parquets)}; export from an AOI with a single event")
    flows = pd.read_parquet(parquets[0], columns=["value_time", "location_id", "value"])
    top_reach = flows.groupby("location_id")["value"].max().idxmax()
    reach = flows[flows["location_id"] == top_reach].sort_values("value_time")
    peak = reach.loc[reach["value"].idxmax()]
    half = pd.Timedelta(days=HYDROGRAPH_DAYS / 2)
    window = reach[(reach["value_time"] >= peak["value_time"] - half)
                   & (reach["value_time"] <= peak["value_time"] + half)]
    points = [{"t": int(t.timestamp() * 1000), "q": round(float(q), 2)}
              for t, q in zip(window["value_time"], window["value"])]
    return {
        "reach": str(top_reach).split("-")[-1],
        "peakTime": peak["value_time"].strftime("%Y-%m-%dT%H:%M"),
        "peakFlowCms": round(float(peak["value"]), 1),
        "points": points,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("aoi_dir", type=Path, help="FIMbox AOI folder (holds fim-outputs/)")
    parser.add_argument("--name", required=True, help="area name shown in the app")
    parser.add_argument("--state", required=True, help="two-letter state code")
    parser.add_argument("--huc8", required=True, help="HUC8 the area lies in (label only)")
    parser.add_argument("--fimbox-version", default="0.1.14")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()

    aoi = args.aoi_dir.expanduser().resolve()
    outputs = aoi / "fim-outputs"
    depth_tifs = sorted(outputs.glob("*_depth.tif"))
    extent_tifs = sorted(outputs.glob("*_inundation.tif"))
    if len(depth_tifs) != 1 or len(extent_tifs) != 1:
        raise SystemExit(f"Expected one *_depth.tif and one *_inundation.tif in {outputs}, "
                         f"found {len(depth_tifs)} and {len(extent_tifs)}; "
                         "the map and the flows must be one event")
    ws = aoi / "watershed-data"

    args.out.mkdir(parents=True, exist_ok=True)
    corners = depth_png(depth_tifs[0], args.out / "depth.png")
    shutil.copyfile(depth_tifs[0], args.out / "depth.tif")
    shutil.copyfile(extent_tifs[0], args.out / "extent.tif")

    outline = vector_geojson(ws / "wbd.gpkg")
    lons = [c[0] for c in corners]
    lats = [c[1] for c in corners]
    flow = hydrograph(aoi)
    bundle = {
        "name": args.name,
        "state": args.state,
        "huc8": args.huc8,
        "bbox": [min(lons), min(lats), max(lons), max(lats)],
        "outline": outline,
        "streams": vector_geojson(ws / "nwm_subset_streams.gpkg"),
        "flood": {"image": "depth.png", "coordinates": corners},
        "stats": {**depth_stats(depth_tifs[0]), "peakFlowCms": flow["peakFlowCms"]},
        "flow": flow,
        "downloads": {"extent": "extent.tif", "depth": "depth.tif"},
        "fimboxVersion": args.fimbox_version,
    }
    (args.out / "run.json").write_text(json.dumps(bundle))
    print(f"Wrote {args.out} (peak {flow['peakFlowCms']} m³/s at {flow['peakTime']}, "
          f"{bundle['stats']['floodedKm2']} km² flooded)")


if __name__ == "__main__":
    main()
