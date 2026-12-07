"""Record short silent clips of the animations on the email site (hillstrom-email-experiment) for the deck:
slides/clips/n_*.mp4, a poster PNG and a looping GIF each.
Needs that site served locally:  python -m http.server 8765  (run in the email site folder), and ffmpeg on PATH.
DECK_THEME=light (default) or dark: see site_theme.py."""
import asyncio, subprocess, time, shutil
from pathlib import Path
from playwright.async_api import async_playwright
import site_theme

OUT = Path(__file__).parent / "clips"; OUT.mkdir(exist_ok=True)
TMP = OUT / "_raw"
W, H = 820, 900

async def record(pw, name, panel, sel, actions, tail=1.2):
    if TMP.exists(): shutil.rmtree(TMP)
    b = await pw.chromium.launch()
    ctx = await b.new_context(viewport={"width": W, "height": H}, record_video_dir=str(TMP), record_video_size={"width": W, "height": H})
    await site_theme.apply(ctx)
    pg = await ctx.new_page(); t0 = time.time()
    await pg.goto("http://localhost:8765/index.html", wait_until="load"); await pg.wait_for_timeout(2500)
    await pg.evaluate("document.querySelectorAll('.rv').forEach(e => e.classList.add('in')); document.querySelector('.nav').style.display = 'none'; var a = document.querySelector('[data-ask-root], #ask-root'); if (a) a.style.display = 'none'")
    await pg.locator(panel).evaluate("e => e.scrollIntoView({block: 'center', behavior: 'instant'})"); await pg.wait_for_timeout(1200)
    box = await pg.locator(sel).first.bounding_box()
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
    # looping GIF: the finished picture is shown first, so a still copy (the PDF) looks right
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-t", "0.8", "-i", str(OUT / f"{name}.png"), "-i", str(mp4), "-filter_complex",
                    "[0:v]fps=8,scale=720:-2:flags=lanczos,format=yuv420p[a];[1:v]fps=8,scale=720:-2:flags=lanczos,tpad=stop_mode=clone:stop_duration=2.5,format=yuv420p[b];[a][b]concat=n=2:v=1,split[x][y];"
                    "[x]palettegen=max_colors=64[p];[y][p]paletteuse=dither=bayer:bayer_scale=4", "-loop", "0", str(OUT / f"{name}.gif")], check=True)
    print(name, f"{dur:.1f}s", f"{w}x{h}", f"gif {(OUT / f'{name}.gif').stat().st_size/1024:.0f} KB")

async def main():
    click = lambda pg, s: pg.evaluate(f"document.querySelector('{s}').click()")
    async with async_playwright() as pw:
        async def rand(pg):
            await click(pg, "#randReset"); await pg.wait_for_timeout(300); await click(pg, "#randTen"); await pg.wait_for_timeout(8200); await click(pg, "#randAll"); await pg.wait_for_timeout(3800)
        await record(pw, "n_rand", "#p-rand", "#randCv", rand)
        async def shuffle(pg):
            await click(pg, "#nullArm button"); await pg.wait_for_timeout(300)
            for _ in range(3): await click(pg, "#nullOne"); await pg.wait_for_timeout(700)
            await click(pg, "#nullMany"); await pg.wait_for_timeout(6500)
        await record(pw, "n_shuffle", "#p-q1-null", "#nullCh", shuffle)
        async def alarms(pg):
            for _ in range(5): await click(pg, "#mtNew"); await pg.wait_for_timeout(1300)
        await record(pw, "n_alarms", "#p-al-demo", "#mtCh", alarms)
        async def boot(pg):
            await click(pg, "#bsRun"); await pg.wait_for_timeout(7000)
        await record(pw, "n_boot", "#p-q2-boot", "#bsCh", boot)
        async def post(pg):
            await click(pg, "#poPlay"); await pg.wait_for_timeout(6000)
        await record(pw, "n_post", "#p-q3-post", "#poCh", post)
        async def build(pg):
            for i in (1, 2, 0):
                await pg.evaluate(f"document.querySelectorAll('#lgPast button')[{i}].click()"); await pg.wait_for_timeout(1700)
            await pg.evaluate("document.querySelectorAll('#lgNew button')[1].click()"); await pg.wait_for_timeout(1700)
        await record(pw, "n_build", "#p-q4-build", "#lgCh", build)
        async def funnel(pg):
            await click(pg, "#fnPlay"); await pg.wait_for_timeout(4600)
        await record(pw, "n_funnel", "#p-funnel", "#fnCh", funnel)
        async def area(pg):
            await click(pg, "#arGo"); await pg.wait_for_timeout(2600)
        await record(pw, "n_area", "#p-q2-area", "#arCh", area)
    shutil.rmtree(TMP, ignore_errors=True)
asyncio.run(main())
