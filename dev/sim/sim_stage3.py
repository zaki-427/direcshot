# Stage3 試作の確認：sim_s3.py <HTML> <分岐の選択 例 "01"> <ボスでポインタを撃つ 0/1> <出力.json>
import asyncio, json, sys, pathlib
from playwright.async_api import async_playwright
HTML, SEL, BOSSHIT, OUT = sys.argv[1], sys.argv[2], sys.argv[3] == '1', sys.argv[4]
STEP = """([n, sel, bossHit, shots])=>{
  const L = window.__L;
  for (let i=0;i<n;i++){
    window.__fr++;
    g_backUpNum = 9;
    if (g_gameState===STATE_READY && window.__fr%30===0) g_gameState=STATE_GO;
    if (g_gameState===STATE_RESULT){ if(i%20===0) RAW.keys.add('KeyZ'); else if(i%20===5) RAW.keys.delete('KeyZ'); }
    // 分岐：指定と違う向きなら、ポインタの位置に自機の弾を置いて当てる（実際の当たり判定を通す）
    if (g_s3 && g_lineCount===LINE_4_1) g_s3.branches.forEach((pc,bi)=>{
      if (stage3BranchActive(pc) && stage3OnScreen(pc.p.x,pc.p.y,0) && pc.sel !== +sel[bi] && pc.cool<=0) { new PlayerBulletNormal({x:pc.p.x,y:pc.p.y}, 0, 0, 1); L.ev.push(['shotBranch', window.__fr, bi]); }
    });
    if (bossHit && g_s3 && g_s3.zone && g_s3.zone.phase==='play') for (const Lz of g_s3.zone.lines) if (Lz.cool<=0 && stage3ZoneLineVisible(g_s3.zone, Lz) && stage3ZoneHits(Lz)) { const p=stage3ZonePtrPos(g_s3.zone, Lz); new PlayerBulletNormal({x:p.x,y:p.y},0,0,1); L.ev.push(['shotZone', window.__fr, Lz.k]); } // v1.1.56：中ボスで、自機に当たる向きのラインを切り替える
    if (bossHit && g_s3 && g_s3.pointers.length) { const boss = Enemy.GetEnemyList().find(e=>e instanceof Enemy14);
      if (boss && boss.m_step===2 && boss.m_count>30) { const p=g_s3.pointers[0]; new PlayerBulletNormal({x:p.x,y:p.y},0,0,1); L.ev.push(['shotBoss', window.__fr, p.y-g_worldPos.y]); } }
    const pp0 = PlayerTask.GetPlayerCannonPos();
    window.__direcshotFrame();
    const pp = PlayerTask.GetPlayerCannonPos();
    const d = Math.hypot(pp.x-pp0.x, pp.y-pp0.y);
    if (d > 12 && g_gameState!==STATE_START && g_gameState!==STATE_END) L.jump.push([window.__fr, g_lineCount, g_gameState, Math.round(pp0.x),Math.round(pp0.y),Math.round(pp.x),Math.round(pp.y)]);
    if (window.__fr%10===0) L.pos.push([window.__fr, g_lineCount, g_gameState, Math.round(pp.x), Math.round(pp.y), Math.round(pp.x-g_worldPos.x), Math.round(pp.y-g_worldPos.y), g_s3?Math.round(g_s3.rail.off):0, EnemyManagerTask.m_elapsedCount]);
    for (const e of Enemy.GetEnemyList()) { if (!e.__seen) { e.__seen=1; L.spawn.push([window.__fr, e.constructor.name, Math.round(e.m_position.x), Math.round(e.m_position.y), Math.round(e.m_position.x-g_worldPos.x), Math.round(e.m_position.y-g_worldPos.y)]); e.__age=0; }
      e.__age++;
      const lim = e instanceof Enemy14 ? 2400 : 400;
      if (e.__age > lim && e.m_life>=0 && e.m_deathCount<0) e.m_life = -1; }
    for (const s of shots) if (s[0]===window.__fr) { window.__shotReq = s[1]; return ['shot', s[1]]; }
  }
  return [g_lineCount, g_gameState, (Scene.list[Scene.list.length-1]||{}).constructor.name, EnemyManagerTask.m_elapsedCount];
}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', args=['--allow-file-access-from-files'])
        pg = await b.new_page(viewport={'width':1100,'height':720})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(pathlib.Path(HTML).resolve().as_uri() + '?debug&stage=3')
        await pg.wait_for_selector('#startbtn:not([hidden])', timeout=30000)
        await pg.click('#startbtn'); await pg.wait_for_timeout(1000)
        await pg.evaluate("window.requestAnimationFrame=()=>0"); await pg.wait_for_timeout(300)
        await pg.evaluate("""()=>{ g_optionOperation=OPTION_ONE_BUTTON; window.__fr=0; window.__L={pos:[],jump:[],spawn:[],ev:[],hits:[]};
          const oa = PlayerTask.AddDamageLevel; PlayerTask.AddDamageLevel = function(v){ window.__L.hits.push([window.__fr, v, g_lineCount]); return oa.apply(this, arguments); };
          new PlayScene(); }""")
        # 画面を撮るフレーム
        shots = {int(a): n for a, n in (x.split(':') for x in sys.argv[5:])} if len(sys.argv) > 5 else {}
        last=None; fr=0
        cv = await pg.query_selector('canvas')
        while fr < 60*600:
            nxt = min([k for k in shots if k > fr] + [fr+500])
            st = await pg.evaluate(STEP, [nxt-fr, SEL, BOSSHIT, []]); fr = nxt
            if fr in shots:
                await pg.evaluate("()=>{ for (const s of Scene.list) {} }")
                await pg.evaluate("window.__direcshotFrame()")
                await cv.screenshot(path=shots[fr])
            if st != last: print(fr, st, flush=True); last = st
            if st[2] == 'TitleScene': break
        L = await pg.evaluate("window.__L"); L['errs']=errs
        json.dump(L, open(OUT,'w'))
        print('errs', errs[:3], 'jumps', L['jump'][:10], 'hits', len(L['hits']))
        await b.close()
asyncio.run(main())
