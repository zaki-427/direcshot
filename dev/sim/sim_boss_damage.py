import pathlib
import asyncio, json, sys
from playwright.async_api import async_playwright
HTML = sys.argv[1]; TUTO = sys.argv[2]; OUT = sys.argv[3]
JS_INIT = """
window.__log = {spawn: [], tracks: [], boss: []};
window.__trk = new Map(); window.__fr = 0;
"""
STEP = """(n)=>{
  const L = window.__log;
  for (let i=0;i<n;i++){
    window.__fr++;
    g_backUpNum = 9; g_tutorialBarrier = 99999;
    if (g_gameState===STATE_READY && true && window.__fr%30===0) g_gameState=STATE_GO;
    if (g_gameState===STATE_RESULT){ if(i%20===0) RAW.keys.add('KeyZ'); else if(i%20===5) RAW.keys.delete('KeyZ'); }
    const M = EnemyManagerTask, mt = window.__mt;
    const before = mt ? mt.m_enemyDataIt : 0;
    window.__direcshotFrame();
    const mt2 = window.__mt;
    if (mt2) {
      const EL = mt2.m_enemyDatalist;
      for (let k = (mt===mt2?before:0); k < mt2.m_enemyDataIt; k++) { const d = EL[k];
        L.spawn.push({fr: window.__fr, line: g_lineCount, t: M.m_elapsedCount, k, num: d.number, x: d.posX, y: d.posY, abs: d.absoluteFlag, life: d.life, type: d.type, prop: d.enemyProperty, wx: g_worldPos.x, wy: g_worldPos.y}); }
    }
    for (const e of Enemy.GetEnemyList()) {
      let r = window.__trk.get(e);
      const sx = e.m_position.x - g_worldPos.x, sy = e.m_position.y - g_worldPos.y;
      if (!r) { r = {cf: (e._cautionFx||[]).length, id: L.tracks.length, cls: e.constructor.name, type: e.m_enemyType, fr0: window.__fr, line: g_lineCount, t0: M.m_elapsedCount, p0: [sx, sy], enter: null, age: 0}; window.__trk.set(e, r); L.tracks.push(r); }
      r.age++; if (e.constructor.name==='Enemy12') { if (window.__fr%12===0 && e.m_deathCount<0) e.Damage(5); r.lifes=r.lifes||[]; if (window.__fr%30===0) r.lifes.push([window.__fr, e.m_life, Math.round(e.m_size), e.m_gen]); r.vmax=Math.max(r.vmax||0, Math.hypot(e.m_velocity.x,e.m_velocity.y)); r.smin=Math.min(r.smin??999, e.m_deathCount<0?e.m_size:999); }
      if (e.constructor.name==='Enemy1' && e.m_enemyProperty===ENEMY_PROPERTY_3) { r.sc = e.m_shotCount; r.sz=Math.max(r.sz||0,e.m_size); }
      if (!r.enter && sx >= 0 && sx <= 640 && sy >= 0 && sy <= 480) { r.enter = [sx, sy, window.__fr]; r.cm=(e._cautionFx||[]).map(f=>[f.m_link.edge, f.m_position.x+31.5, f.m_position.y+20.5, f._deleted?1:0, f._last||null, f.m_cautionLimit]); }
      if (e.constructor.name === 'Enemy9' && e.m_deathCount < 0 && (e.m_step===2||e.m_step===4||e.m_step===6||e.m_step===8) && e.m_count===1) L.boss.push([e.m_step, sx, sy, g_worldPos.x, g_worldPos.y]);
      const kill = (e.constructor.name === 'Enemy9' || e.constructor.name === 'Enemy12') ? r.age > 1500 : (r.fr0 > 0 && EnemyManagerTask.m_elapsedCount >= 99000 && r.t0 >= 99000 ? false : r.age > 200);
      if (kill && e.m_life >= 0 && e.m_deathCount < 0) e.m_life = -1;
    }
  }
  return [g_lineCount, g_gameState, (Scene.list[Scene.list.length-1]||{}).constructor.name, EnemyManagerTask.m_elapsedCount];
}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome', args=['--allow-file-access-from-files'])
        pg = await b.new_page(viewport={'width':1100,'height':720})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script(JS_INIT)
        await pg.goto(pathlib.Path(HTML).resolve().as_uri() + ('?debug&stage=2' if TUTO=='S2' else ''))
        await pg.wait_for_selector('#startbtn:not([hidden])', timeout=30000)
        await pg.click('#startbtn'); await pg.wait_for_timeout(1000)
        await pg.evaluate("window.requestAnimationFrame=()=>0"); await pg.wait_for_timeout(300)
        await pg.evaluate("""(t)=>{ g_optionOperation=OPTION_ONE_BUTTON; g_tutorialMode=t;
           const orig = EnemyManagerTask.prototype.ReadStageData3;
           EnemyManagerTask.prototype.ReadStageData3 = function(){ window.__mt = this; return orig.apply(this, arguments); };
           window.__fx=[]; const oe = window.autoCautions; window.__ac=[];
           const od = EffectTask.prototype.destroy; EffectTask.prototype.destroy = function(){ if (this.m_link && !this._last) this._last = [this.m_position.x+31.5, this.m_position.y+20.5, window.__fr]; return od.apply(this, arguments); };
           window.__hits=[]; window.__eb=0; const ob=EnemyBulletNormal; window.__ebl=[];  const oa = PlayerTask.AddDamageLevel; PlayerTask.AddDamageLevel = function(v){
             const pp = PlayerTask.GetPlayerCannonPos(); const st = new Error().stack.split(String.fromCharCode(10))[2]||'';
             const near = Enemy.GetEnemyList().filter(e=>!e._deleted).map(e=>({c:e.constructor.name, t:e.m_enemyType, p:e.m_property, d:Math.round(Math.hypot(e.m_position.x-pp.x,e.m_position.y-pp.y)), sz:e.GetSize(), sx:Math.round(e.m_position.x-g_worldPos.x), sy:Math.round(e.m_position.y-g_worldPos.y)})).sort((a,b)=>a.d-b.d).slice(0,3);
             const nb = EnemyBullet.GetPlayerBulletList().filter(b=>!b._deleted).map(b=>({c:b.constructor.name, d:Math.round(Math.hypot(b.GetPosition().x-pp.x,b.GetPosition().y-pp.y)), sz:b.GetSize()})).sort((a,b)=>a.d-b.d).slice(0,2);
             window.__hits.push({fr:window.__fr, t:EnemyManagerTask.m_elapsedCount, v, line:g_lineCount, it:g_LinePosListIt[g_lineCount], pp:[Math.round(pp.x-g_worldPos.x),Math.round(pp.y-g_worldPos.y)], wp:[Math.round(g_worldPos.x),Math.round(g_worldPos.y)], ppw:[Math.round(pp.x),Math.round(pp.y)], from: st.trim().slice(0,80), near, nb, barrier:g_barrierState});
             return oa.apply(this, arguments); };
           new PlayScene(); }""", TUTO=='1')
        last=None
        for k in range(300):
            st = await pg.evaluate(STEP, 1000)
            if st != last: print(k, st, flush=True); last = st
            if st[2] == 'TitleScene': break
        log = await pg.evaluate("window.__log"); log['hits'] = await pg.evaluate("window.__hits"); log['nac'] = await pg.evaluate("g_autoCautions.length")
        json.dump(log, open(OUT,'w'))
        print('errs', errs[:3])
        await b.close()
asyncio.run(main())
