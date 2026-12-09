import pathlib
import asyncio, sys
from playwright.async_api import async_playwright
H=sys.argv[1]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome', args=['--allow-file-access-from-files','--autoplay-policy=no-user-gesture-required'])
        errs=[]
        for q,w,nm in (('?debug&stage=2',1100,'h18_s2.png'),('',1100,'h18_n.png'),('?debug&stage=2',520,'h18_s2n.png')):
            pg=await b.new_page(viewport={'width':w,'height':900 if w<600 else 720}); pg.on('pageerror',lambda e:errs.append(str(e)))
            await pg.goto(pathlib.Path(H).resolve().as_uri()+q); await pg.wait_for_selector('#startbtn:not([hidden])',timeout=30000)
            await pg.click('#startbtn'); await pg.wait_for_timeout(800)
            await pg.evaluate("g_optionOperation=OPTION_ONE_BUTTON; g_tutorialMode=false; new PlayScene()")
            await pg.wait_for_timeout(9000); await pg.screenshot(path=nm)
            print(nm, await pg.evaluate("[g_backUpNum,g_bombNum]"))
        print('errs',errs)
asyncio.run(main())
