"""Light or dark look for the pictures recorded from the email site.

The site opens dark and has its own light mode. For a light deck the recordings switch that light mode on. Choose with the environment variable DECK_THEME=light (default) or dark;
slides/build_slides.js reads the same variable.
"""
import os
import re

THEME = os.environ.get("DECK_THEME", "light")

# the light colours (the same values are in build_slides.js and in the site's stylesheet)
LIGHT = {"bg": "#ffffff", "panel": "#f5f6f8", "panel2": "#eceef2", "line": "#d9dce3", "line2": "#b4b9c4",
         "ink": "#14161a", "ink2": "#4a4f5a", "ink3": "#7a808c",
         "men": "#1f6fd0", "women": "#d9601a", "ctrl": "#8a8f99", "ok": "#0b7f50", "bad": "#d03a3a", "gold": "#b07a00"}


async def apply(target):
    """Call on a Playwright browser context or page before it loads the site."""
    if THEME != "light":
        return
    # the site has its own light mode now (the Light / Dark button); switch it on before the page's scripts run
    await target.add_init_script("document.documentElement.dataset.theme = 'light';")
