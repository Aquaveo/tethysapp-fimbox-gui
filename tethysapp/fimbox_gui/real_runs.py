"""Real FIMbox event runs for the demo: a local stand-in for the planned workers.

DEMO SHORTCUT, NOT THE PHASE 1 DESIGN. The plan (docs/design-plan.md §6,
developer guide §4.4) runs FIMbox in separate worker containers fed by a job
queue. Until those exist, this module starts FIMbox as a detached process in
its own conda env on the portal machine. It never imports FIMbox: the portal
env stays FIMbox-free, as the plan requires.

Only areas that are already built (stages 1–4 done by hand, see guide §5.4)
can run, and only the event stages: Streamflow (NWM retrospective) and Flood
map. Each run copies the built area into its own folder, so runs never share
a writer.

No Tethys or Django imports here, so the logic is tested with plain pytest.
"""
import json
import os
import re
import shutil
import subprocess
import time
import uuid
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from pathlib import Path


@dataclass(frozen=True)
class RealArea:
    """A built FIMbox area the app can run events on."""
    huc8: str        # the key the front end uses (the HUC8 the area lies in)
    name: str
    state: str
    aoi_name: str    # FIMbox's folder name for the built area
    nwm_ids: tuple


REAL_AREAS = {
    "03020202": RealArea(
        huc8="03020202", name="Neuse River near Goldsboro", state="NC",
        aoi_name="nwm_11239459and2more", nwm_ids=(11239459, 11239689, 11235965)),
}

# NWM v3.0 retrospective: the front end's date limits for this source.
RETRO_FIRST = date(1979, 2, 1)
RETRO_LAST = date(2023, 1, 31)
WINDOW_DAYS = 3  # map the peak within ±3 days of the chosen time

FILES = {"run.json", "depth.png", "depth.tif", "extent.tif"}
FINAL = {"succeeded", "failed"}
# Stops a double click stacking jobs (the check and mkdir aren't atomic, so two
# requests racing across portal workers could both get through).
MAX_ACTIVE_PER_USER = 1
STALE_AFTER_S = 30 * 60  # real runs take ~30 s; anything this old has stopped
RUN_ID = re.compile(r"^[0-9a-f]{12}$")
REPO = Path(__file__).resolve().parents[2]
JOB_SCRIPT = REPO / "scripts" / "fimbox_event_job.py"


class RealRunError(Exception):
    """A request the app should refuse, with a message for the user."""

    def __init__(self, message, status=400):
        super().__init__(message, status)
        self.message = message
        self.status = status

    def __str__(self):
        return self.message


def runs_root():
    """Where built areas and app runs live (outside every git repo)."""
    return Path(os.environ.get("FIMBOX_RUNS_DIR", Path.home() / "fimbox-runs")).expanduser()


def fimbox_python():
    """The FIMbox env's interpreter (never the portal's)."""
    default = Path.home() / "miniconda3" / "envs" / "fimbox" / "bin" / "python"
    return Path(os.environ.get("FIMBOX_PYTHON", default)).expanduser()


def event_window(when):
    """The streamflow window for a chosen time: ±WINDOW_DAYS, inside the retrospective."""
    try:
        day = datetime.fromisoformat(str(when)).date()
    except ValueError:
        raise RealRunError(f"Not a date and time: {when!r}")
    if not RETRO_FIRST <= day <= RETRO_LAST:
        raise RealRunError(
            f"NWM Retrospective covers {RETRO_FIRST} to {RETRO_LAST}; {day} is outside it")
    start = max(day - timedelta(days=WINDOW_DAYS), RETRO_FIRST)
    end = min(day + timedelta(days=WINDOW_DAYS), RETRO_LAST)
    return start.isoformat(), end.isoformat()


def _run_dir(run_id):
    if not RUN_ID.fullmatch(str(run_id)):
        raise RealRunError("No such run", status=404)
    return runs_root() / "app-runs" / run_id


def _owned_run_dir(run_id, username):
    run_dir = _run_dir(run_id)
    try:
        request = json.loads((run_dir / "request.json").read_text())
    except FileNotFoundError:
        raise RealRunError("No such run", status=404)
    if request.get("username") != username:
        raise RealRunError("No such run", status=404)  # don't reveal other users' runs
    return run_dir


_children = []  # Popen objects, polled so finished jobs don't linger as zombies


def _reap():
    _children[:] = [p for p in _children if p.poll() is None]


def _alive(pid):
    """Is the job process still running? (Linux: a zombie counts as gone.)"""
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    try:
        state = Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()[0]
    except (OSError, IndexError):
        return True
    return state != "Z"


def _read_status(run_dir):
    try:
        return json.loads((run_dir / "status.json").read_text())
    except (FileNotFoundError, json.JSONDecodeError):
        return {"state": "queued", "stages": {}}


def _settle(run_dir, status):
    """A run whose job died, never started or hung is failed, not running forever."""
    if status.get("state") in FINAL:
        return status
    try:
        pid = int((run_dir / "job.pid").read_text())
    except (FileNotFoundError, ValueError):
        pid = None  # not launched yet, or the portal stopped before it wrote the pid
    try:
        stale = time.time() - (run_dir / "request.json").stat().st_mtime > STALE_AFTER_S
    except FileNotFoundError:
        stale = True
    if not stale and (pid is None or _alive(pid)):
        return status
    status = _read_status(run_dir)  # it may have finished in the meantime
    if status.get("state") not in FINAL:
        error = ("the FIMbox job didn't finish within 30 minutes (see job.log)" if stale
                 else "the FIMbox job stopped unexpectedly (see job.log)")
        status.update(state="failed", error=error)
        write_status(run_dir, status)
    return status


def _active_runs(username):
    root = runs_root() / "app-runs"
    count = 0
    for run_dir in root.iterdir() if root.is_dir() else ():
        try:
            if json.loads((run_dir / "request.json").read_text()).get("username") != username:
                continue
        except (FileNotFoundError, json.JSONDecodeError):
            continue
        if _settle(run_dir, _read_status(run_dir)).get("state") not in FINAL:
            count += 1
    return count


def start_run(huc8, when, username, launch=subprocess.Popen):
    """Validate, set up the run folder and start the job. Returns the run id."""
    area = REAL_AREAS.get(huc8)
    if area is None:
        raise RealRunError(f"Real runs aren't available for HUC8 {huc8} yet")
    start, end = event_window(when)
    base_aoi = runs_root() / area.aoi_name
    if not (base_aoi / "watershed-data" / "branches").is_dir():
        raise RealRunError(f"{area.name} isn't built on this machine (see guide §5.4)", status=409)
    python = fimbox_python()
    if not python.exists():
        raise RealRunError("The FIMbox environment isn't installed on this machine", status=503)
    _reap()
    if _active_runs(username) >= MAX_ACTIVE_PER_USER:
        raise RealRunError("You already have a real run going; wait for it to finish", status=429)

    run_id = uuid.uuid4().hex[:12]
    run_dir = _run_dir(run_id)
    run_dir.mkdir(parents=True)
    request = {
        "username": username, "huc8": huc8, "requested": str(when),
        "start": start, "end": end, "base_aoi": str(base_aoi),
        "aoi_name": area.aoi_name, "nwm_ids": list(area.nwm_ids),
        "name": area.name, "state": area.state,
    }
    (run_dir / "request.json").write_text(json.dumps(request, indent=2))
    write_status(run_dir, {"state": "queued", "stages": {}})
    # FIMbox stamps its log with local time; pin it to UTC so the front end can
    # place the lines (Django's own TZ would otherwise leak in, or not).
    env = {**os.environ, "TZ": "UTC"}
    try:
        with open(run_dir / "job.log", "wb") as log:
            proc = launch([str(python), str(JOB_SCRIPT), str(run_dir)], stdout=log, env=env,
                          stderr=subprocess.STDOUT, cwd=str(REPO), start_new_session=True)
    except OSError as exc:
        # Mark it failed, or it would count as an active run forever.
        write_status(run_dir, {"state": "failed", "stages": {},
                               "error": f"couldn't start FIMbox: {exc}"})
        raise RealRunError(f"Couldn't start FIMbox on this machine: {exc}", status=503)
    pid = getattr(proc, "pid", None)
    if pid is not None:
        (run_dir / "job.pid").write_text(str(pid))
        _children.append(proc)
    return run_id


def write_status(run_dir, status):
    """Write status.json atomically, so a reader never sees half a file."""
    tmp = Path(run_dir) / f"status.json.{uuid.uuid4().hex}.tmp"  # unique: writers may overlap
    tmp.write_text(json.dumps(status))
    tmp.replace(Path(run_dir) / "status.json")


def _log_tail(run_dir, aoi_name, lines=12):
    """The last lines of FIMbox's own processing.log, for the progress page."""
    log = run_dir / aoi_name / "processing.log"
    try:
        text = log.read_text(errors="replace").splitlines()
    except FileNotFoundError:
        return []
    return [line for line in text if line.strip()][-lines:]


def run_status(run_id, username):
    """status.json plus FIMbox's log tail; files are listed once the run is done."""
    run_dir = _owned_run_dir(run_id, username)
    request = json.loads((run_dir / "request.json").read_text())
    _reap()
    status = _settle(run_dir, _read_status(run_dir))
    status["id"] = run_id
    status["window"] = {"start": request["start"], "end": request["end"]}
    status["log"] = _log_tail(run_dir, request["aoi_name"])
    return status


def run_file(run_id, name, username):
    """Path of one exported file of a finished run (whitelisted names only)."""
    if name not in FILES:
        raise RealRunError("No such file", status=404)
    path = _owned_run_dir(run_id, username) / "bundle" / name
    if not path.is_file():
        raise RealRunError("No such file", status=404)
    return path


def copy_built_area(base_aoi, run_aoi):
    """Copy a built area for one run, leaving out any earlier event's outputs."""
    shutil.copytree(
        Path(base_aoi) / "watershed-data", Path(run_aoi) / "watershed-data",
        ignore=shutil.ignore_patterns(".fimbox-writer.lock"))
