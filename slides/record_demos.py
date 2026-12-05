"""Record short silent clips of the live demos (email.html) for the deck: slides/clips/*.mp4 plus a poster PNG each.
Needs the site served locally:  python -m http.server 8765   (and ffmpeg on PATH)."""
import asyncio, subprocess, time, shutil
from pathlib import Path
from playwright.async_api import async_playwright

OUT = Path(__file__).parent / "clips"; OUT.mkdir(exist_ok=True)
TMP = OUT / "_raw"
W, H = 1280, 800

async def record(pw, name, sel, actions, tail=1.0):
    if TMP.exists(): shutil.rmtree(TMP)
    b = await pw.chromium.launch()
    ctx = await b.new_context(viewport={"width": W, "height": H}, record_video_dir=str(TMP), record_video_size={"width": W, "height": H})
    pg = await ctx.new_page(); t0 = time.time()
    await pg.goto("http://localhost:8765/email.html", wait_until="load"); await pg.wait_for_timeout(2500)
    loc = pg.locator(sel).first
    await loc.evaluate("e => e.scrollIntoView({block: 'center', behavior: 'instant'})"); await pg.wait_for_timeout(900)
    box = await loc.bounding_box()
    start = time.time() - t0
    await actions(pg)
    await pg.wait_for_timeout(int(tail * 1000))
    dur = time.time() - t0 - start
    await ctx.close(); await b.close()
    raw = next(TMP.glob("*.webm"))
    x, y = max(0, int(box["x"]) // 2 * 2), max(0, int(box["y"]) // 2 * 2)
    w, h = min(W - x, int(box["width"])) // 2 * 2, min(H - y, int(box["height"])) // 2 * 2
    mp4 = OUT / f"{name}.mp4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{start:.2f}", "-t", f"{dur:.2f}", "-i", str(raw),
                    "-vf", f"crop={w}:{h}:{x}:{y},fps=20", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "26", "-movflags", "+faststart", "-an", str(mp4)], check=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-sseof", "-0.3", "-i", str(mp4), "-frames:v", "1", str(OUT / f"{name}.png")], check=True)
    # looping GIF for the deck: it plays by itself. The finished picture is shown first (so a still copy, e.g. the PDF, looks right)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-t", "0.8", "-i", str(OUT / f"{name}.png"), "-i", str(mp4), "-filter_complex",
                    "[0:v]fps=10,format=yuv420p[a];[1:v]fps=10,tpad=stop_mode=clone:stop_duration=2.5,format=yuv420p[b];[a][b]concat=n=2:v=1,split[x][y];"
                    "[x]palettegen=max_colors=96[p];[y][p]paletteuse=dither=bayer:bayer_scale=4", "-loop", "0", str(OUT / f"{name}.gif")], check=True)
    print(name, f"{dur:.1f}s", f"{w}x{h}", f"{mp4.stat().st_size/1024:.0f} KB")

async def main():
    async with async_playwright() as pw:
        async def a4(pg):
            for _ in range(5):
                await pg.evaluate("document.getElementById('aaRun').click()"); await pg.wait_for_timeout(1500)
        await record(pw, "s4_twenty_questions", "#s4 .split > div:nth-child(2)", a4)
        async def a5(pg):
            await pg.evaluate("document.getElementById('bootRun').click()"); await pg.wait_for_timeout(7000)
        await record(pw, "s5_bootstrap", "#s5 .split > div:nth-child(2)", a5)
        async def a6(pg):
            await pg.evaluate("document.getElementById('play').click()"); await pg.wait_for_timeout(9000)
        await record(pw, "s6_updating", "#s6 .split > div:nth-child(2)", a6)
        async def a7(pg):
            for i in (1, 2, 0):
                await pg.evaluate(f"document.querySelectorAll('#lgPast button')[{i}].click()"); await pg.wait_for_timeout(1700)
            await pg.evaluate("document.querySelectorAll('#lgNew button')[1].click()"); await pg.wait_for_timeout(1700)
        await record(pw, "s7_build_customer", "#s7 .split > div:nth-child(2)", a7)
    shutil.rmtree(TMP, ignore_errors=True)
asyncio.run(main())
