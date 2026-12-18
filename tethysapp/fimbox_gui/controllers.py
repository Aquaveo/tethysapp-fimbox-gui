"""FIMbox GUI controllers.

The page that serves the React app, and a small JSON API for real event runs
on already-built areas (real_runs.py: a local stand-in for the planned
workers). The full Phase 1 API is in developer guide §7.3.
"""
import json

from django.http import FileResponse, JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import ensure_csrf_cookie
from tethys_sdk.routing import controller

from tethysapp.fimbox_gui import real_runs
from tethysapp.fimbox_gui.app import App


@controller(login_required=True)
@never_cache
def home(request):
    """Serve the built React app for the app root and every sub-path.

    Sign-in is required, as in FIMsim and FIMeval GUI: runs belong to a user,
    and quotas apply from day one (design plan §8). ``never_cache`` so that
    Back after signing out asks the server again instead of showing a cached
    page.
    """
    return App.render(request, 'index.html')


@controller(url='api/csrf', name='api_csrf')
@ensure_csrf_cookie
def api_csrf(request):
    """Set the CSRF cookie; the front end echoes it as X-CSRFToken on POSTs."""
    return JsonResponse({'ok': True})


def _error(exc):
    return JsonResponse({'error': str(exc)}, status=exc.status)


@controller(url='api/real-runs', name='api_real_runs')
@never_cache
def api_real_runs(request):
    """POST {huc8, datetime}: start a real event run; returns {id}."""
    if request.method != 'POST':
        return JsonResponse({'error': 'POST only'}, status=405)
    try:
        body = json.loads(request.body or b'{}')
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Body must be JSON'}, status=400)
    if not isinstance(body, dict):
        return JsonResponse({'error': 'Body must be a JSON object'}, status=400)
    try:
        run_id = real_runs.start_run(
            str(body.get('huc8', '')), body.get('datetime', ''), request.user.username)
    except real_runs.RealRunError as exc:
        return _error(exc)
    return JsonResponse({'id': run_id}, status=201)


@controller(url='api/real-runs/{run_id}', name='api_real_run')
@never_cache
def api_real_run(request, run_id):
    """GET: a run's stages, state, error and FIMbox log tail."""
    try:
        return JsonResponse(real_runs.run_status(run_id, request.user.username))
    except real_runs.RealRunError as exc:
        return _error(exc)


@controller(url='api/real-runs/{run_id}/files/{name}', name='api_real_run_file')
def api_real_run_file(request, run_id, name):
    """GET: one exported file of a finished run (run.json, depth.png, *.tif)."""
    try:
        path = real_runs.run_file(run_id, name, request.user.username)
    except real_runs.RealRunError as exc:
        return _error(exc)
    return FileResponse(open(path, 'rb'), as_attachment=name.endswith('.tif'), filename=name)
