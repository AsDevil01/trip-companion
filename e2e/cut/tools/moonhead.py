import asyncio
from playwright.async_api import async_playwright
SH=[['360',360,172,0],['412',412,172,0],['430+notch',430,219,47],['tablet',760,172,0]]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=await b.new_page(); pg.on('pageerror',lambda e:print('ERR',str(e)[:300]))
        await pg.goto('http://127.0.0.1:8111/proto/moonhead.html'); await pg.wait_for_function("document.title==='ready'")
        for on in (False,True):
            r=await pg.evaluate('([s,o])=>run(s,o)',[SH,on]); bad=[x for x in r if min(x['button'],x['edge'])<2 or x['land']<0]
            print('with' if on else 'without',len(r),'touching a button',sum(x['button']<2 for x in r),'land',sum(x['land']<0 for x in r),'edge',sum(x['edge']<2 for x in r))
            if on: [print('  ',x) for x in bad]
        await b.close()
asyncio.run(main())
