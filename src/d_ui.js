
/* ---------- icons ---------- */
const ICONS={
 CART_IN:[['p','M3 7h2l2.2 8.5h9.6L19 9.5H7.2'],['c',9,19,1.6],['c',16.5,19,1.6]],
 NEXT:[['p','M2 7h2l2 7.5h8.5L16 9H6.4'],['p','M16.5 16h5M19.5 13.5l2.5 2.5-2.5 2.5'],['c',8,19,1.5],['c',13.5,19,1.5]],
 ROT:[['p','M19.5 12a7.5 7.5 0 1 1-2.2-5.3'],['p','M19.5 4.5v4h-4']],
 OPEN:[['c',12,12,7.5],['p','M12 4.5v15M4.5 12h15'],['c',12,12,2]],
 CLOSE:[['c',12,12,7.5],['p','M6.7 6.7l10.6 10.6']],
 DUMP:[['p','M4 9h13l-1.6 9H5.6z'],['p','M17.5 10.5l3.5-2.5'],['p','M20 13.5v3M18.5 15h3']],
 INSPECT:[['c',10.5,10.5,6],['p','M15 15l5.5 5.5']]};
function icon(t){const s=sv('svg',{viewBox:'0 0 24 24',width:18,height:18,fill:'none',stroke:'currentColor','stroke-width':1.9,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'});ICONS[t].forEach(p=>{if(p[0]==='p')sv('path',{d:p[1]},s);else sv('circle',{cx:p[1],cy:p[2],r:p[3]},s);});return s;}

/* ---------- UI ---------- */
function mount(root){
 const raw=store.get('agentsim.res');const saved={};if(raw&&typeof raw==='object'&&!Array.isArray(raw))LEVELS.forEach(L=>{const v=raw[L.id];if(v&&typeof v==='object'&&!Array.isArray(v)){const o={};if(typeof v.solo==='boolean')o.solo=v.solo;if(typeof v.team==='boolean')o.team=v.team;saved[L.id]=o;}});
 const rc=store.get('agentsim.calls');const calls={};if(rc&&typeof rc==='object'&&!Array.isArray(rc))LEVELS.forEach(L=>{const v=rc[L.id];if(v&&typeof v==='object'&&(v.setup==='solo'||v.setup==='team')&&REASONS.some(r=>r[0]===v.reason))calls[L.id]={setup:v.setup,reason:v.reason,done:v.done===true};});
 const G={setup:normSetup(store.get('agentsim.setup')),draft:{},skipped:{},lv:0,plans:{},res:{},running:false,timer:null,mode:null,sim:null,frameIdx:-1,speed:1,shown:null,log:[],intro:!store.get('agentsim.intro')};
 LEVELS.forEach(lv=>{G.plans[lv.id]=lv.prefill?autoPlan(lv):[];G.res[lv.id]={};});
 const lv=()=>LEVELS[G.lv];
 // skeleton
 const howBtn=el('button',{type:'button',class:'sim-how','data-k':'how',onclick:()=>{G.intro=!G.intro;drawIntro();}},'HOW IT WORKS');
 const introBox=el('div',{class:'sim-intro-wrap'});
 const lvBox=el('div',{class:'sim-levels',role:'group','aria-label':'Missions'});
 const mission=el('section',{class:'sim-mission'});
 const host=el('div',{class:'sim-plant'});
 const hud=el('div',{class:'stage-hud'});
 const cap=el('div',{class:'stage-cap','aria-live':'off'});
 const sr=el('div',{class:'sr-only',role:'status','aria-live':'polite'});
 const announce=t=>{sr.textContent='';setTimeout(()=>{sr.textContent=t;},50);};
 const stageBox=el('div',{class:'sim-stage'},host,hud,cap,sr);
 const runBar=el('div',{class:'sim-ctrl'});
 const callBox=el('section',{class:'sim-call'});
 const setupBox=el('section',{class:'sim-setup'});
 const scoreBox=el('span',{class:'sim-score mono','aria-live':'polite'});
 const resBox=el('div',{class:'sim-res','aria-live':'polite'});
 const progHead=el('div',{class:'sim-prog-head'});
 const planBox=el('div',{class:'sim-plan'});
 const editBar=el('div',{class:'sim-edit'});
 const palBox=el('div',{class:'sim-pal'});
 const logBox=el('div',{class:'sim-log mono',role:'log','aria-live':'off','aria-label':'Run log'});
 root.replaceChildren(
  el('div',{class:'sim-head'},el('div',null,el('span',{class:'lab mono'},'AGENT//SIM'),el('h2',{class:'pane-title'},'You are the orchestrator'),el('p',{class:'sim-sub'},'Make the call: one agent or a team? Set up the team, run the same program both ways, and see if you were right. The skill is knowing when a team pays off.')),el('div',{class:'sim-headr'},scoreBox,howBtn)),
  introBox,lvBox,
  el('div',{class:'sim-grid'},
   mission,
   el('div',{class:'sim-col-stage'},stageBox,callBox,runBar,setupBox,resBox,el('details',{class:'sim-logwrap'},el('summary',null,'Full run log'),logBox)),
   el('div',{class:'sim-col-prog'},el('section',{class:'sim-panel'},progHead,planBox,editBar),el('section',{class:'sim-panel'},el('div',{class:'sim-prog-head'},el('span',{class:'lab mono'},'ACTIONS'),el('span',{class:'sim-note'},'Tap to add a step. Each action belongs to one agent.')),palBox))));
 const stage=makeStage(host);
 if('IntersectionObserver' in window){new IntersectionObserver(es=>es.forEach(e=>stage.setVisible(e.isIntersecting))).observe(host);}

 /* --- intro --- */
 function drawIntro(){howBtn.setAttribute('aria-expanded',String(G.intro));
  if(!G.intro){introBox.replaceChildren();return;}
  const step=(n,h,p)=>el('div',{class:'sim-istep'},el('span',{class:'mono sim-inum'},n),el('b',null,h),el('span',null,p));
  const key=(sw,h,p)=>el('div',{class:'sim-key'},sw,el('span',null,el('b',null,h),' ',p));
  introBox.replaceChildren(el('section',{class:'sim-intro'},
   el('div',{class:'sim-isteps'},step('01','Make your call','Before you run anything, pick one agent or a team, and say why. You score for the right setup and the right reason.'),
    step('02','Set up the team','Choose what goes in each brief, what each agent can see, and who checks the work. A badly set up team fails even on a job made for teams.'),
    step('03','Run it twice','RUN SOLO gives every step to one agent. RUN TEAM gives each step to its specialist. Same program, same plant.'),
    step('04','Compare and take it home','Time, tokens and mistakes side by side, then the same setup for real agents.')),
   ruleCard(),
   el('div',{class:'sim-keys'},el('span',{class:'lab mono'},'HOW THE GAME MAPS TO REAL AGENTS'),
    key(el('i',{class:'sw ring','aria-hidden':'true'}),'Ring around a drone','is its context window. Past the limit it starts forgetting steps.'),
    key(el('i',{class:'sw brief','aria-hidden':'true'}),'BRIEF packet','is a hand-off between agents. It costs time and tokens every time.'),
    key(el('i',{class:'sw tok','aria-hidden':'true'}),'Tokens','grow with how much each agent has to re-read on every step.'),
    key(el('i',{class:'sw insp','aria-hidden':'true'}),'Inspector','is a review agent: fresh eyes on work it did not do.')),
   el('button',{type:'button',class:'btn','data-k':'gotit',onclick:()=>{G.intro=false;store.set('agentsim.intro',1);drawIntro();}},'GOT IT')));}

 /* --- missions --- */
 function drawLevels(){lvBox.replaceChildren(...LEVELS.map((L,i)=>{const r=Object.assign({},saved[L.id]||{},flags(G.res[L.id]));
  const mark=m=>el('span',{class:'sim-mark '+(r[m]===true?'ok':r[m]===false?'fail':'')},(m==='solo'?'S':'T')+(r[m]===true?' ✓':r[m]===false?' ✕':' ·'));
  return el('button',{type:'button','data-k':'lv-'+i,'aria-pressed':String(i===G.lv),class:'sim-lv'+(i===G.lv?' on':''),disabled:G.running?true:null,onclick:()=>{G.lv=i;reset();}},
   el('span',{class:'mono sim-lvn'},'MISSION 0'+(i+1)),el('span',{class:'sim-lvname'},L.name),el('span',{class:'sim-lvreal'},L.real),
   el('span',{class:'sim-lvfoot'},el('span',{class:'mono sim-lvl'},'LESSON '+L.lesson),el('span',{class:'sim-marks'},mark('solo'),mark('team'),callMark(L))));}));drawScore();}
 function callMark(L){const c=calls[L.id];if(!c||!c.done)return null;const n=(c.setup===L.expect)+(c.reason===L.reason);return el('span',{class:'sim-mark call '+(n===2?'ok':n===0?'fail':'half')},'CALL '+n+'/2');}
 function drawScore(){let n=0,m=0;LEVELS.forEach(L=>{const c=calls[L.id];if(c&&c.done){n+=(c.setup===L.expect)+(c.reason===L.reason);}m+=2;});scoreBox.textContent='YOUR CALLS '+n+'/'+m;}
 const flags=r=>{const o={};if(r.solo)o.solo=r.solo.ok;if(r.team)o.team=r.team.ok;return o;};
 function objectives(lanes,final){const L=lv(),items=[];const pre=li=>L.lanes.length>1?['A','B'][li]+' · ':'';
  L.lanes.forEach((ln,li)=>{const s=lanes[li];ln.fill.forEach(k=>items.push({t:pre(li)+'Fill cart '+(k+1),st:s.carts[k].full?'ok':'todo'}));
   ln.dump.forEach(k=>items.push({t:pre(li)+'Empty cart '+(k+1)+' at the end',st:s.carts[k].dumped&&s.carts[k].fill===0?'ok':(final?'fail':'todo')}));});
  const open=lanes.some(s=>s.open),sp=lanes.reduce((a,s)=>a+s.spill,0);
  items.push({t:'Valve closed at the end',st:final?(open?'fail':'ok'):'todo'});items.push({t:'No liquid on the floor',st:sp?'fail':(final?'ok':'todo')});
  if(final)items.forEach(x=>{if(x.st==='todo')x.st='fail';});return items;}
 function drawMission(lanes,final){const L=lv();const obj=objectives(lanes||initLanes(L),!!final);
  mission.replaceChildren(el('div',{class:'sim-mhead'},el('span',{class:'lab mono'},'MISSION 0'+(G.lv+1)+' · LESSON '+L.lesson),el('h3',null,L.name),el('p',{class:'sim-real'},L.real)),
   el('p',{class:'sim-story'},L.story),
   el('div',{class:'sim-obj'},el('span',{class:'lab mono'},'OBJECTIVES'),el('ul',null,obj.map(o=>el('li',{class:o.st},el('i',{'aria-hidden':'true'},o.st==='ok'?'✓':o.st==='fail'?'✕':''),el('span',null,o.t),el('span',{class:'sr-only'},o.st==='ok'?' (done)':o.st==='fail'?' (failed)':' (to do)'))))));}

 /* --- HUD + caption --- */
 function drawHud(fr){const m=G.mode;const stat=(k,v,cls)=>el('span',{class:'hstat '+(cls||'')},el('small',null,k),el('b',{class:'mono'},v));
  if(!m){hud.replaceChildren(el('span',{class:'htag'},'STANDBY'),el('span',{class:'hstats'},stat('STEPS',String(G.plans[lv().id].length))));return;}
  const kids=[el('span',{class:'htag '+m},m==='solo'?'SOLO RUN':'TEAM RUN')];const st=[stat('TIME',fr?fr.time.toFixed(1):'0.0'),stat('TOKENS',fr?fmt(fr.tokens):'0'),stat('MISTAKES',String(fr?fr.errors:0),fr&&fr.errors?'bad':'')];
  if(m==='solo'){const c=fr?fr.ctx:0;st.push(el('span',{class:'hstat ctx'+(c>CAP?' bad':'')},el('small',null,'CONTEXT'),el('b',{class:'mono'},c+'/'+CAP),el('span',{class:'hbar'},el('i',{style:'width:'+Math.min(100,c/CAP*100).toFixed(0)+'%'}))));}
  else{const n=new Set(G.plans[lv().id].map(a=>a.lane+':'+agentOf(a,G.setup))).size;st.push(stat('CREW',n+' agents'));}
  kids.push(el('span',{class:'hstats'},st));hud.replaceChildren(...kids);}
 function caption(msg,kind){cap.className='stage-cap'+(kind?' '+kind:'');cap.textContent=msg||'';}
 function line(x){const L=lv();return (L.lanes.length>1?['A','B'][x.a.lane]+': ':'')+x.ev.msg;}
 function drawLog(){logBox.replaceChildren(...G.log.map(l=>el('div',{class:l.bad?'bad':(l.hand?'hand':null)},'> '+l.t)));}

 /* --- program + palette --- */
 function drawProgram(){const L=lv(),plan=G.plans[L.id],locked=G.running;const sim=G.sim,fi=G.frameIdx;
  const now=new Set(),done=new Set(),bad=new Set();if(sim&&fi>=0){sim.frames[fi].acts.forEach(x=>now.add(x.i));for(let f=0;f<=fi;f++)sim.frames[f].acts.forEach(x=>{if(f<fi||!G.running)done.add(x.i);if(x.ev.err||x.ev.spill)bad.add(x.i);});}
  progHead.replaceChildren(el('span',{class:'lab mono'},'PROGRAM'),el('span',{class:'sim-note'},plan.length?plan.length+' steps':'empty'));
  planBox.replaceChildren(...(plan.length?plan.map((a,i)=>{const ag=ACT[a.t][0];return el('button',{type:'button',class:'sim-step'+(now.has(i)&&G.running?' now':'')+(done.has(i)?' done':'')+(bad.has(i)?' bad':''),style:'--c:'+AG[ag][1],disabled:locked?true:null,'data-k':'step-'+i,'aria-label':'Remove step '+(i+1)+': '+lab(L,a),title:'Remove this step',onclick:()=>{plan.splice(i,1);edited();}},
   el('span',{class:'mono sim-sn','aria-hidden':'true'},String(i+1).padStart(2,'0')),icon(a.t),el('span',{class:'sim-sl'},lab(L,a)));}):[el('p',{class:'sim-empty'},'No steps yet. Add actions from the list below, in the order they should happen.')]));
  const b=[el('button',{type:'button','data-k':'undo',class:'btn ghost sm',disabled:locked||!plan.length?true:null,onclick:()=>{plan.pop();edited();}},'UNDO'),
   el('button',{type:'button','data-k':'clear',class:'btn ghost sm',disabled:locked||!plan.length?true:null,onclick:()=>{plan.length=0;edited();}},'CLEAR')];
  if(L.prefill)b.push(el('button',{type:'button','data-k':'reset',class:'btn ghost sm',disabled:locked?true:null,onclick:()=>{G.plans[L.id]=autoPlan(L);edited();}},'RESET PLAN'));
  if(L.hint)b.push(el('button',{type:'button','data-k':'hint',class:'btn ghost sm',onclick:()=>{caption('HINT: '+L.hint,'hint');announce('Hint: '+L.hint);}},'HINT'));
  editBar.replaceChildren(...b);}
 function drawPal(){const L=lv(),locked=G.running;const groups=[];
  L.lanes.forEach((ln,li)=>{const acts=palette(L).filter(a=>a.lane===li);const by={};acts.forEach(a=>{const k=ACT[a.t][0];(by[k]=by[k]||[]).push(a);});
   if(L.lanes.length>1)groups.push(el('div',{class:'sim-lane mono'},'LINE '+['A','B'][li]));
   ['cart','pipe','valve','dump','insp'].forEach(k=>{if(!by[k])return;groups.push(el('div',{class:'sim-group',style:'--c:'+AG[k][1]},el('span',{class:'sim-gname'},el('i',{'aria-hidden':'true'}),AG[k][0]),
    el('div',{class:'sim-gbtns'},by[k].map(a=>el('button',{type:'button',class:'sim-act',style:'--c:'+AG[k][1],disabled:locked?true:null,'data-k':'act-'+lab(L,a),'aria-label':'Add step: '+lab(L,a),onclick:()=>{G.plans[L.id].push(a);edited();}},icon(a.t),lab(L,a))))));});});
  palBox.replaceChildren(...groups);}

 const put=(n,...k)=>n.replaceChildren(...k.flat().filter(x=>x!=null&&x!==false));
 /* --- your call --- */
 const reasonText=id=>(REASONS.find(r=>r[0]===id)||['',''])[1];
 const setupName=m=>m==='solo'?'One agent':'A team';
 function drawCall(){const L=lv(),c=calls[L.id];
  if(c){const res=c.done?[el('span',{class:'sim-cmark '+(c.setup===L.expect?'ok':'fail')},c.setup===L.expect?'✓':'✕'),el('span',{class:'sim-cmark '+(c.reason===L.reason?'ok':'fail')},c.reason===L.reason?'✓':'✕')]:[];
   callBox.className='sim-call locked';put(callBox,el('span',{class:'lab mono'},'YOUR CALL'),el('span',{class:'sim-cline'},el('b',null,setupName(c.setup)),' · ',reasonText(c.reason)),...res,
    c.done?el('button',{type:'button',class:'btn ghost sm','data-k':'call-again',disabled:G.running?true:null,onclick:()=>{delete calls[L.id];store.set('agentsim.calls',calls);G.res[L.id]={};idle();drawAll();}},'CALL AGAIN'):null);return;}
  if(G.skipped[L.id]){callBox.className='sim-call locked';put(callBox,el('span',{class:'lab mono'},'YOUR CALL'),el('span',{class:'sim-cline'},'No call for this mission.'),el('button',{type:'button',class:'btn ghost sm','data-k':'call-make',disabled:G.running?true:null,onclick:()=>{delete G.skipped[L.id];drawAll();}},'MAKE A CALL'));return;}
  const d=G.draft[L.id]=G.draft[L.id]||{};
  const pick=(m)=>el('button',{type:'button',class:'sim-pick '+m+(d.setup===m?' on':''),'aria-pressed':String(d.setup===m),'data-k':'call-'+m,onclick:()=>{d.setup=m;drawCall();}},el('b',null,m==='solo'?'ONE AGENT':'A TEAM'),el('small',null,m==='solo'?'Does every step itself':'Specialists split the steps'));
  callBox.className='sim-call';
  put(callBox,el('div',{class:'sim-chead'},el('span',{class:'lab mono'},'MAKE YOUR CALL'),el('span',{class:'sim-note'},'Before you run it: which setup does this job best, and why?')),
   el('div',{class:'sim-picks',role:'group','aria-label':'Setup'},pick('solo'),pick('team')),
   el('div',{class:'sim-reasons',role:'group','aria-label':'Reason'},REASONS.map(([id,t])=>el('button',{type:'button',class:'sim-reason'+(d.reason===id?' on':''),'aria-pressed':String(d.reason===id),'data-k':'reason-'+id,onclick:()=>{d.reason=id;drawCall();}},el('i',{'aria-hidden':'true'}),t))),
   el('div',{class:'sim-cbtns'},el('button',{type:'button',class:'btn','data-k':'call-lock',disabled:d.setup&&d.reason?null:true,onclick:()=>{calls[L.id]={setup:d.setup,reason:d.reason,done:false};store.set('agentsim.calls',calls);announce('Call locked in: '+setupName(d.setup)+', '+reasonText(d.reason)+'.');drawAll();}},'LOCK IN'),
    el('button',{type:'button',class:'btn ghost sm','data-k':'call-skip',onclick:()=>{G.skipped[L.id]=true;drawAll();}},'SKIP')));}
 function callResult(L){const c=calls[L.id];if(!c||!c.done)return null;const a=c.setup===L.expect,b=c.reason===L.reason;
  return el('div',{class:'sim-cres'},el('span',{class:'lab mono'},'YOUR CALL · '+((a?1:0)+(b?1:0))+'/2'),
   el('p',null,el('b',{class:a?'okt':'badt'},a?'✓ ':'✕ '),'Setup: ',setupName(c.setup),a?'.':'. Best here: '+setupName(L.expect).toLowerCase()+'.'),
   el('p',null,el('b',{class:b?'okt':'badt'},b?'✓ ':'✕ '),'Why: ',reasonText(c.reason).toLowerCase(),b?'.':'. The real reason: '+reasonText(L.reason).toLowerCase()+'.'));}

 /* --- team setup --- */
 const isDefault=c=>SETUP_KEYS.every(k=>c[k]===DEFAULT_SETUP[k]);
 function drawSetup(){const L=lv(),plan=G.plans[L.id],cfg=G.setup,locked=G.running;
  const roster=[];L.lanes.forEach((_,li)=>{const by={};plan.filter(a=>a.lane===li).forEach(a=>{const ag=agentOf(a,cfg);(by[ag]=by[ag]||new Set()).add(ACT[a.t][1]);});
   ['cart','pipe','valve','dump','insp'].forEach(k=>{if(!by[k])return;roster.push(el('div',{class:'sim-role',style:'--c:'+AG[k][1]},el('i',{'aria-hidden':'true'}),el('span',null,el('b',null,(L.lanes.length>1?['A','B'][li]+' · ':'')+AG[k][0]),el('small',null,'Tools: '+[...by[k]].join(', ').toLowerCase()))));});});
  const tog=([k,name,on,off])=>el('button',{type:'button',role:'switch','aria-checked':String(cfg[k]),class:'sim-tog'+(cfg[k]?' on':''),'data-k':'setup-'+k,disabled:locked?true:null,onclick:()=>{G.setup=Object.assign({},cfg,{[k]:!cfg[k]});store.set('agentsim.setup',G.setup);LEVELS.forEach(l=>{if(G.res[l.id])delete G.res[l.id].team;});if(G.mode==='team')idle();drawAll();}},
   el('span',{class:'sim-sw','aria-hidden':'true'},el('i')),el('span',{class:'sim-tt'},el('b',null,name),el('small',null,cfg[k]?on:'OFF: '+off)));
  put(setupBox,el('div',{class:'sim-chead'},el('span',{class:'lab mono'},'TEAM SETUP'),el('span',{class:'sim-note'},'A team is only as good as its setup. These are the choices you make for real agents: a role, its tools, and a brief.')),
   el('div',{class:'sim-roster'},roster.length?roster:el('span',{class:'sim-empty'},'Add steps to the program to see who is on the team.')),
   el('div',{class:'sim-togs'},SETUP_INFO.map(tog)),
   isDefault(cfg)?null:el('button',{type:'button',class:'btn ghost sm','data-k':'setup-reset',disabled:locked?true:null,onclick:()=>{G.setup=normSetup();store.set('agentsim.setup',G.setup);LEVELS.forEach(l=>{if(G.res[l.id])delete G.res[l.id].team;});if(G.mode==='team')idle();drawAll();}},'RECOMMENDED SETUP'));}

 /* --- take it home --- */
 function ruleCard(){const li=t=>el('li',null,t);
  return el('div',{class:'sim-rules'},el('span',{class:'lab mono'},'RULE OF THUMB'),
   el('div',{class:'sim-rcols'},el('div',{class:'team'},el('b',null,'Use a team when'),el('ul',null,li('the job won’t fit in one agent’s context'),li('the work splits into parts that share nothing'),li('you want a reviewer with fresh eyes'))),
    el('div',{class:'solo'},el('b',null,'Stay with one agent when'),el('ul',null,li('the job is small and clear'),li('every step depends on the last one'),li('cost matters more than speed')))));}
 function forReal(L){const f=FOR_REAL[L.id];if(!f)return null;
  return el('div',{class:'sim-forreal'},el('span',{class:'lab mono'},'DO THIS FOR REAL'),el('p',null,el('b',null,'Real job: '),f.task),el('p',null,f.how),
   el('div',{class:'sim-code'},el('span',{class:'mono sim-file'},f.file),el('pre',{class:'mono'},f.code)));}

 /* --- run controls + results --- */
 function drawRun(){const L=lv(),plan=G.plans[L.id];const sp=s=>el('button',{type:'button',class:'sim-speed'+(G.speed===s?' on':''),'aria-pressed':String(G.speed===s),'data-k':'speed-'+s,onclick:()=>{G.speed=s;drawAll();}},s+'×');
  if(G.running){put(runBar,el('button',{type:'button','data-k':'skip',class:'btn ghost',onclick:skip},'SKIP'),el('span',{class:'sim-speeds',role:'group','aria-label':'Speed'},sp(1),sp(2),sp(4)));return;}
  const called=!!calls[L.id]||!!G.skipped[L.id];const dis=plan.length&&called?null:true;
  put(runBar,!called?el('span',{class:'sim-note runnote'},'Make your call first.'):null,el('button',{type:'button','data-k':'run-solo',class:'btn run solo',disabled:dis,onclick:()=>run('solo')},'RUN SOLO'),el('button',{type:'button','data-k':'run-team',class:'btn run team',disabled:dis,onclick:()=>run('team')},'RUN TEAM'),el('span',{class:'sim-speeds',role:'group','aria-label':'Speed'},sp(1),sp(2),sp(4)));}
 function winner(r){if(r.solo.ok&&!r.team.ok)return 'solo';if(r.team.ok&&!r.solo.ok)return 'team';if(!r.solo.ok)return null;if(r.solo.time!==r.team.time)return r.solo.time<r.team.time?'solo':'team';return r.solo.tokens<=r.team.tokens?'solo':'team';}
 function card(m,r){if(!r)return el('div',{class:'sim-card idle'},el('span',{class:'lab mono'},m.toUpperCase()),el('span',{class:'sim-empty'},'Not run yet'));
  return el('div',{class:'sim-card '+(r.ok?'ok':'fail')},el('span',{class:'lab mono'},m.toUpperCase()+(r.ok?' · JOB DONE':' · FAILED')),
   el('dl',null,el('dt',null,'Time'),el('dd',{class:'mono'},r.time.toFixed(1)),el('dt',null,'Tokens'),el('dd',{class:'mono'},fmt(r.tokens)),el('dt',null,'Mistakes'),el('dd',{class:'mono'},String(r.errors)),el('dt',null,'Spills'),el('dd',{class:'mono'},String(r.spills))),
   !r.ok?el('span',{class:'sim-why'},r.why):null);}
 function compare(r){const rows=[['Time',r.solo.time,r.team.time,v=>v.toFixed(1)],['Tokens',r.solo.tokens,r.team.tokens,fmt],['Mistakes',r.solo.errors,r.team.errors,String],['Spills',r.solo.spills,r.team.spills,String]];
  return el('div',{class:'sim-compare'},rows.map(([k,a,b,f])=>{const mx=Math.max(a,b,1);const bar=(m,v,best)=>el('div',{class:'cbar '+m+(best?' best':'')},el('span',{class:'mono cbl'},m==='solo'?'S':'T'),el('span',{class:'ctrack'},el('i',{style:'width:'+Math.max(2,v/mx*100).toFixed(1)+'%'})),el('b',{class:'mono'},f(v)+(best?' ▲':'')));
   return el('div',{class:'crow'},el('span',{class:'ck'},k),bar('solo',a,a<b),bar('team',b,b<a));}));}
 function drawRes(){const L=lv(),r=G.res[L.id];
  if(!r.solo&&!r.team){put(resBox,el('p',{class:'sim-empty pad'},'Run the program solo, then as a team. The comparison appears here.'));return;}
  const kids=[el('div',{class:'sim-cards'},card('solo',r.solo),card('team',r.team))];
  if(r.solo&&r.team){const w=winner(r);let v;const bad=r.team.setup&&!isDefault(r.team.setup)&&!r.team.ok;
   if(bad)v='The team failed because of how it was set up. '+SETUP_INFO.filter(x=>!r.team.setup[x[0]]).map(x=>x[3]).join(' ')+' Turn it back on in TEAM SETUP and run the team again.';
   else if(!w)v='Both runs failed, so the program itself is wrong. Fix the order and try again.';else if(w===L.expect)v=L.verdict;else v='With this program the '+w+' run came out ahead, which is not the lesson this mission is built to show. '+(L.prefill?'Press RESET PLAN and run both again.':'Try the standard order (HINT) and run both again.');
   kids.push(compare(r),el('div',{class:'sim-verdict'+(RM?'':' enter')},el('div',{class:'sim-win '+(bad?'none':(w||'none'))},bad?'SETUP FAILED':w?(w.toUpperCase()+' WINS'):'NO WINNER'),el('p',null,v),w===L.expect&&!bad?el('p',{class:'sim-take'},el('b',null,'Real-world rule: '),L.takeaway):null,
    el('button',{type:'button',class:'btn ghost sm','data-k':'lesson',onclick:()=>root.dispatchEvent(new CustomEvent('agentsim:lesson',{bubbles:true,detail:L.lesson}))},'OPEN LESSON '+L.lesson+' ›')),callResult(L),forReal(L),ruleCard());}
  put(resBox,...kids);}

 /* --- flow --- */
 function drawAll(){const ae=document.activeElement;const ak=ae&&root.contains(ae)&&ae.dataset?ae.dataset.k:null;
  drawLevels();drawCall();drawProgram();drawPal();drawRun();drawSetup();drawRes();drawHud(G.sim&&G.frameIdx>=0?G.sim.frames[G.frameIdx]:null);drawLog();
  if(ak&&!root.contains(document.activeElement)){let t=root.querySelector('[data-k="'+ak.replace(/"/g,'')+'"]');if(!t||t.disabled)t=runBar.querySelector('button:not([disabled])');if(t)t.focus({preventScroll:true});}}
 function idle(){const L=lv();G.sim=null;G.mode=null;G.frameIdx=-1;stage.setCrew('none',[]);stage.snapTo(initLanes(L));drawMission(null,false);caption(L.prefill?'The program is loaded. Run it solo, then as a team.':'Write the program below, then run it.');}
 function edited(){const L=lv();G.res[L.id]={};idle();drawAll();}
 function reset(){stop();const L=lv();G.log=[];stage.setLevel(L);idle();drawAll();}
 function stop(){if(G.timer)clearTimeout(G.timer);G.timer=null;G.running=false;}
 function whyFail(s){const lanes=s.frames.length?s.frames[s.frames.length-1].lanes:initLanes(lv());const parts=[];
  const R=[[/leaking from pipe (\d)/,m=>'pipe '+m[1]+' had a crack nobody caught'],[/out of line/,()=>'the valve opened before a pipe was in line'],[/overflowing/,()=>'the valve opened onto a cart that was already full'],[/No cart under/,()=>'there was no cart under the outlet'],[/moved with the valve open/,()=>'a cart moved while the valve was open']];
  const why=[];let firstBotch=0;s.frames.forEach((f,fi)=>f.acts.forEach(x=>{if(x.ev.botch&&!firstBotch)firstBotch=fi+1;if(!x.ev.spill)return;R.forEach(([re,fn])=>{const m=x.ev.msg.match(re);if(m){const t=fn(m);if(!why.includes(t))why.push(t);}});}));
  if(why.length)parts.push('Liquid hit the floor: '+why.join('; ')+'.');
  const left=objectives(lanes,true).filter(x=>x.st==='fail'&&!/floor/.test(x.t)).map(x=>x.t.toLowerCase());if(left.length)parts.push('Not done: '+left.join(', ')+'.');
  let ctxAt=0;s.frames.forEach((f,fi)=>f.acts.forEach(x=>{if(x.ev.kind==='ctx'&&!ctxAt)ctxAt=fi+1;}));
  if(ctxAt)parts.push((G.mode==='team'?'An agent':'The agent')+' went past its context limit at step '+ctxAt+' and started dropping steps.');
  if(s.stale)parts.push(s.stale+(s.stale>1?' hand-offs':' hand-off')+' lost information, so agents acted on old facts.');
  if(s.extra)parts.push('Agents had no “done when” and kept working after their part was finished.');
  return parts.join(' ')||'The job was not finished.';}
 function land(i){const fr=G.sim.frames[i];G.frameIdx=i;fr.acts.forEach(x=>G.log.push({t:line(x),bad:x.ev.err||x.ev.spill,hand:x.hand}));
  const msg=fr.acts.map(line).join('  │  ');caption(msg,fr.acts.some(x=>x.ev.botch)?'botch':fr.acts.some(x=>x.ev.err||x.ev.spill)?'bad':'ok');
  drawHud(fr);drawMission(fr.lanes,false);drawProgram();drawLog();}
 function run(m){const L=lv();stop();G.mode=m;G.sim=simulate(L,G.plans[L.id],m,m==='team'?G.setup:null);G.frameIdx=-1;G.log=[{t:'RUN '+m.toUpperCase()+' · '+G.plans[L.id].length+' steps'}];
  stage.setLevel(L);stage.snapTo(initLanes(L));stage.setCrew(m,G.plans[L.id],G.setup);drawMission(null,false);caption(m==='solo'?'One agent does every step. Watch its context ring.':'Each step goes to its specialist. Pink packets are hand-off briefs.');
  G.running=true;drawAll();
  if(RM){skip();return;}
  stage.start();let i=0;
  const next=()=>{if(i>=G.sim.frames.length){G.timer=setTimeout(finish,250);return;}const fr=G.sim.frames[i];const k=i;i++;G.frameIdx=k;drawProgram();
   const dur=1000/G.speed;stage.play(fr,dur,()=>{land(k);G.timer=setTimeout(next,dur*0.6);});};
  G.timer=setTimeout(next,400);}
 function skip(){if(!G.sim)return;stop();stage.flush();for(let i=Math.max(0,G.frameIdx+1);i<G.sim.frames.length;i++)G.sim.frames[i].acts.forEach(x=>G.log.push({t:line(x),bad:x.ev.err||x.ev.spill,hand:x.hand}));
  G.frameIdx=G.sim.frames.length-1;if(G.frameIdx>=0)stage.snapTo(G.sim.frames[G.frameIdx].lanes);finish();}
 function finish(){stop();const L=lv(),s=G.sim;const r={ok:s.ok,goals:s.goals,time:s.time,tokens:s.tokens,spills:s.spills,errors:s.errors,why:s.ok?'':whyFail(s),setup:G.mode==='team'?s.setup:null};G.res[L.id][G.mode]=r;
  if(G.res[L.id].solo&&G.res[L.id].team&&calls[L.id]&&!calls[L.id].done){calls[L.id].done=true;store.set('agentsim.calls',calls);}
  saved[L.id]=Object.assign({},saved[L.id]||{},{[G.mode]:s.ok});store.set('agentsim.res',saved);
  const lastL=s.frames.length?s.frames[s.frames.length-1].lanes:initLanes(L);drawMission(lastL,true);
  G.log.push({t:G.mode.toUpperCase()+' RUN '+(s.ok?'COMPLETE.':'FAILED.'),bad:!s.ok});caption(G.mode.toUpperCase()+' RUN '+(s.ok?'COMPLETE: job done.':'FAILED. '+r.why),s.ok?'done':'bad');announce(G.mode+' run '+(s.ok?'complete, job done.':'failed. '+r.why));
  drawAll();if(G.frameIdx>=0)drawHud(s.frames[G.frameIdx]);setTimeout(()=>{if(!G.running)stage.stop();},2500);}
 drawIntro();reset();
 return {destroy(){stop();stage.stop();}};
}
window.AgentSim={mount,_t:{simulate,autoPlan,LEVELS,REASONS,FOR_REAL,normSetup}};
})();
