# moonshow.py out.jpg W H roof hour k cols id[=name] …   ('=' alone: no name)
import asyncio,sys,base64,io
from playwright.async_api import async_playwright
from PIL import Image
out,W,H,roof,hour,k,cols=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),float(sys.argv[4]),float(sys.argv[5]),float(sys.argv[6]),int(sys.argv[7]); items=sys.argv[8:]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await (await b.new_context(viewport={'width':600,'height':600})).new_page(); pg.on('pageerror',lambda e:print('ERR',str(e)[:400]))
        await pg.goto('http://127.0.0.1:8111/proto/moonshow.html'); await pg.wait_for_function("document.title==='ready'")
        ims=[]
        for it in items:
            i,n=(it.split('=',1)+[None])[:2] if '=' in it else (it,None)
            d=await pg.evaluate('([i,n,W,H,r,h,k])=>shot(i,n,W,H,r,h,k)',[i,n,W,H,roof or None,hour,k]); ims.append(Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB'))
        w,h=ims[0].size; rows=-(-len(ims)//cols); s=Image.new('RGB',(cols*(w+6),rows*(h+6)),(255,255,255))
        for j,im in enumerate(ims): s.paste(im,((j%cols)*(w+6),(j//cols)*(h+6)))
        s.save(out,quality=85); print(out,s.size,len(ims)); await b.close()
asyncio.run(main())
