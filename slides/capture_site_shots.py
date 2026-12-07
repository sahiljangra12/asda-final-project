"""Still pictures of the email site for the deck (slides/shots/*.png).
Needs the email site served locally on port 8765. DECK_THEME=light (default) or dark: see site_theme.py."""
import asyncio
from pathlib import Path
from PIL import Image
from playwright.async_api import async_playwright
import site_theme
OUT = Path(__file__).parent / "shots"; OUT.mkdir(exist_ok=True)
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        pg = await b.new_page(viewport={"width": 1600, "height": 900}, device_scale_factor=1.5)
        await site_theme.apply(pg)
        await pg.goto("http://localhost:8765/index.html"); await pg.wait_for_timeout(6500)
        await pg.evaluate("for (const s of ['.nav', '.hero-in', '.hero-legend', '.hero-shade', '.rail']) { const e = document.querySelector(s); if (e) e.style.visibility = 'hidden'; }")
        await pg.wait_for_timeout(400); await pg.screenshot(path=str(OUT / "hero.png"), clip={"x": 0, "y": 0, "width": 1600, "height": 900})
        await b.close()
        b = await pw.chromium.launch()
        pg = await b.new_page(viewport={"width": 1280, "height": 900}, device_scale_factor=2)
        await site_theme.apply(pg)
        await pg.goto("http://localhost:8765/index.html"); await pg.wait_for_timeout(2500)
        await pg.evaluate("document.querySelectorAll('.rv').forEach(e => e.classList.add('in')); document.querySelector('.nav').style.display = 'none'; document.querySelectorAll('details.more').forEach(d => d.open = true)")
        await pg.wait_for_timeout(1500)
        await pg.evaluate("document.getElementById('grpCh').parentElement.style.width = '700px'"); await pg.wait_for_timeout(600)
        for name, sel in [("head", "#headTable"), ("ci", "#ciCh"), ("groups", "#grpCh"), ("bell", "#bellCh")]:
            el = pg.locator(sel); await el.evaluate("e => e.scrollIntoView({block: 'center', behavior: 'instant'})"); await pg.wait_for_timeout(700)
            await el.screenshot(path=str(OUT / f"{name}.png")); print(name, "ok")
        await b.close()
    # the data slide shows the header and the first rows only
    im = Image.open(OUT / "head.png"); im.crop((0, 0, im.width, 398)).save(OUT / "head_top.png")
asyncio.run(main())
