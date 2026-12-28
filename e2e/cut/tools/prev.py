# prev.py outdir [ids…] : link pictures for every place
import asyncio, sys, base64, os, json
from playwright.async_api import async_playwright
import urllib.parse
RAISE = {'andaman': [.15, .15, .15, .15], 'wild': [0, .3, .5], 'any:backwaters': [0, .12, .3], 'phuket': [0, .08, .22], 'kashmir': [0, .03, .1], 'any:beach': [0, .02, .07]}
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); ids = sys.argv[2:]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        pg = await (await b.new_context(viewport={'width': 1200, 'height': 700})).new_page(); pg.on('console', lambda m: print(m.text[:300]) if m.type == 'error' and '404' not in m.text else None); pg.on('pageerror', lambda e: print('ERR', str(e)[:400]))
        await pg.goto('http://127.0.0.1:8111/proto/prev.html?raise=' + urllib.parse.quote(json.dumps(RAISE))); await pg.wait_for_function("document.title==='ready'")
        for i in ids or await pg.evaluate('ids'):
            d = await pg.evaluate('id=>make(id)', i); open(f"{OUT}/{i.replace('any:', '').replace(' ', '-')}.jpg", 'wb').write(base64.b64decode(d.split(',')[1]))
        await b.close()
asyncio.run(main())
