# FIMbox Web — Developer's Guide

**Status as of:** 2026-12-02 · **Applies to:** design phase, before any app code

This guide is for the developer who picks up this project. It explains where
things stand, what you need to know before you start, and why the project
looks the way it does. The [design plan](design-plan.md) describes *what* we
are building; this guide covers *how to work on it* and *why* the decisions
went the way they did.

Sections 1–4 are complete. Sections 5–12 are still being written. Their
headings are here so you can see what's coming; anything marked *planned*
describes intent, not working code.

---

## Contents

1. [Start here](#1-start-here)
2. [Project status](#2-project-status)
3. [Background knowledge](#3-background-knowledge)
4. [Decisions and why we made them](#4-decisions-and-why-we-made-them)
5. [Setting up a development environment](#5-setting-up-a-development-environment) *(to be written)*
6. [Repo layout and conventions](#6-repo-layout-and-conventions) *(to be written)*
7. [Architecture walkthrough](#7-architecture-walkthrough) *(to be written)*
8. [Roadmap and next steps](#8-roadmap-and-next-steps) *(to be written)*
9. [Working with the CIROH portal and stakeholders](#9-working-with-the-ciroh-portal-and-stakeholders) *(to be written)*
10. [Testing, deployment and release](#10-testing-deployment-and-release) *(to be written)*
11. [Gotchas and lessons learned](#11-gotchas-and-lessons-learned) *(to be written)*
12. [Where to find things](#12-where-to-find-things) *(to be written)*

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

1. **Read the [design plan](design-plan.md)**, at least §1–2, §5–6 and §11–12.
   Look at the mockups in §4. Everything else in this guide assumes you know
   the plan.
2. **Check the open decisions** in [§2.3](#23-open-decisions) below. Several
   of them block real work, and getting answers is the first job.
3. **Clone and read FIMbox and the sibling app FIMsim GUI.** FIMbox is what we
   wrap; FIMsim GUI is the working example of the pattern we will copy
   (Tethys 4 + React SPA + Dask jobs + django-storages). See
   [§3](#3-background-knowledge).

### Reading order

| Order | Document | Why |
|-------|----------|-----|
| 1 | This guide, §1–4 | Status and context |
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

The project is in the **design phase**. No app code has been written.

| Area | State | Where |
|------|-------|-------|
| Design plan (v0.3): user experience, architecture, decisions, phases, open questions | Done, draft for discussion | [design-plan.md](design-plan.md) |
| GUI mockups for the main screens | Done | `docs/mockups/` (HTML sources and build script), `docs/images/` (PNGs) |
| README, license, `.gitignore`, `.flake8` | Done | repo root |
| Tethys app package | Only static images (portal header, footer, partner logos) | `tethysapp/fimbox_gui/public/images/` |
| Open decisions answered by the client | Not yet | [§2.3](#23-open-decisions) |
| Phase 0 benchmark | Not started | [design plan §11](design-plan.md#11-phased-plan) |
| Phase 1 prototype (back end, front end, workers) | Not started | — |

### 2.2 Phases at a glance

From [design plan §11](design-plan.md#11-phased-plan):

| Phase | Goal | State |
|-------|------|-------|
| 0 — Benchmark | Measure time, memory, disk and cost per area build and per event run on 2–3 watersheds | **Next.** Waiting on decision D |
| 1 — Internal prototype | Pick area → run → see map → download, for internal users | Not started |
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
- The mockups use a placeholder FIMbox logo.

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
  library; MapLibre, which FIMsim GUI uses, is the natural choice.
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

*To be written.* Prerequisites; conda environment and a local Tethys 4 portal;
PostGIS and GeoServer in Docker; a local Dask scheduler and workers (see
FIMsim GUI's `docs/dev-jobs.md`); a FIMbox worker container; the React dev
server.

## 6. Repo layout and conventions

*To be written.* Folder structure; flake8 settings; `.gitignore` rules;
rebuilding the mockups with `docs/mockups/build_mockups.py` and `render.sh`.

## 7. Architecture walkthrough

*To be written.* A request end to end, matched to
[design plan §5](design-plan.md#5-how-it-works-architecture): area builds vs.
event runs, the run lifecycle, progress reporting, where each piece lives in
the code (planned).

## 8. Roadmap and next steps

*To be written.* Phase 0 benchmark procedure (watersheds, what to measure,
where to record it); Phase 1 tasks in build order.

## 9. Working with the CIROH portal and stakeholders

*To be written.* Roles (portal maintainer, FIMbox authors, client contact);
how to request resources and what evidence to bring.

## 10. Testing, deployment and release

*To be written.* Test approach and fixtures; deploying to the portal; pinning
and upgrading FIMbox and Tethys.

## 11. Gotchas and lessons learned

*To be written.*

## 12. Where to find things

*To be written.* Links to repos, docs, the portal and the mockups.
