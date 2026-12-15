"""The Tethys app, the React router and the Vite build must agree on URLs.

If root_url and the router's basename drift apart, every page but the first
404s inside the React app; if the Vite base and the app package drift apart,
the bundle's assets 404. Read as text (ast and regex) so the test runs without
Tethys installed, as in CI.
"""
import ast
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP_PY = ROOT / 'tethysapp' / 'fimbox_gui' / 'app.py'


def app_attrs() -> dict:
    tree = ast.parse(APP_PY.read_text())
    cls = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == 'App')
    attrs = {}
    for node in cls.body:
        if isinstance(node, ast.Assign) and isinstance(node.value, ast.Constant):
            for target in node.targets:
                attrs[target.id] = node.value.value
    return attrs


def test_router_basename_matches_root_url():
    router = (ROOT / 'reactapp' / 'src' / 'router.tsx').read_text()
    basename = re.search(r"PROD \? '([^']+)'", router).group(1)
    assert basename == f"/apps/{app_attrs()['root_url']}"


def test_vite_serves_the_bundle_from_the_app_statics():
    vite = (ROOT / 'reactapp' / 'vite.config.ts').read_text()
    prefix = re.search(r"STATIC_PREFIX = '([^']+)'", vite).group(1)
    assert prefix == f"/static/{app_attrs()['package']}/"
    out_dir = re.search(r"PUBLIC_DIR = path\.resolve\(DIRNAME, '([^']+)'\)", vite).group(1)
    assert out_dir == f"../tethysapp/{app_attrs()['package']}/public"


def test_install_yml_names_the_package():
    install = (ROOT / 'install.yml').read_text()
    assert re.search(r'^name: (\S+)$', install, re.M).group(1) == app_attrs()['package']


def test_every_route_falls_back_to_the_react_app():
    attrs = app_attrs()
    assert attrs['index'] == attrs['catch_all'] == 'home'
