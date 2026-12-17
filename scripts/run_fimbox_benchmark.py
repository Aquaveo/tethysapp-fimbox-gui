"""Run FIMbox stage by stage on one area and record time, memory and disk.

This is the Phase 0 benchmark driver (docs/phase0-benchmark.md). It runs in a
separate FIMbox environment, never in the Tethys env, and the app never
imports it.

Usage (in the FIMbox env):

    FIMBOX_ROOT=~/src/fimbox python scripts/run_fimbox_benchmark.py \\
        inputs branches hand calibrate streamflow fim

Stages run in the order given. Each one appends a JSON line to
<out_dir>/timings.jsonl and prints a ``STAGE-RESULT {...}`` line. The run stops
at the first failed stage, so you can fix the cause and rerun from there.

Peak memory is the larger of this process's and the largest child process's
max RSS (Dask workers are child processes). Disk is ``du -sh`` of the AOI
folder after the stage.

Outputs are geospatial data: keep --out-dir outside every git repo.
"""
import argparse
import json
import os
import resource
import subprocess
import sys
import time
from pathlib import Path

# The FIMbox authors' small test area: 3 NWM reaches (9 after staging), one
# level path, so FIMbox builds branch zero only. Runs in a few minutes.
DEFAULT_NWM_IDS = [11239459, 11239689, 11235965]
IDENT = "nwm"  # FIMbox's default filename prefix for staged sources


def _opt(path):
    """Return path if the file exists, else None (optional FIMbox inputs)."""
    return path if path.exists() else None


class Benchmark:
    def __init__(self, args):
        # Only available in the FIMbox env.
        import fimbox
        from fimbox.preprocessing.aoi_from_ids import group_label

        self.fimbox = fimbox
        self.args = args
        self.out = args.out_dir
        # FIMbox names the AOI folder itself; ask it rather than guess.
        self.aoi = self.out / group_label(args.nwm_ids)
        self.ws = self.aoi / "watershed-data"

    def inputs(self):
        self.fimbox.getAllInputData(nwm_ids=self.args.nwm_ids, out_dir=self.out).run()

    def branches(self):
        self.fimbox.BranchDerivation(
            out_dir=self.ws, branch_id_attribute="levpa_id", reach_id_attribute="ID",
            branch_buffer_distance_meters=7000.0,
        ).run()

    def hand(self):
        ws = self.ws
        headwaters = ws / f"{IDENT}_headwater_points_subset.gpkg"
        if not headwaters.exists():
            headwaters = ws / f"{IDENT}_headwaters.gpkg"
        cfg = self.fimbox.AOIProcessingConfig(
            aoi_dir=ws,
            branch_list_path=ws / "branch_ids.lst",
            dem_path=ws / "dem.tif",
            streams_gpkg=ws / f"{IDENT}_subset_streams.gpkg",
            boundary_gpkg=ws / "wbd_buffered.gpkg",
            bridge_elev_diff_path=_opt(ws / "bridge_elev_diff.tif"),
            levee_gpkg_path=_opt(ws / "3d_nld_subset_levees_burned.gpkg"),
            headwaters_gpkg=_opt(headwaters),
            levelpaths_extended_gpkg=_opt(
                ws / f"{IDENT}_subset_streams_levelPaths_extended.gpkg"),
            n_workers=self.args.workers,
            keep_failed_branches=True,
            delete_deny_list=True,
        )
        result = self.fimbox.calculate_allbranches(
            cfg,
            run_branch_zero=True,
            delete_deny_list=True,
            deny_unit_list=self.args.fimbox_root / "config" / "deny_unit.lst",
            branch_ids_csv=ws / "branch_ids.csv",
        )
        for r in result.branch_results:
            print(f"branch {r.branch_id}: {r.status}")

    def calibrate(self):
        self.fimbox.run_calibration(self.aoi)

    def streamflow(self):
        self.fimbox.extract_feature_ids(self.aoi)
        self.fimbox.getNWMretrospective(
            self.aoi, start=self.args.start, end=self.args.end, sortby="maximum")

    def fim(self):
        gen = self.fimbox.generateFIM(self.aoi, n_workers=self.args.workers, depth=True)
        for r in gen.from_discharge_inputs():
            print(f"extent={r.extent_path} depth={r.depth_path}")

    def run_stage(self, name):
        """Run one stage, record its numbers, and return True if it succeeded."""
        t0 = time.time()
        status = "ok"
        try:
            getattr(self, name)()
        except Exception as exc:  # recorded in timings.jsonl, then the run stops
            status = f"failed: {exc!r}"
        seconds = time.time() - t0
        peak_kb = max(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
                      resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss)
        disk = "-"
        if self.aoi.exists():
            du = subprocess.run(["du", "-sh", str(self.aoi)], capture_output=True, text=True)
            disk = du.stdout.split("\t")[0]
        record = dict(stage=name, status=status, seconds=round(seconds, 1),
                      peak_rss_mb=round(peak_kb / 1024), aoi_disk=disk)
        print("STAGE-RESULT", json.dumps(record), flush=True)
        with open(self.out / "timings.jsonl", "a") as f:
            f.write(json.dumps(record) + "\n")
        return status == "ok"


STAGES = ["inputs", "branches", "hand", "calibrate", "streamflow", "fim"]


def parse_args(argv=None):
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("stages", nargs="+", choices=STAGES, help="stages to run, in order")
    p.add_argument("--out-dir", type=Path, default=Path.home() / "fimbox-runs",
                   help="root output folder, outside git (default: ~/fimbox-runs)")
    p.add_argument("--nwm-ids", type=int, nargs="+", default=DEFAULT_NWM_IDS,
                   help="NWM reach ids that define the area (default: FIMbox's test area)")
    p.add_argument("--start", default="2019-01-01", help="streamflow window start")
    p.add_argument("--end", default="2019-12-31", help="streamflow window end")
    p.add_argument("--workers", type=int, default=4, help="FIMbox n_workers")
    p.add_argument("--fimbox-root", type=Path, default=os.environ.get("FIMBOX_ROOT"),
                   help="FIMbox clone, for config/deny_unit.lst (or set FIMBOX_ROOT)")
    args = p.parse_args(argv)
    if "hand" in args.stages and args.fimbox_root is None:
        p.error("the hand stage needs --fimbox-root or FIMBOX_ROOT")
    if args.fimbox_root is not None:
        args.fimbox_root = Path(args.fimbox_root).expanduser()
    args.out_dir = args.out_dir.expanduser()
    return args


def main(argv=None):
    args = parse_args(argv)
    args.out_dir.mkdir(parents=True, exist_ok=True)
    bench = Benchmark(args)
    for name in args.stages:
        if not bench.run_stage(name):
            return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
