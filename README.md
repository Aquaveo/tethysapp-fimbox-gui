# tethysapp-fimbox-gui

Web app GUI for **[FIMbox](https://github.com/sdmlua/fimbox)**: produce flood
inundation maps in the browser, with no local Python environment, GIS stack or
model installation required.

FIMbox, from the Surface Dynamics Modeling Lab at the University of Alabama,
builds flood extent and depth maps with NOAA's Height Above Nearest Drainage
(HAND) method. This app wraps it as a hosted service:

1. Pick an area (a HUC8 watershed) on a map.
2. Choose a streamflow source (NWM, USGS gauges, GEOGLOWS) and a date or event.
3. Start the run and watch its progress.
4. View the flood extent and depth on the map, and download the results.

The terrain processing for an area is built once and shared, so later runs on
the same area only fetch streamflow and generate the map.

## Status

Start of Phase 1. A clickable front-end demo runs in `reactapp/`, on its own
or as a Tethys app (`tethys install -d`, then `/apps/fimbox-gui/`). Its back
end is simulated in the browser, so its flood maps and flows are made up. The
Tethys API and FIMbox workers are not built yet.

Try the demo (Node.js 20 or later):

```bash
cd reactapp
npm install
npm run dev     # http://localhost:5173
```

See the [design plan](docs/design-plan.md) for the user experience,
architecture, phases and open decisions, and the
[developer's guide](docs/developer-guide.md) for setup, status, architecture,
next steps and the reasons behind each decision. Picking the project up?
Start with [where things stand](docs/where-things-stand.md): one page on the
open pull requests, setup and next steps.

## Architecture (planned)

Hosted on the **CIROH Tethys portal**, alongside
[FIMeval GUI](https://github.com/Aquaveo/tethysapp-fimeval-gui) and
[FIMsim GUI](https://github.com/Aquaveo/tethysapp-fimsim-gui).

- **Tethys Platform 4** (Django) back end: accounts (including HydroShare
  sign-in), the API, PostGIS storage, and GeoServer for publishing results as
  map layers.
- **React front end**, using the Tethys Next.js scaffold.
- **FIMbox runs in separate worker containers**, never inside the portal.

## Data

Geospatial files (GeoTIFF, GeoPackage, shapefiles, NetCDF and others) are never
committed. FIMbox inputs and results are large and live in object storage; see
`.gitignore`.

## License

[GPL-3.0](LICENSE), the same license as FIMbox.
