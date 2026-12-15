"""Export FIMbox's user-tunable settings to JSON for the web app's Advanced panel.

Reads FIMbox's source with ``ast`` instead of importing it: the portal never
installs FIMbox (design plan §6.4, developer guide §4.4), and in production this
export runs when the worker image is built. Each exported field keeps FIMbox's
own name, type, default and the comment written above it.

Usage::

    python scripts/export_fimbox_settings.py ~/random/fimbox \
        reactapp/src/fimbox/settings.json
"""
from __future__ import annotations

import ast
import json
import subprocess
import sys
import tomllib
from pathlib import Path

# (stage, label, module path under src/fimbox, class, fields to leave out).
# Paths, worker plumbing and debug switches are never exported; see _exportable.
CLASSES = [
    ('terrain', 'Terrain: HAND and rating curves',
     'preprocessing/calculate_branch/create_hand.py', 'CreateHAND', {'aoi_code'}),
    ('terrain', 'Terrain: DEM conditioning',
     'preprocessing/calculate_branch/calculate_branchzero.py', 'BranchZero',
     {'stream_value', 'branch_zero_id'}),
    ('calibration', 'Calibration',
     'preprocessing/calibrate_ratingcurve/pipeline.py', 'CalibrationConfig',
     {'calibration_rerun', 'offline', 'aggregate_pre', 'aggregate_post', 'scan_logs',
      'skip_unimplemented', 'include_branch_zero', 'ai_toggle'}),
    ('floodmap', 'Flood map',
     'fimgeneration/pipeline.py', 'FimGenerator', {'cleanup_intermediates'}),
]

ALWAYS_SKIP = {'n_workers', 'use_dask', 'wbt_path', 'debug_outputs'}
TYPES = {bool: 'bool', int: 'int', float: 'float', str: 'str'}


def _comment_above(lines: list[str], lineno: int) -> str:
    """The comment lines directly above line ``lineno`` (1-based) that describe it.

    Section headers such as ``# --- step toggles ---`` or ``# tuning parameters``
    label a group of fields, not the first one, so they are dropped.
    """
    out: list[str] = []
    i = lineno - 2
    while i >= 0 and lines[i].strip().startswith('#'):
        out.append(lines[i].strip().lstrip('#').strip())
        i -= 1
    kept = [t for t in reversed(out) if not (t.startswith('--') or t.endswith('--'))]
    text = ' '.join(kept)
    if len(text.split()) <= 4 and not text.endswith('.'):
        return ''  # a short header such as "SRC / crosswalk parameters"
    return text


def _exportable(name: str, default: object) -> bool:
    if name.startswith('_') or name in ALWAYS_SKIP or name.startswith('keep_'):
        return False
    return type(default) in TYPES


def extract_fields(source: str, class_name: str, skip: set[str]) -> list[dict]:
    """User-tunable fields of a dataclass in ``source``, in declaration order.

    A field is exported when its default is a literal bool, int, float or str.
    Required fields and ``None`` defaults are inputs or paths, not settings.
    """
    tree = ast.parse(source)
    lines = source.splitlines()
    cls = next((n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == class_name), None)
    if cls is None:
        raise LookupError(f'class {class_name} not found')
    fields = []
    for node in cls.body:
        if not (isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name)):
            continue
        name = node.target.id
        if node.value is None or name in skip:
            continue
        try:
            default = ast.literal_eval(node.value)
        except ValueError:
            continue  # computed default such as field(default_factory=...)
        if not _exportable(name, default):
            continue
        fields.append({
            'name': name,
            'type': TYPES[type(default)],
            'default': default,
            'annotation': ast.unparse(node.annotation),
            'help': _comment_above(lines, node.lineno),
        })
    return fields


def _git_commit(repo: Path) -> str | None:
    try:
        out = subprocess.run(['git', '-C', str(repo), 'rev-parse', '--short', 'HEAD'],
                             capture_output=True, text=True, check=True)
    except (OSError, subprocess.CalledProcessError):
        return None
    return out.stdout.strip() or None


def export(fimbox_repo: Path) -> dict:
    src = fimbox_repo / 'src' / 'fimbox'
    version = tomllib.loads((fimbox_repo / 'pyproject.toml').read_text())['project']['version']
    groups = []
    for stage, label, module, class_name, skip in CLASSES:
        fields = extract_fields((src / module).read_text(), class_name, skip)
        groups.append({'stage': stage, 'label': label, 'class': class_name,
                       'module': f'fimbox/{module}', 'fields': fields})
    return {'fimboxVersion': version, 'fimboxCommit': _git_commit(fimbox_repo), 'groups': groups}


def main(argv: list[str]) -> int:
    if len(argv) != 3:
        print(__doc__, file=sys.stderr)
        return 2
    data = export(Path(argv[1]).expanduser())
    out = Path(argv[2])
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, indent=2) + '\n')
    n = sum(len(g['fields']) for g in data['groups'])
    print(f'Wrote {n} settings from FIMbox {data["fimboxVersion"]} to {out}')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
