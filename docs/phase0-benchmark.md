# Phase 0 benchmark

Real time, memory and disk numbers for FIMbox runs, to size the workers and
back any resource request to CIROH ([developer's guide §8.2](developer-guide.md#82-phase-0-benchmark),
[§9.2](developer-guide.md#92-asking-for-resources)).

**Status:** one small run done (2026-12-16). The HUC8 runs that the sizing
actually depends on are still to do.

---

## Contents

1. [Setup](#1-setup)
2. [Run 1: FIMbox's small test area](#2-run-1-fimboxs-small-test-area)
3. [What the numbers mean for sizing](#3-what-the-numbers-mean-for-sizing)
4. [Next runs](#4-next-runs)

---

## 1. Setup

### Machine

| | |
|---|---|
| OS | Ubuntu on WSL2 (Windows host) |
| CPU | 8 cores, no GPU (FIMbox has no GPU code) |
| Memory | 15 GB, 4 GB swap |
| FIMbox | 0.1.14 (commit `ff92c49` of `sdmlua/fimbox`), editable install from a clone |
| Python | 3.11 (conda-forge) |

### Installing FIMbox

FIMbox goes in its own environment, never the `tethys` one. A plain
`pip install fimbox` (or `uv pip install -e .`) failed in two ways on
2026-12-16. The recipe below works around both.

```bash
# 1. A separate conda env. gssapi comes prebuilt from conda-forge: arcgis
#    (FIMbox -> fimbench -> arcgis) needs it, and PyPI has no wheel for it,
#    so pip tries to compile it and fails on a machine without gcc.
#    The compilers are a fallback for any other source-only package; the
#    working install had them on PATH.
conda create -n fimbox -c conda-forge python=3.11 uv c-compiler cxx-compiler
conda install -n fimbox -c conda-forge python-gssapi krb5
conda activate fimbox

# 2. FIMbox itself, editable, from a clone.
git clone https://github.com/sdmlua/fimbox ~/src/fimbox
cd ~/src/fimbox
uv pip install -e .

# 3. Replace the dependency versions with FIMbox's lockfile. The newest
#    releases break streamflow (see below).
uv export --frozen --no-hashes --no-emit-project --python 3.11 -o lock.txt
uv pip install -r lock.txt
python -c "import teehr.fetching.nwm.retrospective_points, fimbox"   # should print nothing
```

What step 3 fixes:

- **dataretrieval 1.5.0** removed its `nwis` module (USGS is retiring those
  endpoints). teehr 0.5.0, which FIMbox pins, still imports it, so every
  streamflow call fails. FIMbox's error message says
  `pip install teehr.fetching.nwm.retrospective_points`, which isn't a real
  package; the real cause is the `dataretrieval` import underneath. The
  lockfile has 1.2.0.
- **xarray 2026.9** passes `zarr_format=` to zarr, which zarr 2.18 (what
  teehr allows) doesn't accept: `TypeError: open_group() got an unexpected
  keyword argument 'zarr_format'`. The lockfile has xarray 2026.7.0.

The worker image (Phase 1 step 5) must install the same way: from FIMbox's
lockfile, not from the version ranges in its `pyproject.toml`.

### Running it

[`scripts/run_fimbox_benchmark.py`](../scripts/run_fimbox_benchmark.py) runs
the stages in order with FIMbox's documented entry points, as in its
`tests/` files. Run it in the `fimbox` env:

```bash
FIMBOX_ROOT=~/src/fimbox python scripts/run_fimbox_benchmark.py \
    inputs branches hand calibrate streamflow fim
```

Options: `--out-dir` (default `~/fimbox-runs`), `--nwm-ids`, `--start` and
`--end` (the streamflow window), `--workers` (FIMbox's `n_workers`, default 4).
The run stops at the first failed stage; rerun from that stage once it's
fixed.

**Keep `--out-dir` outside every git repo.** The outputs are geospatial data
([guide §4.9](developer-guide.md#49-no-geospatial-data-in-git)).

### How it's measured

Each stage prints a `STAGE-RESULT` line and appends it to
`<out_dir>/timings.jsonl`:

- **Time:** wall clock around the stage's FIMbox call.
- **Peak memory:** the larger of the script's own max RSS and the largest
  child process's (Dask workers are child processes). Max RSS only grows
  within one invocation, so each figure is the peak *up to and including*
  that stage. A stage that sets a new high owns it.
- **Disk:** `du -sh` of the area's folder after the stage.

---

## 2. Run 1: FIMbox's small test area

**Area:** the FIMbox authors' own test reaches, NWM ids `11239459`,
`11239689` and `11235965`, on the Neuse River in eastern North Carolina.
After staging it holds 9 reaches on one level path, so FIMbox builds branch
zero only. It has no levees and no USGS gages.

**Flow:** NWM retrospective, the maximum over 2019 (`--start 2019-01-01
--end 2019-12-31`), about 276 m³/s on the main stem.

| Stage | Time | Peak memory | Area folder after |
|---|---|---|---|
| `inputs`: DEM (10 m 3DEP), NWM streams and catchments, WBD, OSM roads and bridges, NLD levees, USGS gages | 75.4 s | 0.5 GB | 2.4 MB |
| `branches` | 0 s (`inputs` already did it) | — | 2.4 MB |
| `hand`: branch zero, DEM conditioning, HAND, rating curves (`n_workers=4`) | 30.3 s | 1.1 GB | 8.5 MB |
| `calibrate`: `run_calibration` with defaults | 66.8 s | **4.7 GB** | 11 MB |
| `streamflow`: feature ids, NWM retrospective | 16.5 s | 1.9 GB | 12 MB |
| `fim`: extent and depth for the one discharge CSV | 0.2 s | — | 12 MB |

The area build (`inputs` to `calibrate`) took about 3 minutes; the event run
(`streamflow` and `fim`) about 17 seconds. `streamflow` and `fim` ran in a
second invocation after the install fixes above, so their memory figures
start fresh.

**Results** (in `<out_dir>/nwm_11239459and2more/fim-outputs/`):

- `…_inundation.tif`: extent, `uint8` (0 dry, 1 wet).
- `…_depth.tif`: depth, `int16` in **millimetres**. Divide by 1000 for
  metres before showing it.
- Both in EPSG:5070 (CONUS Albers), 10 m cells, 834 × 714.
- About 1.5 km² wet; depths up to 6.2 m in the channel, 1.3 m on average.
  The rendered map looks sensible: water follows the main stem and a few low
  areas beside it, and the small tributaries (well under 1 m³/s) stay dry.

---

## 3. What the numbers mean for sizing

Only a little yet. This area is tiny, a few kilometres of river, so
download latency dominates and every compute stage is short.

- **Calibration's memory is the number to watch.** It peaked at 4.7 GB on a
  12 MB area, far more than HAND. Find out how it scales on a HUC8 before
  sizing build workers. FIMsim GUI's lesson (at least 5 GB per worker) may not
  be enough.
- **Event runs look cheap.** Streamflow is mostly a download, and FIM
  generation is fast once the area is built. This supports the "build once,
  run events on demand" design ([guide §4.3](developer-guide.md#43-build-each-area-once-run-events-on-demand)).
- **Disk is small** at this size. HUC8 numbers will tell what storage to ask
  for.

---

## 4. Next runs

HUC8 runs for the three suggested watersheds (guide §8.2): *Upper Guadalupe*
(12100201), *Lower Iowa* (07080209), and *Mobile-Tensaw* (03160204) or
*Lower Tombigbee* (03160203). They need `getAllInputData(huc8=...)`, a small
change to the script's `inputs` stage. Expect much longer runs and large
downloads, so record the data volume too. Then an event run with two or three
flow sources on one built area.
