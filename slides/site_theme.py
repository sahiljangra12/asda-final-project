"""Light or dark look for the pictures recorded from the email site.

The site is dark. For a light deck its stylesheet and two scripts are re-coloured on the fly while recording:
nothing on the site itself changes. Choose with the environment variable DECK_THEME=light (default) or dark;
slides/build_slides.js reads the same variable.
"""
import os
import re

THEME = os.environ.get("DECK_THEME", "light")

# the site's colour tokens, light version (the same values are in build_slides.js)
LIGHT = {"bg": "#ffffff", "panel": "#f5f6f8", "panel2": "#eceef2", "line": "#d9dce3", "line2": "#b4b9c4",
         "ink": "#14161a", "ink2": "#4a4f5a", "ink3": "#7a808c",
         "men": "#1f6fd0", "women": "#d9601a", "ctrl": "#8a8f99", "ok": "#0b7f50", "bad": "#d03a3a", "gold": "#b07a00"}


def _swap_black_white(text):
    """Black becomes white and white becomes black (rings round dots, text on filled buttons, shades)."""
    text = re.sub(r"#000\b", "\0W", text)
    text = re.sub(r"#fff\b", "#000", text)
    text = text.replace("\0W", "#fff")
    return re.sub(r"rgba\(\s*0\s*,\s*0\s*,\s*0\s*,", "rgba(255, 255, 255,", text)


def recolour_css(text):
    text = _swap_black_white(text)
    for name, value in LIGHT.items():
        text = re.sub(rf"(--{name}:\s*)#[0-9a-fA-F]+", rf"\g<1>{value}", text, count=1)
    return text.replace("#050607", LIGHT["panel"]).replace("#10131a", LIGHT["panel2"]).replace("#7fb6ff", LIGHT["men"])


def recolour_js(text):
    return _swap_black_white(text).replace("#2a2d35", LIGHT["line"])


async def apply(target):
    """Call on a Playwright browser context or page before it loads the site."""
    if THEME != "light":
        return

    async def handle(route):
        response = await route.fetch()
        body = await response.text()
        is_css = route.request.url.split("?")[0].endswith(".css")
        await route.fulfill(response=response, body=recolour_css(body) if is_css else recolour_js(body))

    await target.route(re.compile(r"/assets/(css/site\.css|js/(app|anim)\.js)"), handle)
