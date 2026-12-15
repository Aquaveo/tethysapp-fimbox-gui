"""extract_fields picks FIMbox's user-tunable settings out of dataclass source."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from export_fimbox_settings import extract_fields  # noqa: E402

SOURCE = '''
from dataclasses import dataclass, field

@dataclass
class Example:
    aoi_dir: str
    out_path: str = None

    # --- tunables ---
    # Minimum water depth kept in the output.
    min_depth_m: float = 0.03
    drop_lakes: bool = True
    # tuning parameters
    stage_count: int = 84
    method: str = "dem"
    n_workers: int = 4
    keep_intermediates: bool = False
    _private: int = 1
    items: list = field(default_factory=list)
    skipped: float = 1.0
'''


def test_exports_literal_defaults_with_name_type_and_default():
    fields = extract_fields(SOURCE, 'Example', skip={'skipped'})
    assert [(f['name'], f['type'], f['default']) for f in fields] == [
        ('min_depth_m', 'float', 0.03),
        ('drop_lakes', 'bool', True),
        ('stage_count', 'int', 84),
        ('method', 'str', 'dem'),
    ]


def test_keeps_descriptive_comments_and_drops_section_headers():
    help_by_name = {f['name']: f['help'] for f in extract_fields(SOURCE, 'Example', skip=set())}
    assert help_by_name['min_depth_m'] == 'Minimum water depth kept in the output.'
    assert help_by_name['stage_count'] == ''


def test_unknown_class_raises():
    with pytest.raises(LookupError):
        extract_fields(SOURCE, 'Missing', skip=set())
