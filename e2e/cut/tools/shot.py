# shot.py out.png "id=hampi&at=day,night&size=412x480" cols [w h]
import asyncio, sys, subprocess, os
from playwright.async_api import async_playwright
out, query = sys.argv[1], sys.argv[2]; W = int(sys.argv[3]) if len(sys.argv) > 3 else 1684; H = int(sys.argv[4]) if len(sys.argv) > 4 else 980
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await (await b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=float(os.environ.get('DPR','1')))).new_page(); logs = []
        pg.on('console', lambda m: logs.append(m.type + ': ' + m.text[:600]) if m.type in ('error', 'warning') and 'GL Driver' not in m.text else None); pg.on('pageerror', lambda e: logs.append('ERR ' + str(e)[:800]))
        await pg.goto('http://127.0.0.1:8111/proto/world.html?' + query)
        try: await pg.wait_for_function("document.body.dataset.done", timeout=120000)
        except Exception as e: logs.append('timeout')
        await pg.screenshot(path=out, full_page=True); print('\n'.join(dict.fromkeys(logs))[:3000]); await b.close()
asyncio.run(main())
