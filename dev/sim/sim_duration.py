import asyncio, pathlib, sys
from playwright.async_api import async_playwright
HTML=sys.argv[1]  # 使い方：sim_duration.py <HTML>。各ステージの開始からボスが出るまでのフレーム数（敵を 60／300 フレームで倒す）
async def run(b, q, kill):
    pg = await b.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(pathlib.Path(HTML).resolve().as_uri()+q)
    await pg.wait_for_selector('#startbtn:not([hidden])'); await pg.click('#startbtn'); await pg.wait_for_timeout(800)
    await pg.evaluate("window.requestAnimationFrame=()=>0"); await pg.wait_for_timeout(300)
    r = await pg.evaluate("""(kill)=>{ g_optionOperation=OPTION_ONE_BUTTON; new PlayScene(); let start=-1, warn=-1;
      for (let f=0; f<60*600; f++){ g_backUpNum=9; if (g_gameState===STATE_READY && f%30===0) g_gameState=STATE_GO;
        for (const e of Enemy.GetEnemyList()) if (!(e instanceof Enemy9||e instanceof Enemy12||e instanceof Enemy14) && e.m_deathCount<0 && (e.__a=(e.__a||0)+1)>kill) e.m_life=-1;
        window.__direcshotFrame();
        if (start<0 && (g_gameState===STATE_GO||g_gameState===STATE_PLAY)) start=f;
        if (Enemy.GetEnemyList().some(e=>e instanceof Enemy9||e instanceof Enemy12||e instanceof Enemy14)) return [start, f, ((f-start)/60).toFixed(1)];
      } return ['none']; }""", kill)
    await pg.close(); return r, errs
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', args=['--allow-file-access-from-files'])
        for name,q in [('Stage1','?debug'),('Stage2','?debug&stage=2'),('Stage3','?debug&stage=3')]:
            for kill in [60, 300]:
                print(name, kill, *(await run(b,q,kill)), flush=True)
        await b.close()
asyncio.run(main())
