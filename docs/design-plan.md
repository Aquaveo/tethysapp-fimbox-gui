# FIMbox Web — Design Plan

**Status:** Draft for discussion · **Date:** 2026-11-19 · **Version:** 0.3

This document describes how a hosted web application for FIMbox would work: what users can do, how the system is built, the key design decisions, what is out of scope for the first version, and the decisions we still need from the client. No code has been written yet.

---

## 1. Summary

[FIMbox](https://github.com/sdmlua/fimbox) is an open-source Python package from the Surface Dynamics Modeling Lab (University of Alabama) that produces **flood inundation maps** (where water goes and how deep it gets) using NOAA's Height Above Nearest Drainage (HAND) method. Today it can only be used by writing Python code.

We propose a **hosted web service** where a user can:

1. pick an area on a map,
2. choose a streamflow source and a date or event,
3. start a run and watch its progress,
4. view the flood extent and depth on the map, and download the results.

The main design idea: **the expensive terrain processing for an area is done once and reused for everyone.** Each new user request then runs only the fast steps (fetch streamflow, then generate the flood map). This keeps runs quick and keeps cloud costs down.

---

## 2. Background: what FIMbox does

FIMbox runs a pipeline of seven stages. Each stage writes its results into one folder per area (the "AOI folder", AOI = area of interest).

| # | Stage | What it does | Cost |
|---|-------|--------------|------|
| 1 | Stage inputs | Downloads elevation (USGS 3DEP), river network, catchments, levees, FEMA flood zones, etc. for the area | Network-heavy |
| 2 | Bridge healing *(optional)* | Fixes elevation errors at bridges | Moderate |
| 3 | HAND + rating curves | Computes height above the nearest stream and the stage–discharge relationship for every reach | **Heavy** (CPU, RAM, disk) |
| 4 | Calibration *(optional)* | Adjusts rating curves using observations | Moderate |
| 5 | Streamflow | Fetches flows from NWM (retrospective, forecast, analysis), GEOGLOWS, or USGS gauges | Light |
| 6 | FIM generation | Turns flows into flood extent and depth rasters | Light–moderate |
| 7 | Evaluation *(optional)* | Compares the map to benchmark flood maps | Light–moderate |

Stages 1–4 depend only on the **area**. Stages 5–7 depend on the **event** (date and flow source). That split is the basis of the design.

Outputs are standard GIS files (GeoTIFF rasters and GeoPackage vectors), so they open in QGIS, ArcGIS, and other tools.

---

## 3. Who uses it and what they do

| User | Typical goal |
|------|--------------|
| **Analyst / engineer** | "Show me the flood extent in this watershed for the storm on a given date," then download it for a report |
| **Forecast user** | "What will flooding look like over the next few days?" (NWM forecast) |
| **Researcher / power user** | Compare flow sources, tune settings, evaluate against benchmark maps |
| **Administrator** | Manage users and quotas, watch costs, pre-build popular areas |

### Core user stories (first version)

- As a user, I can **sign in** and see my past runs.
- As a user, I can **select an area** by clicking a watershed (HUC8) on the map or searching by name/code.
- As a user, I can **choose a flow source and date** and start a run with sensible defaults.
- As a user, I can **see progress** by stage, with a time estimate, and get a notification when the run is done.
- As a user, I can **view results on the map** (flood extent, depth, streams), with a transparency slider and a legend.
- As a user, I can **download** results (GeoTIFF, GeoPackage, or a zip of everything).
- As a user, I can **re-run** a past run with a different date or flow source without starting over.
- As an admin, I can **set quotas** and **pre-build** areas so they're ready when users need them.

---

## 4. User experience walkthrough

The screens below are **mockups**: the layout is proposed, but the numbers and the map are made up. They use the same header, sidebar and footer images, colours and font as FIMbench, FIMeval and FIMsim, so FIMbox looks like part of the same family on the CIROH portal. The FIMbox logo is a placeholder.

The **orange labels** on each screen are section numbers in this document. Each one points to where that feature is explained. The key under each screen lists them.

### 4.1 Home / My runs
A list of the user's runs: area, flow source, date, status (queued / running / done / failed), and when it was created. A large **New run** button. A map in the background shows the areas that are already built and ready (fast runs) versus areas that aren't built yet (the first run takes longer).

![Mockup: home screen with the list of runs and a map of ready areas](images/mockup-4-1-home.png)

**Key:** each orange number on the screen above is a section of this plan. Go to that section for the details.

| Orange label | What it marks on the screen |
|--------------|-----------------------------|
| **4.1** | The run list, in the main pane and in the sidebar under *Recent runs* |
| **6.1** | Area status on the map: **Ready** (terrain already built, so runs take minutes), **Building now**, or **Not built yet** |
| **6.2** | A run waiting for another run to finish building its area. It waits; it doesn't fail |
| **7** | A failed run with a plain-language reason and **Retry** |
| **8** | Sign-in through HydroShare |

### 4.2 New run (a 3-step wizard)

**Step 1 — Area**
- Click a watershed on the map, or search by name or HUC8 code.
- The panel shows whether the area is **Ready** (terrain already built) or **Needs building** (first run, with an estimated time).
- Size cap: one HUC8 per run in the first version.

![Mockup: new run, step 1, choosing an area](images/mockup-4-2-new-run-area.png)

**Key:** each orange number on the screen above is a section of this plan. Go to that section for the details.

| Orange label | What it marks on the screen |
|--------------|-----------------------------|
| **4.2** | The three wizard steps |
| **6.1** | Whether the area is **Ready** or **Needs building**, and what that means for wait time and quota |
| **9** | The one-HUC8-per-run limit |

**Step 2 — Flow and time**
- Flow source: *NWM Retrospective* (historical), *NWM Analysis* (recent), *NWM Forecast* (upcoming), *USGS gauges* (observed), *GEOGLOWS*.
- Date/time picker limited to what that source provides.
- Optional: a small hydrograph preview so the user can pick the peak.

**Step 3 — Options and confirm**
- Basic options (see §6), all with defaults.
- An **Advanced** section that is collapsed by default.
- A summary with an estimated run time, then **Start run**.

![Mockup: new run, step 3, options and confirm](images/mockup-4-2-new-run-confirm.png)

**Key:** each orange number on the screen above is a section of this plan. Go to that section for the details.

| Orange label | What it marks on the screen |
|--------------|-----------------------------|
| **4.2** | The flow chart from step 2, used to pick the peak time |
| **6.4** | The three levels of settings: **Basic options**, **Advanced settings** (collapsed, power users only) and **Import / export** of a full configuration |
| **6.1** | The time estimate. It's short because the area is already built |
| **8** | Runs left this month (quota) |

### 4.3 Run in progress
- A stage-by-stage progress bar (Stage inputs → Terrain → Streamflow → Flood map).
- A live short log for power users (collapsed by default).
- The user can leave the page; they'll get an email or in-app notice when the run finishes.
- If another run is already building the same area, the screen says "Waiting for area to finish building," not an error.

![Mockup: a run in progress](images/mockup-4-3-run-progress.png)

**Key:** each orange number on the screen above is a section of this plan. Go to that section for the details.

| Orange label | What it marks on the screen |
|--------------|-----------------------------|
| **4.3** | The run page, and the notice that the user can leave and be told when the run finishes |
| **6.1** | The *Terrain* stage is skipped because this run reuses the shared area build |
| **6.2** | What the user sees if another run is still building the area |
| **6.3** | The live log, read from FIMbox's own log file |

### 4.4 Results
- Map layers: **flood extent**, **flood depth** (colour ramp), stream network, area boundary; optional FEMA flood zones for comparison.
- Click a point to see the depth there.
- Side panel: run settings, flows used (table and chart), summary statistics (flooded area, max depth).
- **Download** button: individual layers or a full zip, plus a small run report (settings, data sources, versions).
- **Run again** button: clone the run with a new date or flow source.

![Mockup: results on the map with downloads](images/mockup-4-4-results.png)

**Key:** each orange number on the screen above is a section of this plan. Go to that section for the details.

| Orange label | What it marks on the screen |
|--------------|-----------------------------|
| **4.4** | Map layers and transparency, click-for-depth, and **Run again** |
| **13** | The map layers are published by GeoServer through Tethys |
| **6.6** | Downloads, including the run report (settings, data sources, versions) for reproducing the run |

---

## 5. How it works (architecture)

```mermaid
flowchart LR
    B[Browser<br/>map + wizard] -->|HTTPS| API[Web API<br/>accounts, runs, quotas]
    API --> DB[(Database<br/>users, runs, areas)]
    API --> Q[Job queue]
    Q --> W1[Worker<br/>FIMbox container]
    Q --> W2[Worker<br/>FIMbox container]
    W1 --> FS[(Shared storage<br/>AOI folders + results)]
    W2 --> FS
    W1 -->|stage updates| API
    FS --> T[Map tile server]
    T --> B
    W1 -.->|downloads| EXT[External data<br/>3DEP, NWM, FEMA, USGS, OSM]
```

In words: the browser talks to a web API. The API records each run in a database and puts a job on a queue. Worker machines take jobs from the queue and run FIMbox. Results go to shared storage. A tile server turns the result rasters into map tiles the browser can display. Workers report progress back to the API, which passes it to the browser.

### Where it runs
The app is hosted on the **CIROH Tethys portal**, next to FIMeval GUI and FIMsim GUI. It reuses the portal's existing services wherever they fit. Anything extra is requested from CIROH/AWI through the portal maintainer, sized from the Phase 0 benchmark. See §6.7 for how we keep that small.

### Components

| Component | Role | Notes |
|-----------|------|-------|
| **Front end** | Map, wizard, run list, results viewer | React, using the Tethys Next.js scaffold, with a standard web map library |
| **Web API** | Sign-in, run creation, status, downloads, admin | Tethys (Django, Python), so it can check settings against FIMbox's config definitions (§13) |
| **Database** | Users, runs, areas, quotas, run history | Standard relational database with spatial support |
| **Job queue** | Holds pending jobs; supports priorities and retries | Tethys Dask jobs, as in FIMsim GUI. *Area builds* (heavy) run one at a time; *event runs* (light) run alongside |
| **Workers** | Run FIMbox inside a container | CPU only. Start with the portal's existing workers plus, if needed, one larger build worker (RAM and disk sized from Phase 0). Add capacity only when real usage needs it |
| **Shared storage** | AOI folders, results, cached downloads | Object storage for results and archives; fast disk for active work |
| **Tile server** | Serves result rasters as map tiles | GeoServer, connected through Tethys's spatial dataset services (§13). Cloud-Optimized GeoTIFFs keep this simple |
| **Notifications** | "Run finished" emails / in-app alerts | |

---

## 6. Key design decisions

### 6.1 Build terrain once per area, share it across users
Stages 1–4 (inputs, bridge healing, HAND, calibration) depend only on the area and the terrain settings. We store the result as a **versioned area build** that any number of event runs can reuse. A user who picks a ready area waits only for streamflow and map generation.

- An area build is identified by *area + terrain settings + FIMbox version*. If an advanced user changes a terrain setting, that creates a separate private build. It isn't shared, and it counts more heavily against their quota.
- Admins can **pre-build** popular areas (e.g. the client's service area) ahead of time.
- Unused builds can be archived to cheaper storage after a set period and restored when needed.

### 6.2 One writer per area; other requests wait instead of failing
FIMbox locks an area folder so only one process writes to it at a time. The service respects that lock. If two users ask for the same unbuilt area, the **first request builds it and the second waits** for that build to finish. The second request doesn't fail and doesn't build the area twice. Event runs for an area that is already built don't conflict, because each one writes to its own output folder.

### 6.3 Progress from FIMbox's own log
FIMbox writes a `processing.log` per area but has no progress API. The worker follows this log, maps log lines to stages, and sends updates to the browser. If this turns out to be fragile, we'll propose adding simple progress hooks to FIMbox upstream. That would be a small change we could contribute back to the project.

### 6.4 Three levels of settings
FIMbox has well over a hundred settings (the terrain step alone has about 50). We expose them in three levels:

| Level | Who | What |
|-------|-----|------|
| **Basic** | Everyone | ~10–15 fields: area, flow source, date/time, output types (extent, depth), and a few clearly named options such as Manning's *n* and whether to include FEMA comparison |
| **Advanced** | Power users (permission-gated) | A panel generated automatically from FIMbox's own configuration classes, so it stays in sync with FIMbox releases. Values are checked against safe limits |
| **Config file** | Expert users / internal | Import and export a full run configuration (JSON/YAML). Useful for reproducing a run exactly |

On the public service, settings that can make runs much larger or slower are capped or hidden.

### 6.5 Cache outside data
FIMbox downloads from several public services (USGS 3DEP elevation, NWM via cloud buckets, FEMA, USGS, OpenStreetMap). From a server, these downloads can be rate-limited, slow, or temporarily down. We cache downloaded inputs per area and retry failed downloads automatically. The run screen tells the user when an outside service is down instead of showing a generic error.

### 6.6 Results are reproducible
Each run records the FIMbox version, all settings, the data sources, and their dates. This information goes into the downloadable run report. Pinning the FIMbox version per deployment means results don't change silently when we upgrade.

### 6.7 Keep compute and storage costs low
The app runs on shared CIROH resources, so every design choice aims to need as little new capacity as possible:

- **CPUs only.** FIMbox doesn't use GPUs, so we don't need or request any.
- **Use what the portal already has first.** Dask workers, PostGIS, GeoServer and object storage that already run for other apps (FIMsim GUI uses Tethys Dask jobs and S3-compatible storage) come before any new request.
- **Build each area once** (§6.1) and pre-build only the areas we agree on. New area builds are the expensive step, so they count against a separate, small quota.
- **One area build at a time.** Builds wait in line instead of running in parallel, so one build machine is enough at first. Event runs are light and can share ordinary workers.
- **No idle heavy machines.** If the portal can start a larger worker only for a build and stop it afterwards, we use that instead of keeping one running.
- **Short-lived results.** Event results are kept for a set period (e.g. 30 days) and can be downloaded or re-created at any time. Area builds are kept; unused ones move to cheaper storage.
- **Read public data where it lives.** NWM and 3DEP data sit in public AWS buckets. If the portal runs in the same AWS region, reading them costs nothing in transfer. To be checked with the portal maintainer.
- **Ask with numbers.** Any request to CIROH/AWI for more resources is backed by the Phase 0 measurements.

---

## 7. Run lifecycle

```mermaid
stateDiagram-v2
    [*] --> Queued
    Queued --> WaitingForArea: area build in progress
    WaitingForArea --> Running
    Queued --> BuildingArea: area not built
    BuildingArea --> Running: area ready
    Queued --> Running: area ready
    Running --> Succeeded
    Running --> Failed
    BuildingArea --> Failed
    Failed --> Queued: user retries
    Succeeded --> [*]
```

Failed runs show the stage that failed, a plain-language reason (e.g. "NWM data service unavailable"), and a **Retry** button. Retries resume from the last completed stage because FIMbox skips work that is already valid.

---

## 8. Accounts, limits and cost control

- **Sign-in:** HydroShare accounts (familiar to research users), plus one other option for clients without one: their organization's single sign-on (e.g. Microsoft) or email accounts. Because anyone can create a free HydroShare account, run limits apply from day one.
- **Roles:** User, Power user (advanced settings), Admin.
- **Quotas:** Per user or organization, e.g. *N* event runs per month and *M* new area builds per month. Numbers will be set after the benchmark (§11).
- **Fair use:** Limits on how many runs a user can have going at once; jobs that run too long are stopped automatically.
- **Admin dashboard:** Runs per day, failure rate, compute hours, storage used, and estimated monthly cost.

---

## 9. Not in the first version

To keep the first version focused, we will **not** include:

- **Uploading your own data** (custom elevation, streams, or flows). FIMbox supports this, but it adds validation, storage, and security work. Candidate for phase 2.
- **Areas larger than one HUC8 per run**, or runs across several watersheds at once.
- **Calibration and evaluation as user-driven stages.** These can run with defaults or be enabled later for power users.
- **Automatic forecast maps on a schedule** (e.g. a new map every NWM forecast cycle). Candidate for phase 3.
- A desktop app or integration into existing Aquaveo desktop products.

---

## 10. Risks and how we handle them

| Risk | Impact | Mitigation |
|------|--------|------------|
| **Unknown cost and time per run.** We haven't measured FIMbox at scale yet | Pricing and quotas are guesses | Run a benchmark before committing to sizing (§11, Phase 0) |
| **Outside data services are slow, rate-limited, or down** | Failed or slow runs | Per-area caching, retries, clear error messages, pre-built areas |
| **Heavy terrain builds** (large RAM and disk needs) | Higher resource use, long first runs | Build once and share; pre-build only agreed areas; one build at a time; CPU only (§6.7) |
| **FIMbox is young and changes often** (v0.1.x) | Upgrades may break the service or change results | Pin versions; run a test suite on a few reference areas before each upgrade; keep in touch with the maintainers |
| **No built-in progress reporting** | Progress display may be imprecise | Read the log first; propose small upstream hooks if needed |
| **Geographic data coverage.** Input staging is built around US data (HUC8 watersheds, 3DEP elevation) | Areas outside the US need different data sources | Start with the US; treat global coverage as a separate scoped effort (see open decision B) |

**Licensing note:** FIMbox is licensed under GPL-3.0. This app's source code is public at [github.com/Aquaveo/tethysapp-fimbox-gui](https://github.com/Aquaveo/tethysapp-fimbox-gui), under GPL-3.0, the same license as FIMbox.

---

## 11. Phased plan

| Phase | Goal | Main outputs |
|-------|------|--------------|
| **0 — Benchmark** | Measure real time, memory, disk, and cost per run on 2–3 representative watersheds | Time, memory and disk per area build and per event run; the numbers behind any resource request to CIROH; confirmed list of basic settings |
| **1 — Internal prototype** | End-to-end flow for internal users: pick area → run → see map → download | Working app on the CIROH Tethys portal (or a development portal), a small set of pre-built areas |
| **2 — Client pilot** | Selected client users on real projects | Accounts and quotas, notifications, admin dashboard, run reports, hardening from feedback |
| **3 — General availability** | Open to all intended users | More capacity only if usage justifies it, resource-use monitoring, possibly own-data upload and scheduled forecast maps |

Time estimates for each phase will follow Phase 0. Without measured run costs, any estimate now would be a guess.

---

## 12. Open decisions (input needed)

| # | Question | Why it matters | Suggested default |
|---|----------|----------------|-------------------|
| **A** | **Expected scale:** how many users, and roughly how many runs per month? | Sets server sizing, quotas, and cost | Plan for a small pilot (tens of users, a few hundred runs/month) and size from the benchmark |
| **B** | **Geographic scope:** US only, or worldwide? | NWM and the input data FIMbox uses are US-focused; worldwide needs other elevation and river data and GEOGLOWS flows | **US only** for the first version |
| **C** | **Hosting resources:** *decided: the CIROH Tethys portal.* Which of its services (Dask workers, PostGIS, GeoServer, object storage) can we use, and what would we need to request? | Reusing what exists is the cheapest option; new requests to CIROH/AWI need Phase 0 numbers | Reuse existing services; request only what the benchmark shows is missing |
| **D** | **Benchmark:** may we run FIMbox on 2–3 sample watersheds to measure cost per run? | Needed for sizing, quotas, and timelines | **Yes.** This is Phase 0 |
| E | Which areas should be pre-built for launch? | First-run experience for key users | The client's primary service area |
| F | Sign-in method: which option goes next to HydroShare? | Clients may not have HydroShare accounts | HydroShare plus Microsoft or Google sign-in; email accounts if the client has no preference |
| G | Who are the first pilot users? | Shapes the defaults and which basic settings we show | — |

---

## 13. Back end: Tethys Platform

**Decision:** the back end is built on [Tethys Platform](https://www.tethysplatform.org/), an open-source (BSD) framework for water-resources web apps, built on Django. The front end is a separate React app, using the Tethys Next.js scaffold that is being added to Tethys now. Tethys serves as the API and data layer behind it.

### Why Tethys

- **It is built for GIS work, which is most of this app.** FIMbox's inputs and outputs are all spatial, and Tethys provides the pieces that handle them:
  - **PostGIS storage** for watershed (HUC8) boundaries, the index of area builds, and run footprints. Questions like "which areas are already built?" or "which watershed did the user click?" become simple spatial queries.
  - **GeoServer through Tethys's spatial dataset services.** Each finished run publishes its extent and depth rasters and stream layers as map layers. This fills the "tile server" role in §5, so we don't build or run a separate one.
  - **THREDDS through the same services** for gridded and time-series data, useful later for forecast runs over several time steps.
  - **Map tools.** The React front end draws the map with a standard web map library on top of the layers Tethys publishes. The area picker, layer toggles, click-for-depth and FEMA comparison all read from those services.
- **Same language as FIMbox.** Tethys is Python, so the back end can check settings against FIMbox's own config definitions and generate the Advanced settings panel (§6.4) from them.
- **Much of this plan is already built in:** sign-in and permissions (open sign-up as a portal setting, single sign-on through OAuth providers), PostgreSQL/PostGIS storage, admin pages and app settings.
- **HydroShare sign-in.** HydroShare is one of Tethys's built-in sign-in providers. Most research users, including the University of Alabama team, already have an account.
- **Job manager.** It can submit and track Dask, HTCondor and basic jobs. FIMbox already uses Dask.
- **Works with a modern front end.** Tethys works as a back end for React apps. The team has built apps this way before and is adding Next.js support to Tethys itself.
- **It's already where we're hosting.** The CIROH portal runs Tethys, with FIMeval GUI and FIMsim GUI on it, so this app adds no new platform to run.
- **Team experience.** Aquaveo developers already build, deploy and maintain Tethys apps, so the prototype (Phase 1) starts faster.
- **Familiar to the research community.** Hydrology groups know Tethys, which makes it easier for the FIMbox authors to review the app or contribute.
- **No license conflict.** Tethys's BSD license works with FIMbox's GPL-3.0.

### Concerns and how we handle them

| Concern | How we handle it |
|---------|------------------|
| **The job manager is not a full production queue.** Separate heavy and light queues, priorities, "wait for the area build" (§6.2), and adding or removing cloud workers aren't built in. | This is custom work in any framework, not a Tethys gap. Phase 1 uses Tethys's job manager with a Dask scheduler. If the Phase 0 numbers show we need more, we add a dedicated queue between Tethys and the workers. The front end and the rest of the back end don't change. |
| **Job status is coarse** (submitted, running, done). | Per-stage progress comes from our own log reader (§6.3) either way. Updates go to the browser over WebSockets, which Tethys supports through Django Channels. A small piece of work. |
| **The standard Tethys UI is basic.** | Resolved: the front end is React, using the Tethys Next.js scaffold, with plain React plus Tethys as the fallback if the scaffold isn't ready by Phase 1. |
| **Run limits and cost tracking are custom.** Tethys's built-in quotas limit disk space, not number of runs. | Tethys lets us add custom quota handlers, so "N runs a month per user or organization" is a small addition. Compute hours per user come from our own run records. Both are needed in any framework. |
| **FIMbox's dependencies are heavy** (GDAL, rasterio, Dask and more) and shouldn't share an environment with the portal. | FIMbox already runs in separate worker containers (§5). The worker image exports FIMbox's settings definitions when it's built, and the back end validates against that export, so the portal never installs FIMbox. |
| **Upgrade risk and a smaller community** than plain Django or FastAPI. | Small. We pin the Tethys version, as we do FIMbox (§6.6), and test before upgrading. The team works on Tethys itself, so we can fix problems in Tethys directly. |

> The Tethys features above are based on Tethys 4. Check them against the version we deploy.

---

## 14. Glossary

- **AOI:** Area of interest; the region a run covers. In the first version, one HUC8 watershed.
- **HUC8:** A USGS watershed unit, typically a few thousand square kilometres.
- **HAND:** Height Above Nearest Drainage; how high each ground point sits above the nearest stream. Used to work out which land floods for a given water level.
- **SRC / rating curve:** The relationship between river flow and water height for each stream reach.
- **NWM:** NOAA National Water Model; provides historical, current, and forecast streamflow for US rivers.
- **GEOGLOWS:** A global streamflow forecasting service.
- **3DEP:** USGS 3D Elevation Program; the source of the elevation data.
- **FIM:** Flood Inundation Map; the flood extent and depth output.
- **Area build:** The stored terrain results (stages 1–4) for one area, reused by all event runs on that area.
- **Event run:** Streamflow plus map generation (stages 5–6) for one date and flow source on a built area.
