import asyncio, sys, json
from playwright.async_api import async_playwright
SHAPES=[['phone',390,517,0,.899],['pixel',412,512,0,.898],['small',360,330,0,.842],['tablet',820,700,0,.926],['desktop',1440,573,0,.909],['big',1920,700,0,.926],['join',412,473,0,.949],['planning',390,450,0,.871],['side',400,776,0,.915]]
CITIES=['bengaluru','mumbai','delhi','hyderabad','chennai','pune','kolkata','kochi','ahmedabad','jaipur']
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); res={}
        for k in (['moonold','moon'] if 'old' in sys.argv else ['moon']):
            pg=await b.new_page(); pg.on('pageerror',lambda e:print('ERR',str(e)[:300]))
            await pg.goto(f'http://127.0.0.1:8111/proto/{k}.html'); await pg.wait_for_function("document.title==='ready'")
            res[k]=await pg.evaluate('([s,c])=>run(s,c)',[SHAPES,CITIES])
        json.dump(res,open('/tmp/t/moon.json','w'))
        for k,v in res.items():
            bad=[r for r in v if r['gap']<0.006]
            print(k,len(v),'pictures; touching:',len(bad),'by',{t:sum(r['touch']==t for r in bad) for t in ('name','land','edge')})
            for tag in [s[0] for s in SHAPES]: print('   ',tag,sum(r['tag']==tag for r in bad),'of',sum(r['tag']==tag for r in v))
        for r in res['moon']:
            if r['gap']<0.006: print('  still',r)
        await b.close()
asyncio.run(main())
