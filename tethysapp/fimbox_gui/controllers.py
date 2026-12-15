"""FIMbox GUI controllers.

Only the page that serves the React app for now. Phase 1 adds the JSON API the
front end's FimboxApi calls (developer guide §7.3).
"""
from django.views.decorators.cache import never_cache
from tethys_sdk.routing import controller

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
