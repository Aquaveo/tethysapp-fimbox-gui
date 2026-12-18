# FIMbox Web — Developer's Guide

**Status as of:** 2026-12-17 · **Applies to:** start of Phase 1: a clickable
front-end demo runs as a Tethys app, FIMbox has run end to end on a small
area, and new runs on that area really run FIMbox through a local stand-in
for the workers (§7.3); the real API, jobs and workers don't exist yet

This guide is for the developer who picks up this project. It explains where
things stand, what you need to know before you start, and why the project
looks the way it does. The [design plan](design-plan.md) describes *what* we
are building; this guide covers *how to work on it* and *why* the decisions
went the way they did.

Anything marked *planned* describes intent, not working code. Where this guide
and the code disagree, the code wins; fix the guide in the same commit.

---

## Contents

1. [Start here](#1-start-here)
2. [Project status](#2-project-status)
3. [Background knowledge](#3-background-knowledge)
4. [Decisions and why we made them](#4-decisions-and-why-we-made-them)
5. [Setting up a development environment](#5-setting-up-a-development-environment)
6. [Repo layout and conventions](#6-repo-layout-and-conventions)
7. [Architecture walkthrough](#7-architecture-walkthrough)
8. [Roadmap and next steps](#8-roadmap-and-next-steps)
9. [Working with the CIROH portal and stakeholders](#9-working-with-the-ciroh-portal-and-stakeholders)
10. [Testing, deployment and release](#10-testing-deployment-and-release)
11. [Gotchas and lessons learned](#11-gotchas-and-lessons-learned)
12. [Where to find things](#12-where-to-find-things)

---

## 1. Start here

### What this is

A hosted web app on the CIROH Tethys portal that lets people make flood
inundation maps with [FIMbox](https://github.com/sdmlua/fimbox) from a
browser: pick a watershed, pick a flow source and date, run, and view or
download the flood extent and depth. FIMbox is an open-source Python package
from the Surface Dynamics Modeling Lab (SDML) at the University of Alabama.
Today it can only be used by writing Python.

### Your first three things

New to the project? First read [where things stand](where-things-stand.md),
a one-page summary of the open pull requests, how to run what exists and the
open items.

1. **Read the [design plan](design-plan.md)**, at least §1–2, §5–6 and §11–12.
   Look at the mockups in §4. Everything else in this guide assumes you know
   the plan.
2. **Check the open decisions** in [§2.3](#23-open-decisions) below. Several
   of them block real work, and getting answers is the first job.
3. **Clone and read FIMbox and the sibling app FIMsim GUI.** FIMbox is what we
   wrap; FIMsim GUI is the working example of the pattern we will copy
   (Tethys 4 + React SPA + Dask jobs + django-storages). See
   [§3](#3-background-knowledge).

Then run the demo front end ([§5.1](#51-run-the-demo-front-end), two minutes)
and click through a run. It is the quickest way to see what the plan means.

### Reading order

| Order | Document | Why |
|-------|----------|-----|
| 1 | This guide, §1–4, then §7–8 | Status, context, how it fits together, what to do next |
| 2 | [design-plan.md](design-plan.md) | The product and architecture |
| 3 | [FIMbox README](https://github.com/sdmlua/fimbox) and its `workflows/` diagrams | What each stage does |
| 4 | [FIMsim GUI](https://github.com/Aquaveo/tethysapp-fimsim-gui) README and `docs/dev-jobs.md` | How we build these apps |
| 5 | [Tethys Platform docs](https://docs.tethysplatform.org/) | Apps, job manager, spatial dataset services |

### Ground rules (read before your first commit)

- **The repo is public**, and the FIMbox authors read it. Nothing confidential
  goes in commits, docs or issues: no client names, contracts, internal costs
  or private contact details.
- **Never commit geospatial data** (`.tif`, `.gpkg`, `.shp`, `.nc` and so on).
  `.gitignore` blocks it. Tests generate small synthetic fixtures instead.
- **Don't loosen `.gitignore` folder rules.** Rules such as `/lib/`, `/aoi/`
  and `/cache/` are anchored to the repo root on purpose, so they don't
  swallow source folders with the same name deeper in the tree.
- **The license is GPL-3.0**, the same as FIMbox. Keep it that way.

---

## 2. Project status

### 2.1 Where things stand

The design is done, and a **clickable front-end demo** exists. The demo
behaves like the planned app, but everything behind it is simulated in the
browser: no Tethys back end, no workers, no FIMbox runs. Its flood maps and
flows are made up and say so on screen. The one exception is run #42, which
shows a real FIMbox run exported by hand (§5.4). The demo has been used to
show the design to stakeholders and is the starting point for the Phase 1
front end.

| Area | State | Where |
|------|-------|-------|
| Design plan (v0.3): user experience, architecture, decisions, phases, open questions | Done, draft for discussion | [design-plan.md](design-plan.md) |
| GUI mockups for the main screens | Done | `docs/mockups/` (HTML sources and build script), `docs/images/` (PNGs) |
| README, license, `.gitignore`, `.flake8` | Done | repo root |
| Front-end demo: home and run list, 3-step New run wizard, live progress, results map, downloads of a run report | Done, simulated back end | `reactapp/` ([§7.2](#72-the-front-end-demo)) |
| Advanced settings panel built from FIMbox's real settings (35 fields from four config classes, FIMbox 0.1.14) | Done; the export runs by hand for now | `scripts/export_fimbox_settings.py`, `reactapp/src/fimbox/` ([§7.4](#74-fimbox-settings-export)) |
| Tests: front-end unit tests (Vitest), exporter tests (pytest) | Done for what exists | `reactapp/src/__tests__/`, `tests/` |
| Tethys app package: installs with `tethys install` and serves the demo at `/apps/fimbox-gui/`, sign-in required | Done (no settings, models or API yet) | `tethysapp/fimbox_gui/`, `install.yml`, `pyproject.toml` ([§5.3](#53-the-full-stack)) |
| CI (GitHub Actions): the five checks in §10.1 | Done | `.github/workflows/ci.yml` |
| Real FIMbox output in the demo: run #42 shows a real depth map, streams, hourly flows and GeoTIFF downloads | Done for one exported run; the export is by hand and the bundle stays out of git | `scripts/export_real_run.py`, `reactapp/src/lib/realRun.ts` ([§5.4](#54-run-fimbox-locally), [§7.2](#72-the-front-end-demo)) |
| Real event runs from the app: a New run on the Neuse area runs FIMbox (Streamflow + Flood map, about 30 s) and ends on its real map | Works on one machine with the area built by hand; a local stand-in for the planned workers | `tethysapp/fimbox_gui/real_runs.py`, `scripts/fimbox_event_job.py` ([§7.3](#73-the-planned-back-end)) |
| Open decisions answered by the client | Not yet | [§2.3](#23-open-decisions) |
| Phase 0 benchmark | Started: FIMbox ran end to end on its small test area (2026-12-16), outside the app. HUC8 runs still to do | [phase0-benchmark.md](phase0-benchmark.md), `scripts/run_fimbox_benchmark.py` ([§5.4](#54-run-fimbox-locally)) |
| Phase 1 prototype (back end, front end, workers) | Not started | — |

### 2.2 Phases at a glance

From [design plan §11](design-plan.md#11-phased-plan):

| Phase | Goal | State |
|-------|------|-------|
| 0 — Benchmark | Measure time, memory, disk and cost per area build and per event run on 2–3 watersheds | **Started.** One small run on FIMbox's own test area ([phase0-benchmark.md](phase0-benchmark.md)); the HUC8 runs wait on decision D |
| 1 — Internal prototype | Pick area → run → see map → download, for internal users | Started: front-end demo, Tethys app skeleton and CI (steps 1–2 of §8.3). API, jobs and workers not started |
| 2 — Client pilot | Accounts, quotas, notifications, admin dashboard | Not started |
| 3 — General availability | Open to all intended users | Not started |

There are no time estimates on purpose. They follow from the Phase 0 numbers.

### 2.3 Open decisions

From [design plan §12](design-plan.md#12-open-decisions-input-needed). Update
this table as answers come in.

| # | Question | State | Blocks |
|---|----------|-------|--------|
| A | Expected scale (users, runs per month) | No answer recorded | Sizing, quotas |
| B | Geographic scope: US only or worldwide | No answer recorded; plan assumes **US only** | Data sources, flow sources |
| C | Hosting resources | **Hosting decided: CIROH Tethys portal.** Which of its services we can reuse is still open | Phase 1 infrastructure |
| D | Permission to run the benchmark | No answer recorded | **Phase 0** |
| E | Areas to pre-build for launch | No answer recorded | Phase 1 demo areas |
| F | Second sign-in provider next to HydroShare | No answer recorded | Phase 2 accounts |
| G | First pilot users | No answer recorded | Phase 2 defaults |

### 2.4 Risks and loose ends

- **FIMbox changes quickly** (v0.1.x, frequent releases). Pin a version for
  each deployment and re-read the parts we depend on before upgrading.
- **No progress API in FIMbox.** Progress will come from parsing its
  `processing.log` (plan §6.3). Fragile if log messages change.
- **The Tethys Next.js scaffold** is still being built. If it isn't ready for
  Phase 1, use plain React + Tethys, as FIMsim GUI does.
- **Portal resources are shared and limited.** Don't size anything until Phase
  0 gives real numbers.
- The mockups and the demo use a placeholder FIMbox logo.
- **Manning's n is a terrain setting in FIMbox.** It lives in `CreateHAND`, so
  changing it means a separate, private area build (plan §6.1), not a quick
  event-run option as the plan's Basic options assume. The demo warns about
  this. Ask the FIMbox authors whether it should stay a basic option
  ([§9.3](#93-questions-for-the-fimbox-authors)).
- **The demo can be mistaken for the real thing.** Its numbers are
  simulated. Keep the on-screen "simulated" notes until the real back end
  replaces each piece.

---

## 3. Background knowledge

### 3.1 HAND flood mapping in one paragraph

*Height Above Nearest Drainage* (HAND) is, for every ground cell, how far it
sits above the nearest stream it drains to. Each stream reach also gets a
*rating curve* (synthetic rating curve, SRC): for a given flow, how high the
water rises. Put them together and you get a flood map: for each reach, look
up the water height for the flow, and every cell whose HAND value is below
that height is wet; the difference is the depth. Computing HAND and the
rating curves is expensive. Applying a flow to them is cheap. That asymmetry
drives the whole design. Terms are in the
[design plan glossary](design-plan.md#14-glossary).

### 3.2 FIMbox

- **Repo:** [github.com/sdmlua/fimbox](https://github.com/sdmlua/fimbox),
  GPL-3.0, published on PyPI as `fimbox`. Python 3.10–3.12.
- **Install for reading or running locally:** clone it, then
  `uv venv && uv pip install -e .` (see its README). It has heavy geospatial
  dependencies (GDAL stack, rasterio, Dask, numba, WhiteboxTools), which is
  why it never goes into the portal's environment (see [§4.4](#44-fimbox-runs-in-separate-worker-containers)).
- **Pipeline:** seven stages, all writing into one folder per area (the *AOI
  folder*). See [design plan §2](design-plan.md#2-background-what-fimbox-does).

| Stages | Depends on | In this app |
|--------|------------|-------------|
| 1 Stage inputs, 2 Bridge healing, 3 HAND + rating curves, 4 Calibration | The **area** and terrain settings only | **Area build**, done once and shared |
| 5 Streamflow, 6 FIM generation | The **event** (date, flow source) | **Event run**, per request |
| 7 Evaluation | Event + benchmark maps | Optional, not in the first version |

Where to look in the FIMbox source (`src/fimbox/`):

| What | Where | Why it matters to us |
|------|-------|----------------------|
| Stage 1 entry point `getAllInputData` and the downloaders | `preprocessing/`, `preprocessing/download_data/` | Outside data sources we must cache and retry (plan §6.5) |
| HAND and branch processing | `preprocessing/calculate_branch/` | The heavy step; what Phase 0 measures |
| Calibration | `preprocessing/calibrate_ratingcurve/` | Optional stage 4 |
| Streamflow sources (NWM retrospective, forecast, analysis; USGS; GEOGLOWS) | `streamflow/` | The flow-source choices in the wizard |
| FIM generation | `fimgeneration/` (its `pipeline.py` defines the config dataclasses) | Event runs; settings for the Advanced panel |
| One writer per AOI | `_aoi_lock.py` (`aoi_write_lock`, lock file `.fimbox-writer.lock`) | The basis of plan §6.2: second request waits |
| Logging | `logging_utils.py` (one `processing.log` per AOI root) | Our progress source (plan §6.3) |
| Skip work that is already valid | `_skip_if_valid.py` | Why retries resume instead of restarting |
| Dask integration | `_dask.py`, `_workers.py` | How FIMbox parallelizes inside a worker |
| Workflow diagrams | `workflows/*.mmd`, `workflows/svg/` | The fastest way to understand a stage |

### 3.3 Tethys Platform 4

Tethys is a Django-based framework for water-resources web apps, and the CIROH
portal runs on it. The parts this app uses:

- **Apps** are Python packages (`tethysapp/<app_name>/`) installed into a
  portal with `tethys install`. `install.yml` lists conda, pip and npm
  dependencies.
- **App settings** link an app to portal services: a PostGIS database, a
  GeoServer (*spatial dataset service*), a Dask scheduler.
- **Job manager:** `DaskJob` submits Python functions to a Dask Distributed
  scheduler and tracks their status.
- **Sign-in:** Django accounts plus OAuth providers, HydroShare among them.
- **Django Channels** for WebSockets, used for pushing live progress.

### 3.4 The sibling apps

| App | What it does | Use it for |
|-----|--------------|-----------|
| [FIMsim GUI](https://github.com/Aquaveo/tethysapp-fimsim-gui) | Browser-based 2D flood simulations | **The pattern to copy:** Tethys 4 + React/TypeScript SPA (Vite, MapLibre), one `DaskJob` per AOI, django-storages (local folders in dev, S3/MinIO in the cloud), per-user storage keys, a catch-all home controller for client-side routing. Its `docs/dev-jobs.md` explains the local Dask setup, including the worker memory floor |
| [FIMeval GUI](https://github.com/Aquaveo/tethysapp-fimeval-gui) | Evaluate flood maps against benchmarks | Same architecture; job status over WebSockets; output retention |
| FIMbench GUI | Browse benchmark flood maps | Shared look: header, sidebar, footer, colours |

FIMbox Web should look like part of this family on the portal. The mockups
already use the shared header, sidebar and footer images.

---

## 4. Decisions and why we made them

Each entry gives the decision, the reason, what we turned down, and when to
revisit it. If you change a decision, update this section and the design plan
in the same commit.

### 4.1 Back end: Tethys Platform 4

- **Decision:** Tethys 4 (Django) for the API, accounts, database and map
  publishing.
- **Why:** most of the app is GIS work, and Tethys brings PostGIS, GeoServer
  and THREDDS through its spatial dataset services. It is Python, like FIMbox.
  It is what the CIROH portal already runs, next to the sibling apps, and the
  team already builds and deploys Tethys apps.
- **Not chosen:** plain Django or FastAPI. These would mean building map
  publishing, sign-in and portal integration ourselves.
- **Revisit if:** the job manager can't handle the queueing needs Phase 0
  reveals. Even then, add a queue between Tethys and the workers rather than
  replacing Tethys ([design plan §13](design-plan.md#13-back-end-tethys-platform)).

### 4.2 Front end: React, with the Tethys Next.js scaffold

- **Decision:** a React single-page app, built on the Tethys Next.js scaffold
  being added to Tethys. **Fallback:** plain React + Tethys (Vite), as in
  FIMsim GUI.
- **Why:** the wizard, live progress and map viewer need more than the standard
  Tethys UI offers, and the sibling apps are already React.
- **Map:** the React map draws layers that Tethys publishes (GeoServer). The
  app does **not** use Tethys's own map widgets. The plan doesn't name a map
  library; the demo uses MapLibre GL, as FIMsim GUI does.
- **The demo** is plain React + Vite (the fallback), because the scaffold
  wasn't ready. Moving it onto the scaffold later means moving pages and
  components, not rewriting them.
- **Revisit if:** the scaffold isn't usable at the start of Phase 1. Take the
  fallback without waiting.

### 4.3 Build each area once, run events on demand

- **Decision:** stages 1–4 make a versioned **area build** (area + terrain
  settings + FIMbox version), shared by everyone. Stages 5–6 run per request
  as an **event run**.
- **Why:** terrain processing is the expensive part and depends only on the
  area. Sharing it makes user runs fast and keeps costs down on shared
  resources.
- **Consequences:** one writer per area (a second request for an unbuilt area
  waits for the first build), admin pre-builds, archiving of unused builds.
  See [design plan §6.1–6.2](design-plan.md#61-build-terrain-once-per-area-share-it-across-users).

### 4.4 FIMbox runs in separate worker containers

- **Decision:** FIMbox is never installed in the portal environment. It runs in
  its own worker containers. The portal validates user settings against
  definitions **exported from FIMbox** when the worker image is built.
- **Why:** FIMbox's dependency stack is heavy and changes often; putting it
  into a shared portal would risk breaking other apps. Exporting the settings
  definitions still lets the back end check settings and generate the
  Advanced panel without importing FIMbox.
- **Not chosen:** installing FIMbox next to Tethys (FIMsim GUI does this with
  its own engine, but that engine is much lighter).
- **First piece in place:** `scripts/export_fimbox_settings.py` reads FIMbox's
  source with Python's `ast` module, without importing FIMbox, and writes the
  settings JSON the Advanced panel uses ([§7.4](#74-fimbox-settings-export)).

### 4.5 Hosting and cost: the CIROH Tethys portal, CPU only

- **Decision:** host on the shared CIROH Tethys portal. Reuse its existing
  services (Dask workers, PostGIS, GeoServer, object storage) before asking for
  anything new.
- **Rules that follow:**
  - CPU only. FIMbox has no GPU code, so don't request GPUs.
  - Don't propose new cloud services. Ask for capacity only when needed.
  - Back every resource request to CIROH/AWI with Phase 0 measurements.
  - One area build at a time; no idle heavy machines; short-lived event
    results.
- **Why:** the portal is shared and resource-limited. Requests without numbers
  get turned down and slow everything else.
  [Design plan §6.7](design-plan.md#67-keep-compute-and-storage-costs-low)
  has the full list.

### 4.6 Sign-in: HydroShare plus one other provider

- **Decision:** HydroShare (built into Tethys, and familiar to research users)
  plus one more option for users without a HydroShare account. Which one is
  open decision F.
- **Why limits from day one:** anyone can make a free HydroShare account, so
  run quotas apply from the start (plan §8).

### 4.7 Follow FIMsim GUI's conventions

- **Decision:** where this app needs something FIMsim GUI already has (DaskJob
  submission, storage service, SPA routing, frontend build script, install
  layout), copy its approach instead of inventing a new one.
- **Why:** the same people maintain both apps on the same portal. Shared
  patterns make each easier to support.

### 4.8 Public repo, GPL-3.0

- **Decision:** the source is public at
  [github.com/Aquaveo/tethysapp-fimbox-gui](https://github.com/Aquaveo/tethysapp-fimbox-gui)
  under GPL-3.0.
- **Why:** FIMbox is GPL-3.0, and keeping the same license avoids any question
  about combining them. Being public also lets the FIMbox authors review the
  app and contribute.
- **Consequence:** the rules in [§1](#ground-rules-read-before-your-first-commit).

### 4.9 No geospatial data in git

- **Decision:** inputs and results live in object storage. Tests use small
  synthetic fixtures generated at test time.
- **Why:** FIMbox data is large (GBs per area), and this repo is public, so
  data licensing questions are better avoided.

---

## 5. Setting up a development environment

Two levels: the demo front end and the settings exporter run with nothing but
Node and Python. FIMbox itself runs by hand in its own env (§5.4). The app also installs into a Tethys portal and serves the
same demo there (§5.3). The rest of the stack (PostGIS, GeoServer, Dask, a
FIMbox worker) is *planned*; §5.3 gives the steps, adapted from FIMsim GUI,
which runs the same stack.

Developed on WSL2 (Ubuntu). Anything Linux-like works.

### 5.1 Run the demo front end

Needs Node.js 20 or later (developed on Node 25, npm 11).

```bash
cd reactapp
npm install          # first time only
npm run dev          # http://localhost:5173
```

The dev server also serves the portal header, footer and logo images from
`tethysapp/fimbox_gui/public/images/`, so the page looks as it will on the
portal without a running Tethys. The demo resets when you reload the page.

What to try: open **New run**, pick *Middle Guadalupe* (not built) to watch an
area build and an event run; pick *Mobile-Tensaw* to see a run wait for
"another user's" build; retry the failed run #38 on the home page; open
**Advanced settings** in step 3 and change a terrain value to see a private
build. Stage times are shortened to seconds.

Other scripts, all from `reactapp/`:

| Command | Does |
|---------|------|
| `npm run lint` | ESLint over `src/` |
| `npm test` | Vitest, once (not watch mode) |
| `npm run build` | Type-checks (`tsc -b`), then builds into `tethysapp/fimbox_gui/public/frontend/` (git-ignored) |

### 5.2 Run the settings exporter and the Python checks

Needs Python 3.11 or later (the exporter uses `tomllib`), plus `pytest` and
`flake8` for the checks. A local clone of FIMbox is the input:

```bash
git clone https://github.com/sdmlua/fimbox ~/src/fimbox
python scripts/export_fimbox_settings.py ~/src/fimbox reactapp/src/fimbox/settings.json
python -m pytest tests
flake8                      # from the repo root, so .flake8 applies
```

The exporter never imports FIMbox, so you don't need FIMbox's dependencies to
run it. Commit the regenerated `settings.json` together with the FIMbox
version bump that caused it ([§10.3](#103-pinning-and-upgrading-fimbox-and-tethys)).

### 5.3 The full stack

Steps 1 and 4 work today: with a Tethys portal set up, `tethys install -d`
installs the app and builds the front end, and the demo runs at
`http://localhost:8000/apps/fimbox-gui/` after `tethys manage start` (sign in
first). The app has no settings yet, so the other steps are *planned*. They
follow FIMsim GUI's setup, which this app copies (its `docs/DEVELOPER_GUIDE.md`
§3 and `docs/dev-jobs.md`):

1. **Conda env with Tethys 4.** `conda create -n tethys -c conda-forge tethys-platform`,
   then `tethys gen portal_config` and `tethys db configure`.
2. **PostGIS and GeoServer in Docker.** `tethys docker init` and
   `tethys docker start` cover both. Link them to the app as its spatial
   database and spatial dataset service in the Tethys admin pages.
3. **Object storage.** MinIO in Docker for local work, as FIMsim GUI does
   (django-storages with S3 settings; local folders also work).
4. **Install the app.** `tethys install -d` from the repo root (`-q` skips
   the questions). It installs the package in editable mode and runs
   `scripts/build_frontend.sh` (`npm ci` and `npm run build`). After front-end
   changes, run `npm --prefix reactapp run build` again and reload.
5. **Dask.** Register a scheduler and link it to the app:
   ```bash
   tethys schedulers create-dask -n dask_local -e tcp://127.0.0.1:8786 -t 3600 -b 5 -d 127.0.0.1:8787
   tethys link dask:dask_local fimbox_gui:ss_scheduler:dask_primary
   ```
   Start `dask scheduler --port 8786` and workers in their own terminals.
6. **FIMbox worker.** The Dask workers run inside the FIMbox worker image
   ([§7.3](#73-the-planned-back-end)), never in the `tethys` env. For a first
   local test, a separate conda or `uv` env with FIMbox installed, running a
   `dask worker` that connects to the same scheduler, does the same job.
7. **Front end against the real API** *(planned)*: once the API exists,
   swap the mock store for it (§7.2), rebuild, and use the app through the
   portal.

Port 8786 is also used by the FIMsim and FIMeval clusters. Run one at a time,
or give this one another port.

### 5.4 Run FIMbox locally

To see real FIMbox output, or to benchmark, run FIMbox by hand in its **own**
conda env (never `tethys`). A plain `pip install fimbox` fails today; the
working recipe is in [phase0-benchmark.md §1](phase0-benchmark.md#1-setup).
In short: install `python-gssapi` from conda-forge first, install FIMbox
editable from a clone, then reinstall its dependencies from FIMbox's own
`uv.lock` (`uv export --frozen …`).

Then, in that env:

```bash
FIMBOX_ROOT=~/src/fimbox python scripts/run_fimbox_benchmark.py \
    inputs branches hand calibrate streamflow fim
```

That runs every stage on the FIMbox authors' small test area in about 3
minutes and writes a flood extent and depth raster under `~/fimbox-runs/`
(outside git, on purpose). `--help` lists the options.

To show that run in the demo, export it (same env):

```bash
python scripts/export_real_run.py ~/fimbox-runs/nwm_11239459and2more \
    --name "Neuse River near Goldsboro" --state NC --huc8 03020202
```

This writes `reactapp/public/real-run/` (git-ignored): a depth picture in the
app's three depth classes, the two GeoTIFFs, and `run.json` with the area
outline, streams, stats and the hourly flows around the peak. Reload the
page (rebuild first for Tethys) and the demo gains run **#42**, a
finished run that shows the real map, hydrograph and downloads. Without the
folder the demo is unchanged, so a fresh checkout still works.

---

## 6. Repo layout and conventions

### 6.1 Layout

```text
tethysapp-fimbox-gui/
├── README.md, LICENSE (GPL-3.0), .gitignore, .flake8
├── docs/
│   ├── design-plan.md          what we're building
│   ├── developer-guide.md      this file
│   ├── phase0-benchmark.md     FIMbox install recipe and measured run times
│   ├── images/                 mockup PNGs used by the design plan
│   └── mockups/                mockup HTML, build_mockups.py, render.sh
├── reactapp/                   the React + TypeScript front end (Vite)
│   ├── index.html, package.json, vite.config.ts, vitest.config.ts, tsconfig*.json
│   └── src/
│       ├── main.tsx, router.tsx    entry point and routes (/, /new, /runs/:runId)
│       ├── AppShell, Header, Footer   FIM-family page chrome
│       ├── api/                types.ts (data shapes), client.ts (FimboxApi interface)
│       ├── sim/                the simulated back end: engine, catalog, seed, mockStore
│       ├── fimbox/             settings.json (generated) and settings.ts (validation)
│       ├── components/         AreaMap, Hydrograph, AdvancedSettings, StatusChip
│       ├── lib/                hydrograph, wbd (USGS outlines), syntheticFlood, realRun, realJobs
│       ├── pages/              Home, NewRun, RunPage, pages.css
│       ├── styles/theme.css    FIM-family colours and fonts (from FIMsim GUI)
│       └── __tests__/          Vitest unit tests
├── scripts/
│   ├── build_frontend.sh       npm ci + build; run by `tethys install`
│   ├── export_fimbox_settings.py   FIMbox settings → settings.json
│   ├── export_real_run.py      a finished FIMbox run → the demo's run #42 (§5.4)
│   ├── fimbox_event_job.py     one real event run, started by the app (§7.3)
│   └── run_fimbox_benchmark.py     runs FIMbox stage by stage, records time and memory
├── tests/                      pytest: the exporter, and URL wiring between app, router and Vite
├── .github/workflows/ci.yml    CI: the checks in §10.1
├── install.yml, pyproject.toml Tethys install file and Python packaging
└── tethysapp/fimbox_gui/       the Tethys app
    ├── app.py                  App class: name, root_url fimbox-gui, catch-all
    ├── controllers.py          home (the React app for every sub-path) and api/real-runs
    ├── real_runs.py            starts and tracks real event runs (stand-in for workers)
    ├── templates/fimbox_gui/index.html   page that loads the built bundle
    └── public/                 images/ (portal chrome, icon), frontend/ (built, git-ignored)
```

*Planned:* `models.py`, `jobs.py`, the API in `controllers.py` and backend
`tests/` inside `tethysapp/fimbox_gui/`, as in FIMsim GUI. The worker image's
`Dockerfile` would sit in a top-level `worker/` folder.

### 6.2 Conventions

- **Python:** flake8, 100-character lines (`.flake8`, same as FIMsim GUI).
  Run it from the repo root; elsewhere the config isn't found and you get
  false failures.
- **TypeScript:** strict mode, ESLint with the React hooks rules. Prefer plain
  functions and React hooks; no global state library (the store is
  `useSyncExternalStore` over the `FimboxApi`).
- **File header comments:** each source file starts with a comment saying what
  it is and which design-plan section it implements. Keep them current; they
  are how the plan and the code stay linked.
- **Tests next to the logic they cover.** Pure logic (the engine, the settings
  validation, the exporter) has unit tests. UI is checked by hand.
- **Writing:** plain, short sentences, in docs, UI text and commit messages.
  UI text names things the way the design plan does (*area build*, *event
  run*, *Ready*, *Not built*).
- **Branches and PRs:** branch off `main`, one feature or fix per PR.
- **`.gitignore`:** see the ground rules in [§1](#ground-rules-read-before-your-first-commit).
  The built front end (`tethysapp/fimbox_gui/public/frontend/`) is ignored and
  rebuilt on deploy.

### 6.3 Rebuilding the mockups

The mockups are static HTML generated by a script, then screenshotted:

```bash
python docs/mockups/build_mockups.py     # writes docs/mockups/*.html
docs/mockups/render.sh                   # writes docs/images/mockup-*.png
```

`render.sh` needs headless Chrome or Chromium (`CHROME=/path/to/chrome` if it
isn't on `PATH`). On a bare Linux it also needs `libnss3`, `libnspr4` and
`libasound2`. The mockups are now mostly superseded by the demo; update them
only if the design plan needs new pictures.

---

## 7. Architecture walkthrough

### 7.1 A run, end to end

Matched to [design plan §5](design-plan.md#5-how-it-works-architecture) and
[§7](design-plan.md#7-run-lifecycle). Steps marked *(planned)* exist only in
the demo's simulation today.

1. **Pick an area.** The browser shows HUC8 watersheds and their area-build
   status: **Ready**, **Building** or **Not built**. Outlines come from the
   USGS Watershed Boundary Dataset service. *(planned: the catalog and build
   status come from PostGIS through the API.)*
2. **Choose flow and time.** The flow source sets which dates are allowed;
   a hydrograph helps pick the peak.
3. **Options and start.** Basic options, optional Advanced settings, a
   summary, **Start run**. The browser sends a `NewRunRequest`
   (`reactapp/src/api/types.ts`).
4. **The back end decides what to run** (`sim/engine.ts` → `startRun`):
   - area **Ready**: skip stages 1–4, start Streamflow (status `running`);
   - area **Not built**: this run builds it (status `building`) and the area
     turns **Building**;
   - area **Building** by someone else: the run **waits** (status
     `waiting`), and starts on its own when the build finishes;
   - custom terrain settings: a **private** build, which never touches the
     shared area build.
5. **Stages run** (Stage inputs → Terrain → Streamflow → Flood map). When the
   Terrain stage of a shared build finishes, the area turns **Ready** and any
   waiting runs start. *(planned: Dask jobs in FIMbox worker containers;
   progress from `processing.log`.)*
6. **Failure and retry.** A failed run shows the reason and **Retry**, which
   resumes at the failed stage (`retry` in the engine). Real FIMbox already
   skips valid work, which is what makes this cheap.
7. **Results.** Flood extent and depth on the map, summary numbers, the
   flows used, downloads and a run report. *(planned: rasters published by
   GeoServer; the demo draws a made-up flood along the river.)*

### 7.2 The front-end demo

- **One seam between pages and back end:** `reactapp/src/api/client.ts`
  defines `FimboxApi` (`getSnapshot`, `subscribe`, `createRun`, `retryRun`,
  `areaGeometry`). Pages read data only through `useFimbox()` and call only
  `api.*`. The demo's implementation is `createMockApi()` in
  `sim/mockStore.ts`. Phase 1 adds a Tethys-backed implementation and swaps
  it in at that one line; the pages shouldn't need to change. `IS_DEMO` in
  the same file controls the "Demo" badge in the header; the other
  "simulated" notes are written into the pages and go as each piece becomes
  real.
- **The engine is pure.** `sim/engine.ts` (`startRun`, `step`, `retry`) takes
  a state and the current time and returns a new state. It never reads the
  clock or the DOM, so its tests (`__tests__/engine.test.ts`) check the
  lifecycle rules directly: shared builds, waiting, retries, private builds.
  The mock store calls `step` every 250 ms.
- **Seed data** (`sim/seed.ts`): five real HUC8s in TX, AL and IA, chosen to
  show every state: two Ready, one being built by "another user" (finishes
  40 s after load), two Not built; plus a finished, a waiting and a failed
  run.
- **Stage list and timings** live in `sim/catalog.ts`, with the flow sources
  and their date limits.
- **Map** (`components/AreaMap.tsx`): MapLibre GL with Esri basemaps (Topo,
  Street, Satellite; no API key). The flood layer on the results page is
  synthetic (`lib/syntheticFlood.ts`): line corridors along a made-up river,
  clipped to the real watershed outline.
- **Hydrograph** (`lib/hydrograph.ts`, `components/Hydrograph.tsx`): a
  synthetic, repeatable flow curve per area and date.
- **One real run, if exported** (`lib/realRun.ts`, `addRealRun` in
  `sim/seed.ts`): at start-up the mock store fetches `real-run/run.json`
  (§5.4). If it's there, the area and run #42 join the demo, and
  `Run.result` carries the real output: the depth picture (a MapLibre image
  layer, drawn above the streams), real streams, real hourly flows and
  GeoTIFF downloads. The results page shows `run.result` when present and the
  synthetic flood otherwise; Phase 1 fills `result` for every run, with
  GeoServer layers in place of the picture. Clicking the picture doesn't give
  a depth yet.

### 7.3 The planned back end

**What already runs for real (a stand-in, not the design).** On the Neuse
area, a New run really runs FIMbox:

1. The wizard sends areas with `realRuns` (only the exported area, §5.4) to
   `POST api/real-runs/` instead of the simulation (`sim/mockStore.ts`,
   `runsForReal`). Only NWM Retrospective and FIMbox's default terrain
   settings run for real; the wizard says so.
2. `real_runs.py` checks the area and date, makes
   `~/fimbox-runs/app-runs/<id>/`, and starts `scripts/fimbox_event_job.py`
   as a **separate process in the `fimbox` env** (`FIMBOX_PYTHON`), so the
   portal env never imports FIMbox.
3. The job copies the built area, runs FIMbox's streamflow stage (NWM
   retrospective, ±3 days around the chosen date, peak per reach) and flood
   map stage, exports the bundle (§5.4), and rewrites `status.json` after
   every step.
4. The browser polls `GET api/real-runs/<id>/` every 1.5 s (stages, error,
   the tail of FIMbox's `processing.log`), then loads the files from
   `api/real-runs/<id>/files/<name>/`. Runs belong to the signed-in user;
   other users' runs answer 404.

Safeguards it has: one active real run per user (429 otherwise); a job that
dies without a final status (killed, out of memory) is reported as failed,
because `real_runs.py` records its process id and checks it, and so is any
run still unfinished after 30 minutes; the browser gives
up after 10 minutes or three failed status checks in a row.

It skips everything below that makes it production-grade: no database (state
is in files and the browser), no queue or worker containers, no clean-up of
old run folders, and the page must stay open to see the result. **Before it
goes on any shared portal**, add an explicit opt-in setting and a disk
clean-up; today the only thing keeping it off one is that the `fimbox` env
isn't there (the API then answers 503). Replace it with the pieces in this
table; keep the endpoints' shape if it helps.

The pieces Phase 1 adds, and where they come from:

| Piece | What it does | Copy from |
|-------|--------------|-----------|
| Tethys app (`app.py`) | App settings: PostGIS database, GeoServer, Dask scheduler, storage; catch-all controller returning the React `index.html` for any sub-path | FIMsim GUI |
| Models (PostGIS) | `Area` (HUC8 geometry), `AreaBuild` (area + terrain settings + FIMbox version, status, storage path), `Run` (request, status, stages, error, stats), stage events | FIMsim GUI's `StepRun` pattern |
| REST API | Endpoints matching `FimboxApi`: list areas and runs, create run, retry, area geometry | — |
| Progress | Worker follows `processing.log`, maps lines to stages, writes stage events; browser gets them over WebSockets (Django Channels) | FIMeval GUI (job status over WebSockets) |
| Jobs | One `DaskJob` per area build (one at a time) and per event run | FIMsim GUI's `jobs.py` |
| Locking | FIMbox's own `aoi_write_lock` per AOI folder; the database marks the build as Building so other runs wait | FIMbox `_aoi_lock.py` |
| Worker image | FIMbox pinned to one version, plus the settings export run at image build time | — |
| Results | Extent and depth as Cloud-Optimized GeoTIFFs in object storage, published as GeoServer layers | Tethys spatial dataset services |

A finished area build is keyed by *HUC8 + hash of terrain settings + FIMbox
version*. A request with default terrain settings looks up the shared build;
any terrain change gives a different hash, which is how private builds fall
out naturally.

### 7.4 FIMbox settings export

`scripts/export_fimbox_settings.py` reads four FIMbox config classes and
writes `reactapp/src/fimbox/settings.json`:

| Class | File in FIMbox | Stage |
|-------|----------------|-------|
| `CreateHAND` | `preprocessing/calculate_branch/create_hand.py` | Terrain |
| `BranchZero` | `preprocessing/calculate_branch/calculate_branchzero.py` | Terrain |
| `CalibrationConfig` | `preprocessing/calibrate_ratingcurve/pipeline.py` | Calibration |
| `FimGenerator` | `fimgeneration/pipeline.py` | Flood map |

It keeps fields whose default is a literal bool, int, float or string, with
the comment written above each one, and leaves out paths, worker plumbing and
debug switches (the skip lists at the top of the script). The output records
the FIMbox version and commit it came from.

`reactapp/src/fimbox/settings.ts` is the only code that reads the JSON. It
validates values (`coerce`), drops unknown or invalid keys from imported
configurations (`cleanOverrides`), and says whether a change needs a private
build (`changesAreaBuild`: any terrain or calibration setting). The back end
must apply the same checks (plan §6.4: never trust the browser); in Phase 1,
load the same JSON in Python.

If FIMbox renames or moves one of these classes, the exporter fails loudly.
Update the `CLASSES` list.

---

## 8. Roadmap and next steps

### 8.1 First weeks

1. **Get answers to the open decisions** in [§2.3](#23-open-decisions),
   above all **D** (permission for the benchmark) and **C** (which portal
   services we can use). Nothing below Phase 0 should be sized before then.
2. **Ask the FIMbox authors** the questions in [§9.3](#93-questions-for-the-fimbox-authors).
3. **Run Phase 0** (§8.2).
4. **Start Phase 1** in the order in §8.3.

### 8.2 Phase 0 benchmark

Goal: real time, memory and disk numbers for an area build and an event run,
to size workers and back any request to CIROH.

**Done so far (2026-12-16):** one end-to-end run on FIMbox's small test area
(9 reaches): area build about 3 minutes, event run about 17 seconds, peak
memory 4.7 GB in calibration. Setup, script and numbers are in
[phase0-benchmark.md](phase0-benchmark.md). **Still to do:** the HUC8 runs
below, which are what sizing actually depends on.

- **Watersheds:** 2–3 HUC8s of different size and terrain. Suggested: the
  demo's *Upper Guadalupe* (12100201, TX, hilly, flash floods), *Lower Iowa*
  (07080209, IA, flat agricultural) and one in Alabama near the FIMbox
  authors (*Mobile-Tensaw*, 03160204, or *Lower Tombigbee*, 03160203), so they
  can check the maps. Confirm with them.
- **Where:** a machine like the planned build worker (CPU only), with the
  FIMbox version we'd pin.
- **What to measure, per stage:**
  - wall time (from `processing.log` timestamps, or `time`);
  - peak memory (`/usr/bin/time -v`, or the Dask dashboard if run on Dask);
  - disk used by the AOI folder after the stage (`du -sh`);
  - data downloaded (stage inputs), and from which services;
  - worker settings used (`n_workers`, threads), and any failures or retries.
  Then an event run with two or three flow sources on the built area.
- **Where to record it:** [phase0-benchmark.md](phase0-benchmark.md) (add
  a section per watershed): the machine, FIMbox version, commands, a table
  per watershed, and what the numbers mean for sizing. Keep raw logs out of git if they contain anything machine- or
  account-specific.

### 8.3 Phase 1 in build order

Each step should end with something that runs.

1. ~~**Tethys app skeleton**~~ *(done)*: `app.py`, `install.yml`,
   `pyproject.toml`, catch-all controller serving the built React app. The
   demo loads at `/apps/fimbox-gui/` with the mock store still in place.
2. ~~**CI**~~ *(done)*: front-end lint, tests and build; flake8 and pytest.
3. **Models and the HUC8 catalog**: `Area`, `AreaBuild`, `Run`; load HUC8
   outlines for the agreed areas into PostGIS.
4. **Read-only API** for areas and runs, and a `FimboxApi` implementation that
   calls it. Keep the mock store for development and tests.
5. **FIMbox worker image** with a pinned FIMbox and the settings export at
   build time. Run one area build by hand inside it.
6. **Area build job**: Dask job, one at a time, FIMbox's lock, the database
   status (Building → Ready), the "wait, don't fail" rule.
7. **Event run job**: streamflow + flood map for one source (NWM
   retrospective is the simplest), writing to its own output folder.
8. **Progress**: log follower → stage events → WebSockets → progress page.
9. **Results on the map**: COGs to storage, GeoServer layers, click-for-depth.
10. **Downloads and run report** with real versions and data sources.
11. **Pre-build** the agreed launch areas (decision E).
12. **Retry and failure messages**, especially for outside data services
    (plan §6.5).

Phase 2 items (quotas, notifications, admin dashboard, sign-in) are in the
design plan §8 and §11.

### 8.4 Smaller follow-ups

- Move the demo onto the Tethys Next.js scaffold once it is ready (§4.2).
- Run the settings export in the worker image build instead of by hand.
- Decide how Basic options map to FIMbox settings, starting with Manning's n.
- Add a stale-run check (a run with no progress for a long time), which
  FIMsim GUI found it needed.

---

## 9. Working with the CIROH portal and stakeholders

### 9.1 Who's who (by role)

| Role | For |
|------|-----|
| **Project lead (Aquaveo)** | Priorities, scope, client communication, Scrum tickets |
| **FIMbox authors (SDML, University of Alabama)** | How FIMbox works, settings, test areas, upstream changes, checking maps. They also read this repo |
| **CIROH portal maintainer / infrastructure team** | Portal services, resource requests, deployment access, API keys |
| **Tethys team (Aquaveo)** | Tethys features, the Next.js scaffold, platform bugs |
| **FIMsim / FIMeval GUI developers** | The shared patterns and portal setup this app copies |

Ask the project lead for current names and how to reach them. Don't put
names or contact details in this repo.

### 9.2 Asking for resources

The portal is shared and limited (plan §6.7). A request is likely to get a yes
when it:

- names what exists already and why it isn't enough;
- gives Phase 0 numbers: time, peak memory and disk per area build and per
  event run, and how many of each we expect (decision A);
- asks for CPU only, and for the smallest thing that works (e.g. one build
  worker started only when needed);
- says how results are cleaned up (event results expire; unused builds are
  archived).

Requests without numbers get turned down or delayed, and that slows down the
other apps' requests too.

### 9.3 Questions for the FIMbox authors

Open as of this writing:

- **Manning's n:** it is a `CreateHAND` (terrain) setting, so changing it
  needs a private area build. Should the web app offer it as a basic option
  at all, or only under Advanced?
- **Basic options:** which 10–15 settings should every user see (plan §6.4)?
- **Progress:** would they accept small progress hooks upstream (plan §6.3),
  so the app doesn't depend on log wording?
- **Settings export:** would they host the export (or a stable settings
  schema) in FIMbox, so it can't drift from the code?
- **Benchmark areas:** which watersheds should Phase 0 use, and do they have
  reference maps for them?
- **Install breakages (worth an issue on their repo):** a fresh install of
  0.1.14 fails in three places (details in
  [phase0-benchmark.md §1](phase0-benchmark.md#1-setup)):
  - `gssapi` (FIMbox → fimbench → arcgis) has no wheel on PyPI and needs a C
    compiler;
  - `dataretrieval` 1.5 removed `nwis`, which teehr 0.5.0 imports, so all
    streamflow fails, and FIMbox's error message names a package that doesn't
    exist;
  - `xarray` 2026.9 needs zarr 3, but teehr holds zarr at 2.18.

  Would they pin these in `pyproject.toml`? Their `uv.lock` works.
- **Calibration memory:** is 4.7 GB peak on a 9-reach area expected, and how
  does it grow with area size?

---

## 10. Testing, deployment and release

### 10.1 Tests and checks

| Check | Command | Covers |
|-------|---------|--------|
| Front-end lint | `npm --prefix reactapp run lint` | ESLint |
| Front-end tests | `npm --prefix reactapp test` | Engine lifecycle rules, settings validation, hydrograph, synthetic flood |
| Front-end build | `npm --prefix reactapp run build` | Type check and production bundle |
| Python lint | `flake8` (repo root) | Everything Python, including `scripts/` and `tests/` |
| Python tests | `python -m pytest tests` | The settings exporter |

Run all five before pushing. CI (`.github/workflows/ci.yml`) runs the same five on every pull request and every push to `main`.

Testing approach for the back end *(planned)*:

- **Keep logic pure where you can**, as the engine is: decide what a run does
  (build, wait, skip) in plain functions with unit tests, and keep Dask and
  FIMbox calls at the edges.
- **Fixtures are synthetic and tiny**, generated in the test (a few-cell
  raster, a two-reach stream network). No geospatial files in git.
- **A FIMbox smoke test** on one small real area runs outside CI (it needs
  network and minutes), before each FIMbox upgrade.

### 10.2 Deploying to the portal *(planned)*

Same as FIMsim GUI: build the front end into
`tethysapp/fimbox_gui/public/frontend/`, install the app on the portal with
`tethys install`, link its services in the admin pages, and collect statics.
The FIMbox worker image is deployed separately, where the portal's Dask
workers run. Ask the portal maintainer for current access and steps, and
write them here when you have them.

### 10.3 Pinning and upgrading FIMbox and Tethys

- **One FIMbox version per deployment**, set in the worker image. The run
  report records it (plan §6.6).
- **Pin its dependencies too.** Install from FIMbox's `uv.lock` (export it
  with `uv export --frozen`), not from the ranges in its `pyproject.toml`:
  new releases of its dependencies have broken it (§11).
- **To upgrade FIMbox:**
  1. Read its changelog and the diffs of the files in [§3.2](#32-fimbox),
     especially the config classes, the lock and the logging.
  2. Re-run the settings export; review the `settings.json` diff (new,
     renamed or removed settings; changed defaults).
  3. Check that the log lines the progress reader matches still exist.
  4. Run the smoke test on a reference area and compare the map with the
     previous version's. `scripts/run_fimbox_benchmark.py` on FIMbox's test
     area takes about 3 minutes ([§5.4](#54-run-fimbox-locally)).
  5. Existing area builds belong to the old version; plan whether to rebuild
     them or keep both.
- **Tethys** is pinned in `install.yml` the same way; check plan §13's
  feature list against the version you deploy.

---

## 11. Gotchas and lessons learned

- **MapLibre's web worker in Vite.** Without
  `maplibregl.setWorkerUrl(...)` (with the `?worker&url` import), the map
  loads but outlines, layers and `fitBounds` silently don't work, and the
  console says "Worker failed to load". See `components/AreaMap.tsx`.
- **Basemap tiles that need a key.** CARTO's tiles return images reading
  "API KEY REQUIRED" with HTTP 200, so a status check doesn't catch it. The
  demo uses Esri tiles, as FIMsim GUI does. Look at the map, not only the
  network tab.
- **Deep links get a trailing slash.** Django redirects
  `/apps/fimbox-gui/runs/41` to `/runs/41/` (301) before the catch-all serves
  the React app. React Router accepts both, so don't "fix" it in Django; just
  expect the 301 when testing with `curl`.
- **Tethys API URLs end in `/`.** `api/real-runs` without the slash gets a
  301, and a redirected POST loses its body. `lib/realJobs.ts` always adds
  the slash, as FIMsim GUI's client does.
- **FIMbox log times depend on the process's `TZ`.** The Django dev server
  sets `TZ` to the portal's time zone and child processes inherit it, so a
  job started by the portal logged in UTC while one started from a shell
  logged local time. `real_runs.py` now starts every job with `TZ=UTC`, and
  the front end reads FIMbox's times as UTC.
- **Max depth is driven by a few cells.** On the Hurricane Matthew run, half
  the flooded cells are under 0.6 m and 99% under 16 m, but the maximum is
  18 m (pits and ponds in the elevation model). It's FIMbox's own output;
  consider showing a high percentile instead of the maximum.
- **Front-end changes need a rebuild to show up in Tethys.** The portal serves
  the built bundle from `public/frontend/`, not the Vite dev server. Run
  `npm --prefix reactapp run build` and hard-refresh.
- **USGS WBD service.** It allows browser requests (CORS) but can be slow or
  down. `lib/wbd.ts` times out after 8 s and falls back to the watershed's
  bounding box.
- **flake8 from the wrong folder.** Run it from the repo root. Elsewhere,
  `.flake8` isn't read and per-file ignores don't apply.
  `reactapp/node_modules/` contains a Python file from a dependency, and
  `.flake8` excludes it.
- **Manning's n** belongs to the terrain step in FIMbox (see §2.4 and §9.3).
  Read where a FIMbox setting lives before deciding which screen it goes on.
- **FIMbox settings drift.** FIMbox changes often. The exporter reads the
  source, so a moved class breaks the export loudly instead of the panel
  silently showing stale settings. Keep it that way.
- **Headless Chrome on bare Linux or WSL** needs `libnss3`, `libnspr4` and
  `libasound2`. Without root, the same libraries from a conda package cache,
  added with `LD_LIBRARY_PATH`, work too.
- **ESLint and `tsc` can take minutes on WSL** when another app's build is
  running at the same time. Keep the repo on the Linux filesystem (not
  `/mnt/c/...`), and don't read a slow run as a hang.
- **`pip install fimbox` fails on a machine without a C compiler.** arcgis
  (pulled in through fimbench) needs `gssapi`, which has no wheel. Install
  `python-gssapi` from conda-forge first ([§5.4](#54-run-fimbox-locally)).
- **FIMbox's streamflow breaks with the newest dependencies.** `dataretrieval`
  1.5 and `xarray` 2026.9 break teehr 0.5.0. The FIMbox error ("pip install
  teehr.fetching.nwm.retrospective_points") points at the wrong thing; import
  the module yourself to see the real error. Install from FIMbox's `uv.lock`,
  and do the same in the worker image.
- **FIMbox's depth raster is in millimetres** (`int16`). Divide by 1000
  before showing metres. The extent raster is `uint8` 0/1. Both are in
  EPSG:5070.
- **Keep FIMbox output folders outside the repo.** They are geospatial data,
  and `.gitignore` won't catch every file name FIMbox writes.
- **From FIMsim GUI, expect these too:** restart the Dask scheduler *and*
  workers after changing job code (they keep old code in memory); give each
  worker at least 5 GB of memory; mixed conda/pip PROJ installs make
  transforms return `inf`; a worker that dies leaves its run "running"
  forever unless something checks for stale runs.

---

## 12. Where to find things

| What | Where |
|------|-------|
| This repo | [github.com/Aquaveo/tethysapp-fimbox-gui](https://github.com/Aquaveo/tethysapp-fimbox-gui) |
| Design plan and mockups | [design-plan.md](design-plan.md), `docs/mockups/`, `docs/images/` |
| FIMbox | [github.com/sdmlua/fimbox](https://github.com/sdmlua/fimbox) (README, `workflows/` diagrams, `docs/getting_startwithFIMbox.ipynb`) |
| FIMsim GUI (pattern to copy) | [github.com/Aquaveo/tethysapp-fimsim-gui](https://github.com/Aquaveo/tethysapp-fimsim-gui): `docs/DEVELOPER_GUIDE.md`, `docs/dev-jobs.md`, `.github/workflows/ci.yml` |
| FIMeval GUI | [github.com/Aquaveo/tethysapp-fimeval-gui](https://github.com/Aquaveo/tethysapp-fimeval-gui) |
| Tethys Platform docs | [docs.tethysplatform.org](https://docs.tethysplatform.org/) |
| CIROH | [ciroh.ua.edu](https://ciroh.ua.edu/) |
| USGS Watershed Boundary Dataset (HUC8 outlines) | [hydro.nationalmap.gov … /wbd/MapServer](https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer) |
| MapLibre GL JS | [maplibre.org](https://maplibre.org/) |
| Project tickets | Aquaveo's internal OpenProject; ask the project lead for access |
