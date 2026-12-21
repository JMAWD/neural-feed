import sys,json,os;sys.path.insert(0,os.path.dirname(__file__))
import e2e
from playwright.sync_api import sync_playwright
_root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AXE=open(os.environ.get('AXE_PATH') or next(p for p in [os.path.join(_root,'node_modules/axe-core/axe.min.js'),'/tmp/node_modules/axe-core/axe.min.js'] if os.path.exists(p))).read()
srv,port=e2e.serve();out={}
with sync_playwright() as p:
  b=p.chromium.launch()
  for skin in ('neural','bth-campus','bth-harbour'):
   for w in (390,1440):
     ctx=b.new_context(viewport={'width':w,'height':900});pg=ctx.new_page()
     pg.add_init_script("try{localStorage.setItem('nf.skin','%s')}catch(e){}"%skin)
     pg.add_init_script(e2e.MOCK%json.dumps({"editions":[e2e.edition('2026-11-30',1)],"mode":"ok"}));pg.goto(f'http://127.0.0.1:{port}/index.html');pg.wait_for_selector('#boot',state='detached',timeout=4000)
     for tab in ['feed','learn','sim','archive']:
       pg.click(f'nav button[data-tab={tab}]');pg.wait_for_timeout(700);pg.add_script_tag(content=AXE)
       r=pg.evaluate("async()=>{const r=await axe.run(document,{runOnly:['wcag2a','wcag2aa']});return r.violations.map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,ex:v.nodes[0].target.join(' '),msg:(v.nodes[0].failureSummary||'').slice(0,160)}))}")
       out[f'{skin}-{w}-{tab}']=r
     pg.click('[data-k=tvtop]');pg.wait_for_timeout(900)
     out[f'{skin}-{w}-tv']=pg.evaluate("async()=>{const r=await axe.run(document,{runOnly:['wcag2a','wcag2aa']});return r.violations.map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,ex:v.nodes[0].target.join(' '),msg:(v.nodes[0].failureSummary||'').slice(0,160)}))}")
     ctx.close()
for k,v in out.items(): print(k, [(x['id'],x['impact'],x['n'],x['ex']) for x in v] or 'clean')
sys.exit(1 if any(out.values()) else 0)
json.dump(out,open(os.path.join(e2e.OUT,'axe.json'),'w'),indent=1)
