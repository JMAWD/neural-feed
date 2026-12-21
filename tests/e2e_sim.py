"""AGENT//SIM v2 browser tests (mocked db). Run: python3 tests/e2e_sim.py [chromium|firefox|webkit]"""
import json, sys, os, time, traceback
sys.path.insert(0, os.path.dirname(__file__))
import e2e
from playwright.sync_api import sync_playwright

RAF_PROBE = """(() => { window.__raf = 0; const o = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => { window.__raf++; return o(cb); }; })();"""
SHORT = ['Cart in', 'Turn pipe 1', 'Open valve', 'Close valve', 'Next cart', 'Open valve', 'Close valve', 'Empty cart 1']
CALLS = {k: {'setup': 'team', 'reason': 'split'} for k in ['short', 'long', 'twin', 'leak', 'tangle']}
R = []
def rec(n, ok, d=''):
    R.append((n, ok, d)); print(('PASS ' if ok else 'FAIL ') + n + ((' -- ' + d) if d else ''), flush=True)

def main(bn):
    srv, port = e2e.serve(); url = f'http://127.0.0.1:{port}/index.html'
    fx = {"editions": [e2e.edition('2026-11-30', 1)], "mode": "ok"}
    with sync_playwright() as p:
        b = getattr(p, bn).launch()
        def open_sim(w=390, h=844, reduced=False, storage=None, ctx=None, intro=False, nocalls=False):
            ctx = ctx or b.new_context(viewport={'width': w, 'height': h}, reduced_motion='reduce' if reduced else 'no-preference')
            ctx.route('**/fonts.g*/**', lambda r: r.abort())
            pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'font' not in m.text and 'ERR_' not in m.text else None)
            pg.add_init_script(RAF_PROBE); mock = e2e.MOCK % json.dumps(fx)
            if nocalls: mock = mock.replace("if(!localStorage.getItem('agentsim.calls'))", 'if(false)')
            pg.add_init_script(mock)
            if storage is not None: pg.add_init_script('try{%s}catch(e){}' % ''.join(f'localStorage.setItem({json.dumps(k)},{json.dumps(v)});' for k, v in storage.items()))
            elif not intro: pg.add_init_script("try{localStorage.setItem('agentsim.intro','1')}catch(e){}")
            if storage is None or 'agentsim.calls' not in (storage or {}):
                if not nocalls: pg.add_init_script("try{if(!localStorage.getItem('agentsim.calls'))localStorage.setItem('agentsim.calls',%s)}catch(e){}" % json.dumps(json.dumps(CALLS)))
            pg.goto(url)
            if not reduced: pg.wait_for_selector('#boot', state='detached', timeout=6000)
            else: pg.wait_for_timeout(300)
            pg.click('nav button[data-tab=sim]'); pg.wait_for_timeout(150)
            return ctx, pg, errs
        def build_short(pg):
            for t in SHORT: pg.locator('.sim-act', has_text=t).first.click()
        def T(name, fn):
            try: fn()
            except Exception as e: rec(f'[{bn}] {name}', False, (str(e).splitlines() or [''])[0][:220]); return
            rec(f'[{bn}] {name}', True)

        def t_intro():
            ctx, pg, errs = open_sim(intro=True)
            assert pg.locator('.sim-intro').count() == 1, 'intro should show on first visit'
            pg.get_by_role('button', name='GOT IT').click(); assert pg.locator('.sim-intro').count() == 0
            pg.reload(); pg.wait_for_selector('#boot', state='detached', timeout=6000); pg.click('nav button[data-tab=sim]')
            assert pg.locator('.sim-intro').count() == 0, 'dismissal should persist'
            pg.get_by_role('button', name='HOW IT WORKS').click(); assert pg.locator('.sim-intro').count() == 1
            assert not errs, errs; ctx.close()
        T('intro shows once, GOT IT persists across reload, HOW IT WORKS reopens it', t_intro)

        def t_objectives2():
            ctx, pg, errs = open_sim(); build_short(pg)
            n = pg.locator('.sim-obj li').count(); assert n == 5, f'short job has 2 fills + 1 empty + valve + floor = 5, got {n}'
            pg.get_by_role('button', name='RUN TEAM').click(); pg.get_by_role('button', name='SKIP').click()
            st = pg.eval_on_selector_all('.sim-obj li', 'ls => ls.map(l => l.className)')
            assert st == ['ok'] * 5, st
            assert 'COMPLETE' in pg.locator('.stage-cap').inner_text()
            pg.locator('.sim-lv').nth(1).click(); pg.get_by_role('button', name='RUN SOLO').click(); pg.get_by_role('button', name='SKIP').click()
            st = pg.eval_on_selector_all('.sim-obj li', 'ls => ls.map(l => l.className)')
            assert 'fail' in st and 'todo' not in st, st
            cap = pg.locator('.stage-cap').inner_text(); assert 'FAILED' in cap and 'context limit at step 15' in cap, cap
            why = pg.locator('.sim-card.fail .sim-why').inner_text()
            assert 'already full' in why and 'empty cart 1 at the end' in why, why
            assert not errs, errs; ctx.close()
        T('objectives: 5 for short job, all ticked after a good run; long plant solo marks failures and explains why', t_objectives2)

        def t_lesson():
            ctx, pg, errs = open_sim(); build_short(pg)
            for m in ['RUN SOLO', 'RUN TEAM']: pg.get_by_role('button', name=m).click(); pg.get_by_role('button', name='SKIP').click()
            assert 'SOLO WINS' in pg.locator('.sim-win').inner_text()
            assert pg.locator('.crow').count() == 4
            pg.get_by_role('button', name='OPEN LESSON 1 ›').click(); pg.wait_for_timeout(150)
            assert pg.locator('nav button[aria-current=page]').inner_text() == 'LEARN'
            assert pg.locator('.lesson').count() == 1, 'lesson 1 should be open'
            assert not errs, errs; ctx.close()
        T('debrief: SOLO WINS on short job, 4 comparison rows, Open lesson jumps to Learn with lesson 1 open', t_lesson)

        def t_speed():
            times = {}
            for s in (1, 4):
                ctx, pg, errs = open_sim(); build_short(pg)
                pg.locator(f'[data-k=speed-{s}]').click(); t0 = time.time(); pg.get_by_role('button', name='RUN TEAM').click()
                pg.wait_for_selector('.sim-card.ok', timeout=30000); times[s] = time.time() - t0; ctx.close()
            print(f'   speed[{bn}]: 1x {times[1]:.1f}s, 4x {times[4]:.1f}s')
            assert times[4] < times[1] * 0.5, times
        T('speed 4x runs the short job in under half the 1x time', t_speed)

        def t_marks():
            ctx, pg, errs = open_sim(); build_short(pg); pg.get_by_role('button', name='RUN TEAM').click(); pg.get_by_role('button', name='SKIP').click()
            pg.reload(); pg.wait_for_selector('#boot', state='detached', timeout=6000); pg.click('nav button[data-tab=sim]')
            assert 'T ✓' in pg.locator('.sim-lv').first.inner_text(), pg.locator('.sim-lv').first.inner_text()
            ctx.close()
        T('mission result badges persist across reload', t_marks)

        def t_canvas():
            ctx, pg, errs = open_sim(); build_short(pg)
            def sig():
                return pg.evaluate("""() => { const c = document.querySelector('.sim-canvas'); const g = c.getContext('2d'); const d = g.getImageData(0, 0, c.width, c.height).data;
                  let s = 0, lit = 0; for (let i = 0; i < d.length; i += 64) { s += d[i] * 3 + d[i+1] * 7 + d[i+2]; if (d[i+1] > 120) lit++; } return [s, lit, c.width, c.height]; }""")
            a = sig(); assert a[2] > 300 and a[3] > 150, a; assert a[1] > 50, f'canvas looks blank: {a}'
            pg.get_by_role('button', name='RUN TEAM').click(); pg.wait_for_timeout(1800); b1 = sig(); pg.wait_for_timeout(700); b2 = sig()
            assert b1[0] != b2[0], 'canvas should animate during a run'
            w = pg.evaluate("document.querySelector('.sim-canvas').getBoundingClientRect().width"); hw = pg.evaluate("document.querySelector('.sim-plant').clientWidth")
            assert abs(w - hw) < 2, (w, hw); assert not errs, errs; ctx.close()
        T('canvas: draws the plant, animates during a run, fills its container', t_canvas)

        def t_hidden():
            ctx, pg, errs = open_sim(); build_short(pg); pg.get_by_role('button', name='RUN TEAM').click(); pg.wait_for_timeout(1200)
            pg.click('nav button[data-tab=feed]'); pg.wait_for_timeout(2500); pg.click('nav button[data-tab=sim]')
            pg.wait_for_selector('.sim-card.ok', timeout=30000)
            assert pg.locator('.sim-step.now').count() == 0; assert not errs, errs; ctx.close()
        T('leaving the SIM tab mid-run and coming back: the run still completes', t_hidden)

        def t_resize():
            ctx, pg, errs = open_sim(); build_short(pg); pg.get_by_role('button', name='RUN TEAM').click(); pg.wait_for_timeout(1500)
            pg.set_viewport_size({'width': 1440, 'height': 900}); pg.wait_for_timeout(600)
            w = pg.evaluate("document.querySelector('.sim-canvas').getBoundingClientRect().width"); hw = pg.evaluate("document.querySelector('.sim-plant').clientWidth")
            assert abs(w - hw) < 2, (w, hw)
            pg.wait_for_selector('.sim-card.ok', timeout=30000); assert not errs, errs; ctx.close()
        T('resizing phone to desktop mid-run: canvas follows, run completes, no errors', t_resize)

        def t_double():
            ctx, pg, errs = open_sim(); build_short(pg)
            pg.locator('[data-k=run-team]').dblclick(); pg.wait_for_timeout(200)
            assert pg.locator('[data-k=skip]').count() == 1
            pg.get_by_role('button', name='SKIP').click()
            assert pg.locator('.sim-card.ok').count() == 1 and pg.locator('.sim-card.idle').count() == 1
            assert not errs, errs; ctx.close()
        T('double-clicking RUN starts one run only', t_double)

        def t_tamper():
            ctx, pg, errs = open_sim(storage={'agentsim.intro': '{"x":1}', 'agentsim.res': json.dumps({"short": {"solo": "<img src=x onerror=window.__xss=1>", "team": None}, "__proto__": {"polluted": True}, "long": "garbage"})})
            assert pg.evaluate('window.__xss') is None; assert pg.evaluate('({}).polluted') is None
            assert pg.locator('.sim-lv').count() == 5
            ctx.close()
            ctx, pg, errs2 = open_sim(storage={'agentsim.res': '{not json'})
            assert pg.locator('.sim-lv').count() == 5; ctx.close()
            for bad in ('"abc"', '5', 'true', '[1,2]', '{"long":"x","short":[1]}'):
                ctx, pg, e3 = open_sim(storage={'agentsim.res': bad}); pg.locator('.sim-lv').nth(1).click()
                pg.get_by_role('button', name='RUN TEAM').click(); pg.get_by_role('button', name='SKIP').click()
                assert pg.locator('.sim-card.ok').count() == 1, f'game stuck with stored {bad}'
                assert not pg.locator('.sim-lv').nth(0).is_disabled(), f'missions stay locked with stored {bad}'
                assert not e3, (bad, e3); ctx.close()
            assert not errs and not errs2, (errs, errs2)
        T('tampered or corrupt localStorage: no script runs, no prototype pollution, game still loads', t_tamper)

        def t_tamper_calls():
            for bad in ('"abc"', '[1]', '{"short":{"setup":"<b>x</b>","reason":"small"},"long":{"setup":"team","reason":"nope"}}', '{not json'):
                ctx, pg, e = open_sim(storage={'agentsim.intro': '1', 'agentsim.calls': bad, 'agentsim.setup': '{"state":"x","done":7}'})
                assert pg.locator('.sim-call:not(.locked)').count() == 1, f'call panel should show with stored {bad}'
                assert pg.locator('.sim-tog[aria-checked=false]').count() == 0, 'junk setup should fall back to recommended'
                assert not e, (bad, e); ctx.close()
        T('tampered calls and setup in localStorage fall back safely', t_tamper_calls)

        def t_call_flow():
            ctx, pg, errs = open_sim(nocalls=True)
            pg.locator('.sim-lv').nth(1).click()
            assert pg.locator('[data-k=run-team]').is_disabled(), 'runs wait for a call'
            assert 'Make your call first' in pg.locator('.sim-ctrl').inner_text()
            assert pg.locator('[data-k=call-lock]').is_disabled()
            pg.locator('[data-k=call-team]').click(); pg.locator('[data-k=reason-split]').click(); pg.locator('[data-k=call-lock]').click()
            assert pg.locator('.sim-call.locked').count() == 1 and not pg.locator('[data-k=run-team]').is_disabled()
            pg.get_by_role('button', name='RUN SOLO').click(); pg.get_by_role('button', name='SKIP').click()
            assert pg.locator('.sim-cres').count() == 0, 'call is only scored after both runs'
            pg.get_by_role('button', name='RUN TEAM').click(); pg.get_by_role('button', name='SKIP').click()
            txt = pg.locator('.sim-cres').inner_text(); assert '1/2' in txt and 'context' in txt.lower(), txt
            assert pg.locator('.sim-forreal pre').count() == 1 and 'folder-refactor' in pg.locator('.sim-forreal').inner_text()
            assert pg.locator('.sim-res .sim-rules').count() == 1
            assert 'YOUR CALLS 1/10' in pg.locator('.sim-score').inner_text()
            pg.reload(); pg.wait_for_selector('#boot', state='detached', timeout=6000); pg.click('nav button[data-tab=sim]')
            assert 'YOUR CALLS 1/10' in pg.locator('.sim-score').inner_text(), 'score persists'
            assert 'CALL 1/2' in pg.locator('.sim-lv').nth(1).inner_text()
            pg.locator('.sim-lv').nth(2).click(); pg.locator('[data-k=call-skip]').click()
            assert not pg.locator('[data-k=run-team]').is_disabled(), 'skipping the call unlocks the runs'
            assert not errs, errs; ctx.close()
        T('make a call, lock it, runs unlock, scored after both runs, persists', t_call_flow)

        def t_setup():
            ctx, pg, errs = open_sim(w=1400, h=900)
            pg.locator('.sim-lv').nth(1).click()
            assert pg.locator('.sim-role').count() == 4, pg.locator('.sim-role').count()
            pg.get_by_role('button', name='RUN TEAM').click(); pg.get_by_role('button', name='SKIP').click()
            assert pg.locator('.sim-card.ok').count() == 1
            pg.locator('[data-k=setup-scoped]').click()
            assert pg.locator('[data-k=setup-scoped]').get_attribute('aria-checked') == 'false'
            assert pg.locator('.sim-card.ok').count() == 0, 'changing setup clears the team result'
            pg.get_by_role('button', name='RUN TEAM').click(); pg.get_by_role('button', name='SKIP').click()
            assert 'FAILED' in pg.locator('.stage-cap').inner_text()
            pg.get_by_role('button', name='RUN SOLO').click(); pg.get_by_role('button', name='SKIP').click()
            v = pg.locator('.sim-verdict').inner_text(); assert 'how it was set up' in v, v
            pg.locator('[data-k=setup-reset]').click(); assert pg.locator('.sim-tog[aria-checked=false]').count() == 0
            pg.locator('[data-k=setup-insp]').click(); pg.locator('.sim-lv').nth(3).click()
            assert 'inspect' in pg.locator('.sim-roster').inner_text().lower() and 'Inspector' not in pg.locator('.sim-roster').inner_text()
            pg.get_by_role('button', name='RUN TEAM').click(); pg.get_by_role('button', name='SKIP').click()
            assert 'FAILED' in pg.locator('.stage-cap').inner_text()
            assert not errs, errs; ctx.close()
        T('team setup: toggles change the roster, break the team, and explain why', t_setup)

        def t_tangle():
            ctx, pg, errs = open_sim()
            pg.locator('.sim-lv').nth(4).click()
            pg.get_by_role('button', name='RUN SOLO').click(); pg.get_by_role('button', name='SKIP').click()
            pg.get_by_role('button', name='RUN TEAM').click(); pg.get_by_role('button', name='SKIP').click()
            assert 'SOLO WINS' in pg.locator('.sim-win').inner_text()
            assert 'lost information' in pg.locator('.sim-card.fail').inner_text()
            assert not errs, errs; ctx.close()
        T('Tangled line: the team loses', t_tangle)

        def t_idle():
            ctx, pg, errs = open_sim(); build_short(pg); pg.get_by_role('button', name='RUN TEAM').click(); pg.get_by_role('button', name='SKIP').click()
            assert pg.locator('.sim-canvas').get_attribute('data-running') == '1', 'loop should run right after a run (settling)'
            pg.wait_for_timeout(3500)
            assert pg.locator('.sim-canvas').get_attribute('data-running') == '0', 'game animation loop should stop after the run settles'
            ctx.close()
        T('after a run ends, the game animation loop stops (no idle CPU drain from the game)', t_idle)

        def t_perf():
            ctx, pg, errs = open_sim(1440, 900); pg.locator('.sim-lv').nth(1).click()
            pg.locator('[data-k=speed-4]').click(); pg.get_by_role('button', name='RUN TEAM').click()
            fps = pg.evaluate("""() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(n / ((performance.now() - t0) / 1000)); }; requestAnimationFrame(f); })""")
            pg.wait_for_selector('.sim-card.ok', timeout=40000)
            heap0 = pg.evaluate('performance.memory ? performance.memory.usedJSHeapSize : 0')
            for _ in range(6): pg.get_by_role('button', name='RUN SOLO').click(); pg.get_by_role('button', name='SKIP').click(); pg.get_by_role('button', name='RUN TEAM').click(); pg.get_by_role('button', name='SKIP').click()
            pg.wait_for_timeout(300); heap1 = pg.evaluate('performance.memory ? performance.memory.usedJSHeapSize : 0')
            print(f'   perf[{bn}]: {fps:.0f} fps during a 4x Long plant run (headless, software rendering); heap {heap0/1e6:.1f} MB -> {heap1/1e6:.1f} MB after 12 more runs')
            assert fps > 20, fps
            if heap0: assert heap1 - heap0 < 15e6, (heap0, heap1)
            assert not errs, errs; ctx.close()
        T('performance: smooth frame rate during a run; no heap growth across 12 runs', t_perf)

        def t_keyboard():
            ctx, pg, errs = open_sim()
            pg.locator('.sim-act', has_text='Cart in').first.focus()
            for _ in range(3): pg.keyboard.press('Enter')
            assert pg.locator('.sim-step').count() == 3
            assert pg.evaluate('document.activeElement.dataset.k') == 'act-Cart in'
            pg.locator('[data-k=run-team]').focus(); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
            assert pg.evaluate('document.activeElement.dataset.k') == 'skip', pg.evaluate('document.activeElement.dataset.k')
            pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
            assert pg.evaluate('document.activeElement.dataset.k') in ('run-team', 'run-solo'), pg.evaluate('document.activeElement.dataset.k')
            assert not errs, errs; ctx.close()
        T('keyboard: add steps, run, skip and land back on a run button without losing focus', t_keyboard)

        def t_rm():
            ctx, pg, errs = open_sim(reduced=True); pg.locator('.sim-lv').nth(3).click(); pg.get_by_role('button', name='RUN SOLO').click()
            assert pg.locator('.sim-card.fail').count() == 1; assert 'crack' in pg.locator('.sim-why').inner_text()
            assert pg.evaluate('window.__raf') < 5, pg.evaluate('window.__raf'); assert not errs, errs; ctx.close()
        T('reduced motion: results instantly, no animation loop, leak failure explained', t_rm)

        def t_twin():
            ctx, pg, errs = open_sim(1440, 900); pg.locator('.sim-lv').nth(2).click()
            assert pg.locator('.sim-lane').count() == 2
            for m in ['RUN SOLO', 'RUN TEAM']: pg.get_by_role('button', name=m).click(); pg.get_by_role('button', name='SKIP').click()
            assert 'TEAM WINS' in pg.locator('.sim-win').inner_text()
            assert 'A: ' in pg.evaluate("document.querySelector('.sim-log').textContent")
            assert not errs, errs; ctx.close()
        T('twin lines: both lines in the palette, TEAM WINS, log lines carry the line prefix', t_twin)

        def t_verdicts():
            ctx, pg, errs = open_sim(1440, 900)
            for i, exp in ((1, 'TEAM WINS'), (3, 'TEAM WINS')):
                pg.locator('.sim-lv').nth(i).click()
                for m in ['RUN SOLO', 'RUN TEAM']: pg.get_by_role('button', name=m).click(); pg.get_by_role('button', name='SKIP').click()
                assert exp in pg.locator('.sim-win').inner_text(), (i, pg.locator('.sim-win').inner_text())
                assert pg.locator('.sim-take').count() == 1
            assert 'crack' in pg.locator('.sim-card.fail .sim-why').inner_text()
            assert not errs, errs; ctx.close()
        T('long plant and hidden leak: TEAM WINS with the real-world rule; leak failure names the crack', t_verdicts)

        def t_announce():
            ctx, pg, errs = open_sim(); pg.get_by_role('button', name='HINT').click(); pg.wait_for_timeout(150)
            assert 'Hint:' in pg.locator('.sim-stage [role=status]').inner_text()
            build_short(pg); pg.get_by_role('button', name='RUN TEAM').click(); pg.get_by_role('button', name='SKIP').click(); pg.wait_for_timeout(150)
            assert 'team run complete' in pg.locator('.sim-stage [role=status]').inner_text()
            ctx.close()
        T('screen readers hear the hint and the run result', t_announce)

        def t_speedfocus():
            ctx, pg, errs = open_sim(); build_short(pg); pg.locator('[data-k=speed-2]').focus(); pg.keyboard.press('Enter')
            assert pg.evaluate('document.activeElement.dataset.k') == 'speed-2'
            assert pg.locator('[data-k=speed-2]').get_attribute('aria-pressed') == 'true'; ctx.close()
        T('speed buttons keep keyboard focus', t_speedfocus)

        def t_scroll():
            ctx, pg, errs = open_sim(); build_short(pg); pg.get_by_role('button', name='RUN TEAM').click(); pg.wait_for_timeout(800)
            pg.evaluate('window.scrollTo(0, document.body.scrollHeight)'); pg.wait_for_timeout(400)
            vis = pg.evaluate("(() => { const r = document.querySelector('.sim-canvas').getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; })()")
            assert not vis, 'stage should be scrolled out of view for this test'
            pg.wait_for_selector('.sim-card.ok', timeout=20000)
            assert not errs, errs; ctx.close()
        T('run keeps going while the stage is scrolled out of view (phone)', t_scroll)
        b.close()
    srv.shutdown()

if __name__ == '__main__':
    bn = sys.argv[1] if len(sys.argv) > 1 else 'chromium'
    try: main(bn)
    except Exception: traceback.print_exc(); rec(f'[{bn}] harness', False, 'crashed')
    p = sum(1 for r in R if r[1]); print(f'\nTOTAL {len(R)}  PASS {p}  FAIL {len(R) - p}')
    sys.exit(1 if len(R) - p else 0)
