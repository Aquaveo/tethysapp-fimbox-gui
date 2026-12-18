# Where things stand (December 2026)

This is a one-page summary for whoever picks the project up next. The full
story is in the [developer's guide](developer-guide.md).

**In short:**
- A clickable front-end demo runs as a Tethys app.
- FIMbox has run end to end on a small part of the Neuse basin (North Carolina).
- On that area, a run started from the New run wizard really runs FIMbox: you
  pick a date and get a real flood map in about 30 seconds.
- Everything else, including other areas, flow sources and builds, is still
  simulated.

## 1. Merging the open pull requests

There are four open PRs. They are **stacked**: each one is based on the one
before it, so merge them in this order.

| Order | PR | What it adds | Check after merging |
|---|---|---|---|
| 1 | #1 | Developer's guide, design docs, the clickable front-end demo | `npm --prefix reactapp test` passes |
| 2 | #2 | The Tethys app package and CI | CI is green on `main`; the app loads at `/apps/fimbox-gui/` after `tethys install -d` |
| 3 | #3 | One real FIMbox run shown in the demo (run #42), the Phase 0 benchmark | CI is green; without a local `real-run/` folder the demo looks the same as before |
| 4 | #4 | Real event runs from the wizard on the Neuse area | CI is green; see §2 to try it |

How to merge each one:

1. **Use "Create a merge commit"**, not squash or rebase. Squash and rebase
   create new commits, so the next PR in the stack would show the earlier
   PR's changes again and may conflict.
2. **Then change the next PR's base to `main`.** On GitHub, use Edit next to
   the PR title. The repo doesn't delete branches on merge, so GitHub won't
   retarget it for you.
3. Wait for CI on the retargeted PR before merging it.

Each PR description lists what was tested.

## 2. Picking it up

1. Do the setup in [guide §5](developer-guide.md#5-setting-up-a-development-environment):
   - the demo front end (§5.1);
   - Tethys (§5.3);
   - FIMbox in its **own** conda env, never the `tethys` env (§5.4 and
     [phase0-benchmark.md §1](phase0-benchmark.md#1-setup)). A plain
     `pip install fimbox` fails today; the working recipe is there.
2. Build the Neuse area once. Run the §5.4 command in the `fimbox` env (about
   3 minutes). It writes `~/fimbox-runs/nwm_11239459and2more/`, which stays
   outside git.
3. Start Tethys (`tethys manage start`), then open `/apps/fimbox-gui/`.
4. Click **New run**, choose **Neuse River near Goldsboro**, then **Hurricane
   Matthew (2016)**, then **Start**.

No secrets or API keys are needed. FIMbox reads public National Water Model
data anonymously. The app reads three optional environment variables, all
folder paths:

| Variable | Default | Used for |
|---|---|---|
| `FIMBOX_PYTHON` | `~/miniconda3/envs/fimbox/bin/python` | The Python that real runs start |
| `FIMBOX_RUNS_DIR` | `~/fimbox-runs` | Built areas and run folders |
| `FIMBOX_ROOT` | none | A FIMbox clone, used only by the benchmark script |

## 3. Open items

- **Decisions A–G** in [guide §2.3](developer-guide.md#23-open-decisions)
  are unanswered. Several of them block Phase 1, so getting answers comes
  first.
- **FIMbox install problems.** A fresh install of FIMbox 0.1.14 fails in
  three places: the `dataretrieval` 1.5 and `xarray` 2026.9 releases, and
  needing a C compiler for `gssapi`. An issue for the FIMbox authors was
  drafted but not posted; ask the project lead for it. Until those are fixed,
  install from FIMbox's `uv.lock`.
- **Real runs use a stand-in.** `real_runs.py` and `fimbox_event_job.py` are
  a local stand-in for the planned worker containers
  ([guide §7.3](developer-guide.md#73-the-planned-back-end)). Keep the
  endpoint shapes if useful, but replace the rest. Don't deploy it to a
  shared portal as it is.
- **Max depth misleads.** A few cells in pits drive the number. For
  Hurricane Matthew the max is 18 m, while the median flooded depth is 0.6 m.
  Consider showing the median next to the max.
- **Next step:** Phase 1 step 3, models and the HUC8 catalog
  ([guide §8.3](developer-guide.md#83-phase-1-in-build-order)).
