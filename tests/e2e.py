"""E2E/UI tests for NEURAL//FEED with a mocked window.claude db. Run: python3 tests/e2e.py [chromium|firefox|webkit|all]"""
import json, sys, threading, time, functools, http.server, socketserver, os, traceback
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tests', 'out'); os.makedirs(OUT, exist_ok=True)

def edition(date, num, lesson=1, items=3, rich=False):
    sec = lambda key, title: {"key": key, "title": title, "items": [
        {"h": f"{title} item {i+1}", "b": f"Body of {title} {i+1}.", "more": ["More text."],
         "links": [{"label": "Source", "url": "https://example.com/a"}]} for i in range(items)]}
    s = [sec('top', 'Top stories'), sec('models', 'Models'), sec('tools', 'Tools'), sec('tips', 'Tips'), sec('try', 'Try this')]
    if rich:
        s.insert(2, {"key": "local", "title": "Runs on your PC", "items": [
            {"h": "Qwen4-35B-A3B", "b": "Open-weight MoE.", "local": {"params_b": 35, "active_b": 3.8, "ctx": "1M", "license": "Apache 2.0", "runtimes": ["llama.cpp", "Ollama"]}, "links": [{"label": "HF", "url": "https://huggingface.co/x"}]},
            {"h": "ZAYA1.5-8B", "b": "Small diffusion LM.", "local": {"params_b": 8.8, "active_b": 1.3}},
            {"h": "Mistral Small 4 24B", "b": "Dense 24B.", "local": {"params_b": 24}},
            {"h": "Ling-3.2-flash", "b": "Huge MoE.", "local": {"params_b": 560, "active_b": 25}}]})
        s.append({"key": "quick", "title": "Quick hits", "items": [{"h": f"Quick item {i}", "b": f"One line {i}.", "links": [{"label": "s", "url": "https://example.com/q"}]} for i in range(1, 13)]})
    s[1]['items'].append({"h": "Claude Opus 4.5 deprecated", "b": "API retirement 22 January 2027."})
    return {"date": date, "number": num, "title": f"AI briefing {date}", "docUrl": "https://claude.ai/artifact/x",
            "sections": s, "lesson": {"num": lesson, "total": 7, "title": f"Lesson {lesson}", "time": "45 min",
            "plan": ["Orchestrator and subagents", "Parallel agents", "Review agents", "Skills and MCP", "Jira", "Scheduled", "Cost"],
            "paragraphs": ["Para one.", "Para two."], "code": "---\nname: x\n---", "exercise": ["Step 1", "Step 2"], "expect": "Expect this."}}

XSS = {"date": "2026-12-02", "number": 3, "title": "<img src=x onerror=window.__xss=1>", "docUrl": "javascript:window.__xss=2",
       "sections": [{"key": "top", "title": "<script>window.__xss=3</script>", "items": [
           {"h": "<img src=x onerror=window.__xss=4>", "b": "<b onmouseover=window.__xss=5>bold</b>",
            "more": ["<svg onload=window.__xss=6>"],
            "links": [{"label": "bad", "url": "javascript:window.__xss=7"}, {"label": "<i>ok</i>", "url": "https://ok.example"},
                      {"label": "data", "url": "data:text/html,<script>1</script>"}, {"label": "q", "url": "https://x\" onmouseover=\"window.__xss=8"}]}]}],
       "lesson": {"num": "1", "title": "<img src=x onerror=window.__xss=9>", "paragraphs": ["<script>window.__xss=10</script>"],
                  "code": "</pre><img src=x onerror=window.__xss=11>", "exercise": ["<a href=javascript:1>x</a>"], "plan": ["<b>x</b>"]}}

MALFORMED = [
    {"date": "2026-12-05", "number": "5", "sections": None, "lesson": None},
    {"date": "2026-12-04", "number": 4, "sections": "nope", "lesson": {"num": "abc"}},
    {"date": "2026-12-03", "sections": [{"title": None, "items": "str"}, {"items": [None, 5, {"h": 7, "links": "x"}]}, None]},
    {"date": None, "number": None},
    {"date": "2026-12-06", "number": 6, "sections": [None, 1, "x", {"title": "Ok", "items": [None, {"h": "fine"}]}], "lesson": {"num": 1e9, "plan": ["p"] * 100000}},
    {"date": "2026-12-07", "number": 7, "sections": [], "lesson": "string"},
]

MOCK = r"""try{if(!localStorage.getItem('agentsim.calls'))localStorage.setItem('agentsim.calls',JSON.stringify({short:{setup:'solo',reason:'small'},long:{setup:'team',reason:'overflow'},twin:{setup:'team',reason:'split'},leak:{setup:'team',reason:'review'},tangle:{setup:'solo',reason:'coupled'}}))}catch(e){}

(() => {
  const fx = window.__fx = %s; window.__writes = []; window.__subs = 0;
  const sorted = () => (fx.editions||[]).slice().sort((a,b)=> String(b.date||'') < String(a.date||'') ? -1 : 1);
  const snap = (fromCache) => ({ docs: sorted().map((d,i)=>({ id: String(d.date||('x'+i)), exists: true, data: () => d, metadata:{fromCache:!!fromCache} })),
    size: (fx.editions||[]).length, empty: !(fx.editions||[]).length, metadata:{fromCache:!!fromCache, hasPendingWrites:false}, docChanges: ()=>[] });
  const q = { orderBy(){return q}, limit(){return q},
    onSnapshot(next, err){ window.__subs++; const m = fx.mode;
      if (m==='error') setTimeout(()=>err({code:'revoked',message:'x'}), 40);
      else if (m!=='hang') setTimeout(()=>{ if(m==='cache') next(snap(true)); next(snap(false)); }, 40);
      window.__push = () => next(snap(false)); return () => {}; } };
  const db = { collection(){ return q; }, doc(p){ const isRig = /^settings\/rigs$/.test(p); return { get: async()=>{ const v = isRig ? fx.rigs : fx.progress; return {exists: !!v, data: ()=>v, metadata:{}}; },
      set: async(d)=>{ if (fx.writeFail) throw {code:'invalid_argument'}; window.__writes.push({p, d}); } }; } };
  if (fx.mode === 'throw') { window.claude = { use: async () => { throw new Error('boom'); } }; return; }
  window.claude = { use: async (n) => n==='db' ? (fx.mode==='nodb' ? null : db) : n==='user' ? { id: async()=> fx.uid===undefined ? 'u_test' : fx.uid } : null };
})();
"""

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def serve():
    h = functools.partial(Quiet, directory=ROOT)
    srv = socketserver.TCPServer(('127.0.0.1', 0), h); threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]

RESULTS = []
def record(name, ok, detail=''):
    RESULTS.append((name, ok, detail)); print(('PASS ' if ok else 'FAIL ') + name + (('  -- ' + detail) if detail else ''), flush=True)

def run(browser_name, only_smoke=False):
    srv, port = serve(); url = f'http://127.0.0.1:{port}/index.html'
    with sync_playwright() as p:
        b = getattr(p, browser_name).launch()
        def page(fx, w=390, h=844, reduced=False):
            ctx = b.new_context(viewport={'width': w, 'height': h}, reduced_motion='reduce' if reduced else 'no-preference')
            ctx.route('**/fonts.googleapis.com/**', lambda r: r.abort()); ctx.route('**/fonts.gstatic.com/**', lambda r: r.abort())
            pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'fonts' not in m.text and 'ERR_FAILED' not in m.text else None)
            pg.add_init_script(MOCK % json.dumps(fx)); pg.goto(url); pg.wait_for_timeout(300)
            return ctx, pg, errs
        B = browser_name
        def T(name, fn):
            try: fn();
            except Exception as e: record(f'[{B}] {name}', False, (str(e).splitlines() or [''])[0][:200]); return
            record(f'[{B}] {name}', True)
        base = {"editions": [edition('2026-11-30', 1), edition('2026-12-01', 2, lesson=2)], "mode": "ok"}

        def t_load():
            ctx, pg, errs = page(base)
            pg.wait_for_selector('#boot', state='detached', timeout=4000)
            assert pg.locator('#live').inner_text() == 'LIVE'
            assert 'edition 002' in pg.locator('#sub').inner_text(), pg.locator('#sub').inner_text()
            assert pg.locator('main .box').count() == 7   # 5 channels + your rig + learn
            assert pg.locator('main .box.open').count() == 1
            assert not errs, errs; pg.screenshot(path=f'{OUT}/{B}-mobile-feed.png'); ctx.close()
        T('loads newest edition, boot overlay clears, 5 channels + rig + learn, no console errors', t_load)

        def t_sim():
            ctx, pg, errs = page(base); pg.wait_for_selector('#boot', state='detached', timeout=4000)
            pg.click('nav button[data-tab=sim]')
            for t in ['Cart in', 'Turn pipe 1', 'Open valve', 'Close valve', 'Next cart', 'Open valve', 'Close valve', 'Empty cart 1']:
                pg.locator('.sim-act', has_text=t).first.click()
            assert pg.locator('.sim-step').count() == 8
            for m in ['RUN SOLO', 'RUN TEAM']:
                pg.get_by_role('button', name=m).click(); pg.wait_for_timeout(200)
                pg.get_by_role('button', name='SKIP').click()
            labs = pg.locator('.sim-card .lab').all_inner_texts()
            assert labs == ['SOLO · JOB DONE', 'TEAM · JOB DONE'], labs
            assert pg.locator('.sim-verdict').count() == 1
            pg.screenshot(path=f'{OUT}/{B}-mobile-sim.png', full_page=True)
            assert not errs, errs; ctx.close()
        T('SIM: build level 1 plan, run solo and team, both succeed, debrief shown', t_sim)
        if only_smoke: b.close(); srv.shutdown(); return

        def t_items():
            ctx, pg, errs = page(base); pg.wait_for_selector('#boot', state='detached', timeout=4000)
            pg.locator('main .box.open .ih').first.click()
            a = pg.locator('main .ib .links a').first
            assert a.get_attribute('href') == 'https://example.com/a'
            assert a.get_attribute('target') == '_blank' and 'noopener' in a.get_attribute('rel')
            pg.locator('main .box.open .head').click(); assert pg.locator('main .box.open').count() == 0
            pg.locator('main .box .head').nth(1).click(); pg.wait_for_function("document.querySelector('main .box.open .t')?.textContent === 'MODELS'", timeout=2000)
            assert pg.locator('main .box.open .tag', has_text='WARNING').count() == 1
            ctx.close()
        T('feed: item expands with safe links, channel toggles, WARNING tag on deprecation', t_items)

        def t_learn():
            fx = dict(base); fx['progress'] = None
            ctx, pg, errs = page(fx); pg.wait_for_selector('#boot', state='detached', timeout=4000)
            pg.click('nav button[data-tab=learn]')
            assert pg.locator('.sc .head').count() == 7
            assert pg.locator('.sc .head[disabled]').count() == 5, pg.locator('.sc .head[disabled]').count()
            pg.locator('.sc .head').first.click(); pg.get_by_role('button', name='MARK COMPLETE').click(); pg.wait_for_timeout(100)
            w = pg.evaluate('window.__writes'); assert w and w[-1]['d'] == {'done': [1]} and w[-1]['p'] == 'data/users/u_test/progress', w
            assert pg.locator('.seg i.on').count() == 1
            ctx.close()
            fx['progress'] = {'done': [1, 2]}
            ctx, pg, errs = page(fx); pg.wait_for_selector('#boot', state='detached', timeout=4000); pg.click('nav button[data-tab=learn]'); pg.wait_for_timeout(200)
            assert '2 / 7 DONE' in pg.locator('main').inner_text(); assert not errs, errs; ctx.close()
        T('learn: 2 unlocked / 5 locked, mark complete writes progress, stored progress restores', t_learn)

        def t_archive():
            ctx, pg, errs = page(base); pg.wait_for_selector('#boot', state='detached', timeout=4000)
            pg.click('nav button[data-tab=archive]'); assert pg.locator('.arch').count() == 2
            pg.locator('.arch').nth(1).click(); assert 'edition 001' in pg.locator('#sub').inner_text(); ctx.close()
        T('archive: lists editions and switches the feed to an older one', t_archive)

        def t_desktop():
            ctx, pg, errs = page(base, 1440, 900); pg.wait_for_selector('#boot', state='detached', timeout=4000)
            assert pg.locator('.gauge').is_visible(); assert pg.locator('#side button').count() == 2
            assert pg.locator('.md .detail .pane-title').count() == 1
            pg.locator('.md .col .box .head').nth(2).click()
            pg.wait_for_function("document.querySelector('.md .detail .pane-title')?.textContent === 'TOOLS'", timeout=5000)
            pg.screenshot(path=f'{OUT}/{B}-desktop-feed.png')
            pg.click('nav button[data-tab=learn]'); assert pg.locator('.md .detail .lesson').count() == 1
            pg.click('nav button[data-tab=sim]'); pg.screenshot(path=f'{OUT}/{B}-desktop-sim.png', full_page=True)
            assert not errs, errs; ctx.close()
        T('desktop 1440: sidebar, gauge, master-detail feed and learn, sim', t_desktop)

        def t_overflow():
            for w in (360, 768):
                ctx, pg, errs = page(base, w, 800); pg.wait_for_selector('#boot', state='detached', timeout=4000)
                for tab in ['feed', 'learn', 'sim', 'archive']:
                    pg.click(f'nav button[data-tab={tab}]'); pg.wait_for_timeout(150)
                    sw = pg.evaluate('document.documentElement.scrollWidth'); cw = pg.evaluate('document.documentElement.clientWidth')
                    assert sw <= cw + 1, f'{w}px {tab}: scrollWidth {sw} > {cw}'
                ctx.close()
        T('no horizontal overflow at 360px and 768px on any tab', t_overflow)

        def t_reduced():
            ctx, pg, errs = page(base, reduced=True)
            assert pg.locator('#boot').count() == 0
            running = pg.evaluate("document.getAnimations().filter(a => a.playState === 'running').length")
            assert running == 0, f'{running} CSS animations still running under reduced motion'
            assert pg.locator('#fxgrid').count() == 1
            pg.click('nav button[data-tab=sim]'); pg.locator('.sim-lv').nth(1).click(); pg.get_by_role('button', name='RUN SOLO').click()
            assert pg.locator('.sim-card.fail').count() == 1
            ctx.close()
        T('reduced motion: no boot, no animation, sim runs instantly', t_reduced)

        def t_states():
            for mode, expect in [('nodb', 'signed in'), ('throw', 'signed in'), ('error', 'Could not load'), ('ok_empty', 'No editions yet')]:
                fx = {"editions": [] if mode == 'ok_empty' else base['editions'], "mode": 'ok' if mode == 'ok_empty' else mode}
                ctx, pg, errs = page(fx); pg.wait_for_timeout(500)
                assert expect in pg.locator('main').inner_text(), (mode, pg.locator('main').inner_text()[:120])
                for tab in ['learn', 'archive', 'sim']: pg.click(f'nav button[data-tab={tab}]')
                assert not errs, (mode, errs); ctx.close()
        T('no db / db error / empty db show clear messages, other tabs still work', t_states)

        def t_hang():
            ctx, pg, errs = page({"editions": [], "mode": "hang"}); pg.wait_for_timeout(10600)
            assert "can’t be reached" in pg.locator('main').inner_text(); assert pg.locator('#live').inner_text() == 'OFFLINE'; ctx.close()
        T('db never answers: 10 s timeout message and OFFLINE chip', t_hang)

        def t_xss():
            fx = {"editions": [XSS], "mode": "ok"}
            for w in (390, 1440):
                ctx, pg, errs = page(fx, w, 900); pg.wait_for_selector('#boot', state='detached', timeout=4000)
                pg.locator('main .ih').first.click(); pg.wait_for_timeout(100)
                pg.click('nav button[data-tab=learn]'); pg.wait_for_timeout(50)
                if pg.locator('.sc .head').count(): pg.locator('.sc .head').first.click()
                pg.click('nav button[data-tab=archive]'); pg.click('nav button[data-tab=feed]'); pg.wait_for_timeout(300)
                hrefs = pg.eval_on_selector_all('a', 'as => as.map(a => a.getAttribute("href"))')
                assert all(h.startswith('https://') for h in hrefs), hrefs
                assert pg.evaluate('window.__xss') is None, pg.evaluate('window.__xss')
                assert pg.locator('main img, main svg[onload], main script').count() == 0
                ctx.close()
        T('XSS: markup in every db field stays text, javascript:/data: links dropped', t_xss)

        def t_malformed():
            ctx, pg, errs = page({"editions": MALFORMED, "mode": "ok"}); pg.wait_for_timeout(500)
            for tab in ['feed', 'learn', 'archive', 'sim', 'feed']: pg.click(f'nav button[data-tab={tab}]'); pg.wait_for_timeout(60)
            for i in range(pg.locator('.arch').count() if False else 0): pass
            pg.click('nav button[data-tab=archive]')
            n = pg.locator('.arch').count()
            for i in range(n):
                pg.click('nav button[data-tab=archive]'); pg.locator('.arch').nth(i).click(); pg.wait_for_timeout(50)
                if pg.locator('main .box .head').count(): pg.locator('main .box .head').first.click()
            assert not errs, errs; ctx.close()
        T('malformed editions (null/strings/wrong types) render without script errors', t_malformed)

        def t_progress_fail():
            fx = dict(base); fx['writeFail'] = True
            ctx, pg, errs = page(fx); pg.wait_for_selector('#boot', state='detached', timeout=4000)
            pg.click('nav button[data-tab=learn]'); pg.locator('.sc .head').first.click(); pg.get_by_role('button', name='MARK COMPLETE').click(); pg.wait_for_timeout(200)
            assert not errs, errs; ctx.close()
        T('progress write rejected: no crash', t_progress_fail)

        def t_keyboard():
            ctx, pg, errs = page(base); pg.wait_for_selector('#boot', state='detached', timeout=4000)
            seen = []
            for _ in range(14):
                pg.keyboard.press('Tab'); seen.append(pg.evaluate("document.activeElement.className + '|' + document.activeElement.textContent.slice(0,20)"))
            assert any('head' in s for s in seen), seen
            assert any('FEED' in s or 'LEARN' in s for s in seen), seen
            pg.evaluate("document.querySelectorAll('main .box .head')[1].focus()"); pg.keyboard.press('Enter')
            pg.wait_for_function("document.querySelector('main .box.open .t')?.textContent === 'MODELS'", timeout=2000)
            ol = pg.evaluate("getComputedStyle(document.activeElement).outlineStyle");
            ctx.close()
        T('keyboard: nav and channel heads reachable by Tab, Enter toggles', t_keyboard)

        def t_snapshot_live():
            ctx, pg, errs = page(base); pg.wait_for_selector('#boot', state='detached', timeout=4000)
            pg.click('nav button[data-tab=sim]'); pg.locator('.sim-act').first.click()
            pg.evaluate("window.__fx.editions.push(%s); window.__push()" % json.dumps(edition('2026-12-02', 3)))
            pg.wait_for_timeout(100)
            assert pg.locator('.sim-step').count() == 1, 'sim state lost on live update'
            pg.click('nav button[data-tab=feed]'); assert 'edition 003' in pg.locator('#sub').inner_text(), pg.locator('#sub').inner_text()
            pg.click('nav button[data-tab=archive]'); pg.locator('.arch').nth(2).click(); assert 'edition 001' in pg.locator('#sub').inner_text()
            pg.evaluate("window.__fx.editions.push(%s); window.__push()" % json.dumps(edition('2026-12-03', 4))); pg.wait_for_timeout(100)
            assert 'edition 001' in pg.locator('#sub').inner_text(), 'a pinned older edition should stay put'; ctx.close()
        T('live db update keeps SIM state and shows the new edition', t_snapshot_live)

        def t_sim_edges():
            ctx, pg, errs = page(base); pg.wait_for_selector('#boot', state='detached', timeout=4000)
            pg.click('nav button[data-tab=sim]')
            assert pg.get_by_role('button', name='RUN SOLO').is_disabled()
            pg.locator('.sim-lv').nth(1).click(); pg.get_by_role('button', name='RUN TEAM').click(); pg.wait_for_timeout(200)
            assert pg.locator('.sim-lv').nth(0).is_disabled(), 'level switch should be locked mid-run'
            assert pg.locator('.sim-act').first.is_disabled()
            pg.click('nav button[data-tab=feed]'); pg.wait_for_timeout(1500); pg.click('nav button[data-tab=sim]')
            pg.get_by_role('button', name='SKIP').click()
            assert pg.locator('.sim-card.ok').count() == 1
            pg.get_by_role('button', name='CLEAR').click(); assert pg.locator('.sim-step').count() == 0
            pg.get_by_role('button', name='RESET PLAN').click(); assert pg.locator('.sim-step').count() == 21
            pg.locator('.sim-step').first.click(); assert pg.locator('.sim-step').count() == 20
            assert not errs, errs; ctx.close()
        T('SIM edges: run disabled on empty plan, locked mid-run, survives tab switch, clear/reset/remove', t_sim_edges)


        RIGS = {"rigs": [{"id": "desktop", "name": "Desktop", "gpu": "NVIDIA GeForce RTX 4080 SUPER", "vram_gb": 16, "ram_gb": 16, "unified": False},
                         {"id": "laptop", "name": "Laptop", "gpu": "NVIDIA GeForce RTX 4050 Laptop GPU", "vram_gb": 6, "ram_gb": 32, "unified": False}]}
        def rig_page(rigid='desktop', rigs=RIGS, w=390):
            fx = {"editions": [edition('2026-12-14', 15, rich=True)], "mode": "ok", "rigs": rigs}
            ctx = b.new_context(viewport={'width': w, 'height': 900}); ctx.route('**/fonts.g*/**', lambda r: r.abort())
            pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.add_init_script(MOCK % json.dumps(fx))
            if rigid: pg.add_init_script("localStorage.setItem('nf.rig', JSON.stringify(%s))" % json.dumps(rigid))
            pg.goto(url); pg.wait_for_selector('#boot', state='detached', timeout=5000); pg.wait_for_timeout(300)
            return ctx, pg, errs

        def t_rig_badges():
            ctx, pg, errs = rig_page()
            assert pg.locator('#rigchip').inner_text() == 'RIG: DESKTOP'
            pg.locator('main .box .head', has_text='RUNS ON YOUR PC').click(); pg.wait_for_timeout(700)
            assert pg.locator('main .fit b').all_inner_texts() == ['OFFLOAD', 'GPU', 'GPU', 'TOO BIG'], pg.locator('main .fit b').all_inner_texts()
            assert 'CHECKED FOR' in pg.locator('.rigstrip').inner_text() and 'RTX 4080 SUPER' in pg.locator('.rigstrip').inner_text()
            pg.locator('main .ih', has_text='Qwen4-35B-A3B').click(); pg.wait_for_timeout(100)
            assert '35B total, 3.8B active' in pg.locator('.specl').inner_text()
            assert 'Laptop:' in pg.locator('.others').inner_text(), 'other rigs should be shown when an item is open'
            ctx.close()
            ctx, pg, errs2 = rig_page('laptop')
            pg.locator('main .box .head', has_text='RUNS ON YOUR PC').click(); pg.wait_for_timeout(700)
            got = pg.locator('main .fit b').all_inner_texts()
            assert got == ['OFFLOAD', 'OFFLOAD', 'OFFLOAD', 'TOO BIG'], got   # 8.8B needs ~6.5 GB at Q4, more than the 4050's 6 GB
            assert not errs and not errs2, (errs, errs2); ctx.close()
        T('rig: local models get fit badges for this computer (desktop vs laptop), specs and other rigs shown', t_rig_badges)

        def t_rig_slider():
            ctx, pg, errs = rig_page()
            pg.click('#rigchip'); pg.wait_for_timeout(500)
            sl = pg.locator('#rig-ram')
            assert sl.get_attribute('min') == '8' and sl.get_attribute('max') == '96', 'RAM slider must run from 8 to 96 GB'
            assert pg.locator('.spec').count() >= 4, 'detected system specs should be shown'
            h = sl.element_handle(); before = pg.locator('#rigsum').inner_text()
            sl.focus()
            for _ in range(12): pg.keyboard.press('ArrowRight')
            assert pg.locator('#ramval').inner_text() == '64 GB', pg.locator('#ramval').inner_text()
            assert h.evaluate('e => e.isConnected'), 'slider must not be rebuilt while dragging'
            assert pg.locator('.riglist .fit b').all_inner_texts()[0] == 'OFFLOAD'
            pg.evaluate("(()=>{const e=document.getElementById('rig-vram');e.value='24';e.dispatchEvent(new Event('input',{bubbles:true}));})()")
            assert pg.locator('.riglist .fit b').all_inner_texts()[0] == 'GPU', pg.locator('.riglist .fit b').all_inner_texts()
            assert pg.locator('#rigsum').inner_text() != before
            pg.get_by_role('button', name='SAVE AND USE ON THIS COMPUTER').click(); pg.wait_for_timeout(200)
            w = [x for x in pg.evaluate('window.__writes') if x['p'] == 'settings/rigs']
            assert w and w[-1]['d']['rigs'][0]['ram_gb'] == 64 and w[-1]['d']['rigs'][0]['vram_gb'] == 24, w
            assert json.loads(pg.evaluate("localStorage.getItem('nf.rig')")) == 'desktop'
            assert not errs, errs; ctx.close()
        T('rig: RAM slider 8-96 GB and VRAM slider update badges live, save writes the shared rig list', t_rig_slider)

        def t_rig_new_device():
            ctx, pg, errs = rig_page(rigid=None)
            assert pg.locator('#rigchip').inner_text() == 'RIG: SET UP'
            pg.locator('main .box .head', has_text='RUNS ON YOUR PC').click(); pg.wait_for_timeout(600)
            assert pg.locator('main .fit b').first.inner_text() == 'RIG?'
            pg.click('#rigchip'); pg.wait_for_timeout(400)
            pg.fill('#rig-name', 'Work laptop'); pg.get_by_role('button', name='SAVE AS NEW RIG').click(); pg.wait_for_timeout(200)
            assert pg.locator('#rigchip').inner_text() == 'RIG: WORK LAPTOP'
            ids = [r['id'] for r in pg.evaluate('window.__writes')[-1]['d']['rigs']]
            assert ids == ['desktop', 'laptop', 'work-laptop'], ids
            assert not errs, errs; ctx.close()
        T('rig: a new computer starts unset, can be saved as a new rig without touching the others', t_rig_new_device)

        def t_rig_hostile():
            bad = {"rigs": [{"id": "<img src=x onerror=window.__xss=1>", "name": "<script>window.__xss=2</script>", "gpu": "<b>x</b>", "vram_gb": "lots", "ram_gb": -5},
                            None, 5, {"name": "no id"}, {"id": "ok", "name": "OK", "vram_gb": 1e9, "ram_gb": 32}]}
            ctx, pg, errs = rig_page('ok', bad)
            pg.click('#rigchip'); pg.wait_for_timeout(500)
            assert pg.evaluate('window.__xss') is None
            assert pg.locator('.rigchip').count() == 3, pg.locator('.rigchip').all_inner_texts()
            assert not errs, errs; ctx.close()
        T('rig: hostile rig data stays text and bad entries are dropped', t_rig_hostile)

        def t_quick():
            ctx, pg, errs = rig_page()
            pg.locator('main .box .head', has_text='QUICK HITS').click(); pg.wait_for_timeout(600)
            assert pg.locator('.quick li').count() == 12
            assert pg.locator('.quick li a').first.get_attribute('href') == 'https://example.com/q'
            assert pg.locator('main .box').count() == 9, pg.locator('main .box').count()   # 7 channels + your rig + learn
            assert not errs, errs; ctx.close()
        T('quick hits show every item as a flat list; the rig channel is always there', t_quick)
        def t_perf():
            eds = [edition(f'2025-{(i//28)%12+1:02d}-{i%28+1:02d}', i+1, items=25) for i in range(200)]
            ctx, pg, errs = page({"editions": eds, "mode": "ok"}, 1440, 900); pg.wait_for_selector('#boot', state='detached', timeout=5000)
            ms = pg.evaluate("""() => { const t=performance.now(); for (let i=0;i<20;i++){ document.querySelectorAll('.md .col .box .head')[i%5].click(); } return (performance.now()-t)/20; }""")
            nodes = pg.evaluate('document.getElementsByTagName("*").length')
            subs = pg.evaluate('window.__subs')
            print(f'   perf[{B}]: 200 editions x 5x25 items, avg channel switch {ms:.1f} ms, DOM nodes {nodes}, subscriptions {subs}')
            assert ms < 100, ms; assert subs == 1, subs; ctx.close()
        T('perf: 200 large editions, channel switch < 100 ms, single subscription', t_perf)

        def t_freeze():
            ctx, pg, errs = page({"editions": [MALFORMED[4]], "mode": "ok"}); pg.wait_for_timeout(600)
            t0 = time.time(); pg.click('nav button[data-tab=learn]'); pg.click('nav button[data-tab=feed]'); dt = time.time() - t0
            assert dt < 2, f'{dt:.1f}s'; assert pg.locator('main .box').count() == 2, pg.locator('main .box').count()  # 1 valid section + the rig channel; lesson with num 1e9 is rejected
            assert 'Lundefined' not in pg.locator('main').inner_text(); assert not errs, errs; ctx.close()
        T('hostile lesson (num 1e9, 100k plan) and null sections: no freeze, valid sections still render', t_freeze)

        def t_stale():
            ctx, pg, errs = page(base); pg.wait_for_selector('#boot', state='detached', timeout=4000); pg.click('nav button[data-tab=sim]')
            pg.locator('.sim-lv').nth(1).click(); pg.get_by_role('button', name='RUN TEAM').click(); pg.get_by_role('button', name='SKIP').click()
            assert pg.locator('.sim-card.ok').count() == 1
            pg.get_by_role('button', name='CLEAR').click(); assert pg.locator('.sim-card.ok, .sim-card.fail').count() == 0, 'results must clear when the plan changes'
            pg.get_by_role('button', name='RESET PLAN').click()
            # winner-aware debrief: cut the plan so both runs succeed and solo wins
            for _ in range(9): pg.get_by_role('button', name='UNDO').click()
            for m in ['RUN SOLO', 'RUN TEAM']: pg.get_by_role('button', name=m).click(); pg.get_by_role('button', name='SKIP').click()
            v = pg.locator('.sim-verdict p').inner_text()
            assert 'Team wins' not in v or pg.locator('.sim-card.fail').count() == 1, v
            assert not errs, errs; ctx.close()
        T('SIM: editing the plan clears old results; debrief follows the actual winner', t_stale)

        def t_focus():
            ctx, pg, errs = page(base); pg.wait_for_selector('#boot', state='detached', timeout=4000); pg.click('nav button[data-tab=sim]')
            b2 = pg.locator('.sim-act', has_text='Turn pipe 1'); b2.focus(); pg.keyboard.press('Enter'); pg.keyboard.press('Enter')
            assert pg.locator('.sim-step').count() == 2, 'focus should stay on the action button'
            assert pg.evaluate('document.activeElement.textContent') == 'Turn pipe 1'
            assert pg.locator('.sim-step').first.get_attribute('aria-label').startswith('Remove step 1')
            pg.click('nav button[data-tab=feed]'); pg.locator('main .box .head').nth(1).focus(); pg.keyboard.press('Enter')
            assert pg.evaluate("document.activeElement.dataset.k") == 'sec-1'
            assert pg.locator('nav button[aria-current=page]').inner_text() == 'FEED'
            ctx.close()
        T('focus stays on the control after rebuilds; steps announce removal; nav has aria-current', t_focus)

        def t_tv():
            fx = {"editions": [edition('2026-12-01', 2, lesson=2, items=3, rich=True), edition('2026-11-30', 1)], "mode": "ok"}
            ctx, pg, errs = page(fx, w=1920, h=1080, reduced=True)
            pg.locator('[data-k=tvtop]').click()
            assert pg.locator('#tv[role=dialog]').is_visible()
            assert pg.evaluate('location.hash') == '#tv'
            on = pg.locator('.tv-ch[aria-checked=true]').count(); total = pg.locator('.tv-ch').count()
            assert total >= 5 and on >= 1, (on, total)
            first = pg.locator('.tv-h').inner_text()
            n0 = int(pg.locator('.tv-count').inner_text().split('/')[1].split()[0])
            pg.keyboard.press('ArrowRight'); assert pg.locator('.tv-h').inner_text() != first
            assert pg.locator('.tv-count').inner_text().startswith('STORY 2 /')
            pg.keyboard.press('ArrowLeft'); assert pg.locator('.tv-h').inner_text() == first
            pg.locator('.tv-ch[aria-checked=true]').first.click()
            n1 = int(pg.locator('.tv-count').inner_text().split('/')[1].split()[0]); assert n1 < n0, (n0, n1)
            pg.locator('[data-k=tv-pause]').click(); assert 'PAUSED' in pg.locator('.tv-state').inner_text()
            h = pg.locator('.tv-h').inner_text(); pg.wait_for_timeout(1500); assert pg.locator('.tv-h').inner_text() == h, 'paused stays put'
            pg.locator('[data-k=tv-pause]').click(); pg.locator('[data-k=tvpace-10]').click()
            assert pg.locator('[data-k=tvpace-10]').get_attribute('aria-pressed') == 'true'
            pg.wait_for_timeout(10700); assert pg.locator('.tv-h').inner_text() != h, 'advances after 10 s'
            assert pg.locator('.tv-stage').bounding_box()['height'] <= 1080
            rail = pg.locator('.tv-rail'); assert pg.evaluate('e=>e.scrollHeight<=e.clientHeight+1', rail.element_handle()), 'rail fits a 1080p screen'
            pg.reload(); pg.wait_for_timeout(600)
            assert pg.locator('#tv').count() == 1, '#tv opens TV mode on load'
            assert pg.locator('[data-k=tvpace-10]').get_attribute('aria-pressed') == 'true', 'pace remembered'
            assert pg.locator('.tv-ch[aria-checked=true]').count() == on - 1, 'channel choice remembered'
            pg.keyboard.press('Escape'); assert pg.locator('#tv').count() == 0 and pg.evaluate('location.hash') == ''
            assert pg.locator('#main').is_visible()
            assert not errs, errs; ctx.close()
        T('TV mode: opens from header, rotates, channels and pace persist, #tv deep link, Esc exits', t_tv)

        def t_skins():
            fx = {"editions": [edition('2026-12-01', 2, lesson=2, items=3, rich=True)], "mode": "ok"}
            ctx, pg, errs = page(fx, w=1440, h=900, reduced=True)
            assert pg.evaluate('document.documentElement.dataset.skin') is None, 'Neural is the default'
            pg.locator('[data-k=settings]').click()
            assert pg.locator('.setbox[role=dialog]').is_visible()
            assert pg.locator('.skin').count() == 3 and 'BTH' in pg.locator('.setbox').inner_text()
            assert pg.locator('[data-k=skin-neural]').get_attribute('aria-checked') == 'true'
            pg.locator('[data-k=skin-bth-campus]').click()
            assert pg.evaluate('document.documentElement.dataset.skin') == 'bth-campus'
            assert pg.locator('[data-k=skin-bth-campus]').get_attribute('aria-checked') == 'true'
            assert pg.locator('.seal').is_visible(), 'BTH seal shows in BTH skins'
            pg.keyboard.press('Escape'); assert pg.locator('.setdlg').count() == 0
            assert pg.evaluate('document.activeElement.id') == 'setchip', 'focus returns to the settings button'
            pg.reload(); pg.wait_for_timeout(500)
            assert pg.evaluate('document.documentElement.dataset.skin') == 'bth-campus', 'skin persists'
            pg.locator('[data-k=tvtop]').click(); assert pg.locator('#tv').is_visible()
            assert pg.evaluate("getComputedStyle(document.querySelector('.tv-rail')).backgroundColor") == 'rgb(5, 80, 100)'
            pg.keyboard.press('Escape')
            pg.locator('[data-k=settings]').click(); pg.locator('[data-k=skin-bth-harbour]').click(); pg.locator('[data-k=set-close]').click()
            assert pg.evaluate("getComputedStyle(document.body).backgroundColor") == 'rgb(4, 56, 74)'
            pg.locator('[data-k=settings]').click(); pg.locator('[data-k=skin-neural]').click(); pg.keyboard.press('Escape')
            assert pg.evaluate('document.documentElement.dataset.skin') is None and not pg.locator('.seal').is_visible()
            pg.evaluate("localStorage.setItem('nf.skin','<b>x')"); pg.reload(); pg.wait_for_timeout(400)
            assert pg.evaluate('document.documentElement.dataset.skin') is None, 'junk skin value ignored'
            assert not errs, errs; ctx.close()
        T('Settings: skins switch, persist, reach TV mode, junk ignored, focus returns', t_skins)

        b.close()
    srv.shutdown()

if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'chromium'
    for name in (['chromium', 'firefox', 'webkit'] if which == 'all' else [which]):
        try: run(name, only_smoke=(which == 'all' and name != 'chromium'))
        except Exception: traceback.print_exc(); record(f'[{name}] launch', False, 'browser failed to run')
    p = sum(1 for r in RESULTS if r[1]); f = len(RESULTS) - p
    print(f'\nTOTAL {len(RESULTS)}  PASS {p}  FAIL {f}')
    json.dump(RESULTS, open(os.path.join(OUT, 'results.json'), 'w'), indent=1)
    sys.exit(1 if f else 0)
