"""Real event runs (tethysapp/fimbox_gui/real_runs.py): validation, ownership,
the file whitelist and what a launch writes. FIMbox never runs here: the launch
is a recording stand-in, and the "built area" is an empty folder tree.
Loaded by path so the test needs neither Tethys nor FIMbox, as in CI.
"""
import importlib.util
import json
import os
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location(
    "real_runs", ROOT / "tethysapp" / "fimbox_gui" / "real_runs.py")
rr = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(rr)

NEUSE = "03020202"


@pytest.fixture
def runs(tmp_path, monkeypatch):
    """A runs folder with the Neuse area 'built', and a FIMbox python that exists."""
    (tmp_path / "nwm_11239459and2more" / "watershed-data" / "branches").mkdir(parents=True)
    python = tmp_path / "python"
    python.touch()
    monkeypatch.setenv("FIMBOX_RUNS_DIR", str(tmp_path))
    monkeypatch.setenv("FIMBOX_PYTHON", str(python))
    return tmp_path


class Launch:
    """Records the command instead of starting FIMbox."""

    def __init__(self):
        self.calls = []

    def __call__(self, cmd, **kwargs):
        self.calls.append((cmd, kwargs))


def test_window_is_three_days_either_side():
    assert rr.event_window("2016-10-09T12:00") == ("2016-10-06", "2016-10-12")


def test_window_is_clipped_to_the_retrospective():
    assert rr.event_window("1979-02-02T00:00")[0] == "1979-02-01"


@pytest.mark.parametrize("when", ["2024-05-01T00:00", "1970-01-01", "yesterday", ""])
def test_dates_outside_the_retrospective_are_refused(when):
    with pytest.raises(rr.RealRunError) as err:
        rr.event_window(when)
    assert err.value.status == 400


def test_start_writes_the_request_and_launches_in_the_fimbox_env(runs):
    launch = Launch()
    run_id = rr.start_run(NEUSE, "2016-10-09T12:00", "ana", launch=launch)

    run_dir = runs / "app-runs" / run_id
    request = json.loads((run_dir / "request.json").read_text())
    assert request["username"] == "ana"
    assert (request["start"], request["end"]) == ("2016-10-06", "2016-10-12")
    assert json.loads((run_dir / "status.json").read_text())["state"] == "queued"
    (cmd, kwargs), = launch.calls
    assert cmd == [str(runs / "python"), str(rr.JOB_SCRIPT), str(run_dir)]
    assert kwargs["start_new_session"] is True
    assert kwargs["env"]["TZ"] == "UTC"  # FIMbox's log times, read as UTC by the app


def test_only_built_areas_can_run(runs):
    with pytest.raises(rr.RealRunError) as err:
        rr.start_run("12100201", "2016-10-09T12:00", "ana", launch=Launch())
    assert err.value.status == 400


def test_a_missing_fimbox_env_is_reported(runs, monkeypatch):
    monkeypatch.setenv("FIMBOX_PYTHON", str(runs / "nope"))
    with pytest.raises(rr.RealRunError) as err:
        rr.start_run(NEUSE, "2016-10-09T12:00", "ana", launch=Launch())
    assert err.value.status == 503


def test_status_includes_the_window_and_fimbox_log_tail(runs):
    run_id = rr.start_run(NEUSE, "2016-10-09T12:00", "ana", launch=Launch())
    aoi = runs / "app-runs" / run_id / "nwm_11239459and2more"
    aoi.mkdir()
    lines = [f"12:00:{i:02d} [INFO] line {i}\n" for i in range(20)]
    (aoi / "processing.log").write_text("".join(lines))

    status = rr.run_status(run_id, "ana")
    assert status["state"] == "queued"
    assert status["window"] == {"start": "2016-10-06", "end": "2016-10-12"}
    assert len(status["log"]) == 12 and status["log"][-1].endswith("line 19")


def test_other_users_runs_look_missing(runs):
    run_id = rr.start_run(NEUSE, "2016-10-09T12:00", "ana", launch=Launch())
    with pytest.raises(rr.RealRunError) as err:
        rr.run_status(run_id, "ben")
    assert err.value.status == 404


@pytest.mark.parametrize("run_id", ["../../etc", "ABCDEF123456", "123"])
def test_malformed_run_ids_are_refused(runs, run_id):
    with pytest.raises(rr.RealRunError):
        rr.run_status(run_id, "ana")


@pytest.mark.parametrize("name", ["request.json", "../request.json", "job.log"])
def test_only_exported_files_are_served(runs, name):
    run_id = rr.start_run(NEUSE, "2016-10-09T12:00", "ana", launch=Launch())
    with pytest.raises(rr.RealRunError) as err:
        rr.run_file(run_id, name, "ana")
    assert err.value.status == 404


def test_finished_files_are_served(runs):
    run_id = rr.start_run(NEUSE, "2016-10-09T12:00", "ana", launch=Launch())
    bundle = runs / "app-runs" / run_id / "bundle"
    bundle.mkdir()
    (bundle / "run.json").write_text("{}")
    assert rr.run_file(run_id, "run.json", "ana") == bundle / "run.json"


def test_copy_leaves_out_the_writer_lock(tmp_path):
    base = tmp_path / "base"
    (base / "watershed-data").mkdir(parents=True)
    (base / "watershed-data" / "dem.tif").write_bytes(b"x")
    (base / "watershed-data" / ".fimbox-writer.lock").touch()
    rr.copy_built_area(base, tmp_path / "run")
    copied = {p.name for p in (tmp_path / "run" / "watershed-data").iterdir()}
    assert copied == {"dem.tif"}


def test_too_many_active_runs_are_refused(runs):
    rr.start_run(NEUSE, "2016-10-09T12:00", "ana", launch=Launch())  # no pid: stays queued
    with pytest.raises(rr.RealRunError) as err:
        rr.start_run(NEUSE, "2016-10-09T12:00", "ana", launch=Launch())
    assert err.value.status == 429
    rr.start_run(NEUSE, "2016-10-09T12:00", "ben", launch=Launch())  # other users unaffected


class DeadJob:
    """A launch whose process is already gone (pid 2**22 + 1 doesn't exist)."""

    pid = 2 ** 22 + 1

    def __call__(self, cmd, **kwargs):
        return self

    def poll(self):
        return 1


def test_a_job_that_died_without_a_final_status_is_failed(runs):
    run_id = rr.start_run(NEUSE, "2016-10-09T12:00", "ana", launch=DeadJob())
    status = rr.run_status(run_id, "ana")
    assert status["state"] == "failed"
    assert "stopped unexpectedly" in status["error"]
    # ...and it no longer counts against the user's active runs.
    rr.start_run(NEUSE, "2016-10-09T12:00", "ana", launch=Launch())


# ── scripts/fimbox_event_job.py ──────────────────────────────────────────────

_job_spec = importlib.util.spec_from_file_location(
    "fimbox_event_job", ROOT / "scripts" / "fimbox_event_job.py")
job = importlib.util.module_from_spec(_job_spec)
_job_spec.loader.exec_module(job)


def job_dir(runs):
    run_id = rr.start_run(NEUSE, "2016-10-09T12:00", "ana", launch=Launch())
    return runs / "app-runs" / run_id


def runner(fail_on=None, output=""):
    """Stand-in for subprocess.run: fails the command containing `fail_on`."""
    def run(cmd, **kwargs):
        failed = fail_on is not None and fail_on in cmd
        return subprocess.CompletedProcess(cmd, 1 if failed else 0, output if failed else "", "")
    return run


def test_job_success_marks_both_stages_done(runs):
    run_dir = job_dir(runs)
    assert job.main(run_dir, runner=runner()) == 0
    status = json.loads((run_dir / "status.json").read_text())
    assert status["state"] == "succeeded"
    assert {k: v["state"] for k, v in status["stages"].items()} == {
        "streamflow": "done", "floodmap": "done"}


def test_job_failure_reports_fimbox_stage_error(runs):
    run_dir = job_dir(runs)
    out = 'STAGE-RESULT {"stage": "streamflow", "status": "failed: HTTP 503"}\n'
    assert job.main(run_dir, runner=runner(fail_on="streamflow", output=out)) == 1
    status = json.loads((run_dir / "status.json").read_text())
    assert status["state"] == "failed"
    assert status["error"] == "failed: HTTP 503"
    assert status["stages"]["streamflow"]["state"] == "failed"
    assert "floodmap" not in status["stages"]


def test_job_setup_failure_still_ends_failed(runs):
    run_dir = job_dir(runs)
    (run_dir / "request.json").write_text("not json")
    assert job.main(run_dir, runner=runner()) == 1
    assert json.loads((run_dir / "status.json").read_text())["state"] == "failed"


def test_last_error_survives_a_malformed_stage_line():
    assert job.last_error("STAGE-RESULT {broken failed") == "STAGE-RESULT {broken failed"


def test_a_launch_that_fails_is_marked_failed_and_frees_the_user(runs):
    def broken(cmd, **kwargs):
        raise PermissionError("not executable")

    with pytest.raises(rr.RealRunError) as err:
        rr.start_run(NEUSE, "2016-10-09T12:00", "ana", launch=broken)
    assert err.value.status == 503
    (run_dir,) = (runs / "app-runs").iterdir()
    assert json.loads((run_dir / "status.json").read_text())["state"] == "failed"
    rr.start_run(NEUSE, "2016-10-09T12:00", "ana", launch=Launch())  # not locked out


def test_an_old_run_without_a_pid_is_failed_and_frees_the_user(runs):
    run_id = rr.start_run(NEUSE, "2016-10-09T12:00", "ana", launch=Launch())  # no pid
    request = runs / "app-runs" / run_id / "request.json"
    an_hour_ago = request.stat().st_mtime - 3600
    os.utime(request, (an_hour_ago, an_hour_ago))
    status = rr.run_status(run_id, "ana")
    assert status["state"] == "failed"
    assert "30 minutes" in status["error"]
    rr.start_run(NEUSE, "2016-10-09T12:00", "ana", launch=Launch())  # not locked out
