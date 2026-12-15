"""FIMbox GUI: the Tethys app definition.

For now the app only serves the React front end (reactapp/), whose back end is
still simulated in the browser. Phase 1 adds app settings here for the PostGIS
database, GeoServer, the Dask scheduler and object storage, as FIMsim GUI does
(developer guide §7.3 and §8.3).
"""
from tethys_sdk.base import TethysAppBase


class App(TethysAppBase):
    """FIMbox GUI Tethys app."""

    name = 'FIMbox GUI'
    package = 'fimbox_gui'  # Don't change: it names the package, statics and templates.
    # Must match the React router's basename (reactapp/src/router.tsx); a test
    # in tests/test_app_wiring.py checks this.
    root_url = 'fimbox-gui'
    index = 'home'
    # Every sub-path (/apps/fimbox-gui/new, /runs/41, ...) returns the React app,
    # which does its own routing.
    catch_all = 'home'

    icon = f'{package}/images/fimbox-icon.svg'
    description = (
        'Make HAND flood inundation maps with FIMbox from the browser: pick a '
        'watershed, a flow source and a date, then view and download the flood '
        'extent and depth.'
    )
    color = '#1266a3'
    tags = 'FIM, Flood Mapping, Flood Inundation Mapping, HAND, FIMbox, Hydrology, GIS'
    enable_feedback = False
    feedback_emails = []
