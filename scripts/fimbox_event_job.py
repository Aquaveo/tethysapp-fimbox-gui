"""One real FIMbox event run, started by the app (tethysapp/fimbox_gui/real_runs.py).

Runs in the FIMbox env, never the portal's:

    python scripts/fimbox_event_job.py <run_dir>

<run_dir>/request.json says which built area to use and the streamflow window.
The job copies the built area into the run folder, then runs the event stages
with scripts/run_fimbox_benchmark.py (streamflow, then fim) and exports the
result with scripts/export_real_run.py into <run_dir>/bundle/. After every
step it rewrites <run_dir>/status.json, which the app polls:

    {"state": "running" | "succeeded" | "failed",
     "stages": {"streamflow": {"state", "startedAt", "endedAt"}, "floodmap": {...}},
     "error": "<message when failed>"}

Times are milliseconds since the epoch, like the front end's.
"""
import importlib.util
import json
import subprocess
import sys
import time
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent
REPO = SCRIPTS.parent


def _load_real_runs():
    """Load real_runs.py by path: importing the tethysapp package needs Tethys."""
    path = REPO / "tethysapp" / "fimbox_gui" / "real_runs.py"
    spec = importlib.util.spec_from_file_location("real_runs", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def now_ms():
    return int(time.time() * 1000)


def last_error(output):
    """The most useful line of a failed step's output."""
    lines = [line.strip() for line in output.splitlines() if line.strip()]
    for line in reversed(lines):
        if line.startswith("STAGE-RESULT") and "failed" in line:
            try:
                return json.loads(line.split(" ", 1)[1]).get("status", line)
            except (json.JSONDecodeError, IndexError, AttributeError):
                return line
    for line in reversed(lines):
        if "Error" in line or "error" in line:
            return line
    return lines[-1] if lines else "no output"


def write_status(run_dir, status):
    """Atomic status.json write (same as real_runs.write_status, no import needed)."""
    tmp = Path(run_dir) / "status.json.tmp"
    tmp.write_text(json.dumps(status))
    tmp.replace(Path(run_dir) / "status.json")


def main(run_dir, runner=subprocess.run):
    """Run the job; any failure, setup included, ends in a final 'failed' status."""
    run_dir = Path(run_dir)
    stages = {}
    status = {"state": "running", "stages": stages}

    def save():
        write_status(run_dir, status)

    try:
        _run(run_dir, stages, save, runner)
        status["state"] = "succeeded"
    except Exception as exc:  # any failure ends the run with a message the user sees
        status.update(state="failed", error=str(exc) or type(exc).__name__)
        for stage in stages.values():
            if stage.get("state") == "running":
                stage.update(state="failed", endedAt=now_ms())
    save()
    return 0 if status["state"] == "succeeded" else 1


def _run(run_dir, stages, save, runner):
    rr = _load_real_runs()
    req = json.loads((run_dir / "request.json").read_text())
    aoi = run_dir / req["aoi_name"]

    def begin(key):
        stages[key] = {"state": "running", "startedAt": now_ms()}
        save()

    def end(key):
        stages[key].update(state="done", endedAt=now_ms())
        save()

    def run(key, cmd):
        proc = runner(cmd, capture_output=True, text=True, cwd=str(REPO))
        with open(run_dir / "job.log", "a") as log:
            log.write(f"\n=== {key}: {' '.join(cmd)}\n{proc.stdout}{proc.stderr}")
        if proc.returncode != 0:
            raise RuntimeError(last_error(proc.stdout + proc.stderr))

    bench = [sys.executable, str(SCRIPTS / "run_fimbox_benchmark.py")]
    common = ["--out-dir", str(run_dir), "--nwm-ids", *map(str, req["nwm_ids"]),
              "--start", req["start"], "--end", req["end"]]
    save()
    rr.copy_built_area(req["base_aoi"], aoi)
    begin("streamflow")
    run("streamflow", [*bench, "streamflow", *common])
    end("streamflow")
    begin("floodmap")
    run("floodmap", [*bench, "fim", *common])
    run("floodmap", [  # the picture and files the app shows
        sys.executable, str(SCRIPTS / "export_real_run.py"), str(aoi),
        "--name", req["name"], "--state", req["state"], "--huc8", req["huc8"],
        "--out", str(run_dir / "bundle")])
    end("floodmap")


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
