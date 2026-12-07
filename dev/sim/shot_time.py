import pathlib
import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome', args=['--allow-file-access-from-files'])
        pg=await b.new_page(viewport={'width':1100,'height':720}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto(pathlib.Path(sys.argv[1]).resolve().as_uri()); await pg.wait_for_selector('#startbtn:not([hidden])',timeout=30000)
        await pg.click('#startbtn'); await pg.wait_for_timeout(800)
        await pg.evaluate("window.requestAnimationFrame=()=>0"); await pg.wait_for_timeout(200)
        await pg.evaluate("g_optionOperation=OPTION_ONE_BUTTON; g_tutorialMode=false; new PlayScene()")
        await pg.evaluate("()=>{for(let i=0;i<900;i++){ if (g_gameState===STATE_READY) g_gameState=STATE_GO; window.__direcshotFrame();}}")
        print(await pg.evaluate("EnemyManagerTask.m_elapsedCount"))
        await pg.screenshot(path='h18b.png', clip={'x':0,'y':40,'width':300,'height':80}); print(errs)
asyncio.run(main())
