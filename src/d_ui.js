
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
 const G={lv:0,plans:{},res:{},running:false,timer:null,mode:null,sim:null,frameIdx:-1,speed:1,shown:null,log:[],intro:!store.get('agentsim.intro')};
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
 const resBox=el('div',{class:'sim-res','aria-live':'polite'});
 const progHead=el('div',{class:'sim-prog-head'});
 const planBox=el('div',{class:'sim-plan'});
 const editBar=el('div',{class:'sim-edit'});
 const palBox=el('div',{class:'sim-pal'});
 const logBox=el('div',{class:'sim-log mono',role:'log','aria-live':'off','aria-label':'Run log'});
 root.replaceChildren(
  el('div',{class:'sim-head'},el('div',null,el('span',{class:'lab mono'},'AGENT//SIM'),el('h2',{class:'pane-title'},'You are the orchestrator'),el('p',{class:'sim-sub'},'Write one program. Run it with a single agent, then with a team of specialists. Compare who gets the job done, how fast, and at what cost.')),howBtn),
  introBox,lvBox,
  el('div',{class:'sim-grid'},
   mission,
   el('div',{class:'sim-col-stage'},stageBox,runBar,resBox,el('details',{class:'sim-logwrap'},el('summary',null,'Full run log'),logBox)),
   el('div',{class:'sim-col-prog'},el('section',{class:'sim-panel'},progHead,planBox,editBar),el('section',{class:'sim-panel'},el('div',{class:'sim-prog-head'},el('span',{class:'lab mono'},'ACTIONS'),el('span',{class:'sim-note'},'Tap to add a step. Each action belongs to one agent.')),palBox))));
 const stage=makeStage(host);
 if('IntersectionObserver' in window){new IntersectionObserver(es=>es.forEach(e=>stage.setVisible(e.isIntersecting))).observe(host);}

 /* --- intro --- */
 function drawIntro(){howBtn.setAttribute('aria-expanded',String(G.intro));
  if(!G.intro){introBox.replaceChildren();return;}
  const step=(n,h,p)=>el('div',{class:'sim-istep'},el('span',{class:'mono sim-inum'},n),el('b',null,h),el('span',null,p));
  const key=(sw,h,p)=>el('div',{class:'sim-key'},sw,el('span',null,el('b',null,h),' ',p));
  introBox.replaceChildren(el('section',{class:'sim-intro'},
   el('div',{class:'sim-isteps'},step('01','Write the program','Tap actions in order. Each one is a job for a specific agent: the valve agent opens and closes, the pipe agent turns pipes, and so on.'),
    step('02','Run it twice','RUN SOLO gives every step to one agent. RUN TEAM gives each step to its specialist. Same program, same plant.'),
    step('03','Compare','Time, tokens and mistakes side by side. Each mission shows one real rule for when multi-agent work pays off.')),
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
   el('span',{class:'sim-lvfoot'},el('span',{class:'mono sim-lvl'},'LESSON '+L.lesson),el('span',{class:'sim-marks'},mark('solo'),mark('team'))));}));}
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
  else{const n=new Set(G.plans[lv().id].map(a=>a.lane+':'+ACT[a.t][0])).size;st.push(stat('CREW',n+' agents'));}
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

 /* --- run controls + results --- */
 function drawRun(){const L=lv(),plan=G.plans[L.id];const sp=s=>el('button',{type:'button',class:'sim-speed'+(G.speed===s?' on':''),'aria-pressed':String(G.speed===s),'data-k':'speed-'+s,onclick:()=>{G.speed=s;drawAll();}},s+'×');
  if(G.running){runBar.replaceChildren(el('button',{type:'button','data-k':'skip',class:'btn ghost',onclick:skip},'SKIP'),el('span',{class:'sim-speeds',role:'group','aria-label':'Speed'},sp(1),sp(2),sp(4)));return;}
  const dis=plan.length?null:true;
  runBar.replaceChildren(el('button',{type:'button','data-k':'run-solo',class:'btn run solo',disabled:dis,onclick:()=>run('solo')},'RUN SOLO'),el('button',{type:'button','data-k':'run-team',class:'btn run team',disabled:dis,onclick:()=>run('team')},'RUN TEAM'),el('span',{class:'sim-speeds',role:'group','aria-label':'Speed'},sp(1),sp(2),sp(4)));}
 function winner(r){if(r.solo.ok&&!r.team.ok)return 'solo';if(r.team.ok&&!r.solo.ok)return 'team';if(!r.solo.ok)return null;if(r.solo.time!==r.team.time)return r.solo.time<r.team.time?'solo':'team';return r.solo.tokens<=r.team.tokens?'solo':'team';}
 function card(m,r){if(!r)return el('div',{class:'sim-card idle'},el('span',{class:'lab mono'},m.toUpperCase()),el('span',{class:'sim-empty'},'Not run yet'));
  return el('div',{class:'sim-card '+(r.ok?'ok':'fail')},el('span',{class:'lab mono'},m.toUpperCase()+(r.ok?' · JOB DONE':' · FAILED')),
   el('dl',null,el('dt',null,'Time'),el('dd',{class:'mono'},r.time.toFixed(1)),el('dt',null,'Tokens'),el('dd',{class:'mono'},fmt(r.tokens)),el('dt',null,'Mistakes'),el('dd',{class:'mono'},String(r.errors)),el('dt',null,'Spills'),el('dd',{class:'mono'},String(r.spills))),
   !r.ok?el('span',{class:'sim-why'},r.why):null);}
 function compare(r){const rows=[['Time',r.solo.time,r.team.time,v=>v.toFixed(1)],['Tokens',r.solo.tokens,r.team.tokens,fmt],['Mistakes',r.solo.errors,r.team.errors,String],['Spills',r.solo.spills,r.team.spills,String]];
  return el('div',{class:'sim-compare'},rows.map(([k,a,b,f])=>{const mx=Math.max(a,b,1);const bar=(m,v,best)=>el('div',{class:'cbar '+m+(best?' best':'')},el('span',{class:'mono cbl'},m==='solo'?'S':'T'),el('span',{class:'ctrack'},el('i',{style:'width:'+Math.max(2,v/mx*100).toFixed(1)+'%'})),el('b',{class:'mono'},f(v)+(best?' ▲':'')));
   return el('div',{class:'crow'},el('span',{class:'ck'},k),bar('solo',a,a<b),bar('team',b,b<a));}));}
 function drawRes(){const L=lv(),r=G.res[L.id];
  if(!r.solo&&!r.team){resBox.replaceChildren(el('p',{class:'sim-empty pad'},'Run the program solo, then as a team. The comparison appears here.'));return;}
  const kids=[el('div',{class:'sim-cards'},card('solo',r.solo),card('team',r.team))];
  if(r.solo&&r.team){const w=winner(r);let v;if(!w)v='Both runs failed, so the program itself is wrong. Fix the order and try again.';else if(w===L.expect)v=L.verdict;else v='With this program the '+w+' run came out ahead, which is not the lesson this mission is built to show. '+(L.prefill?'Press RESET PLAN and run both again.':'Try the standard order (HINT) and run both again.');
   kids.push(compare(r),el('div',{class:'sim-verdict'+(RM?'':' enter')},el('div',{class:'sim-win '+(w||'none')},w?(w.toUpperCase()+' WINS'):'NO WINNER'),el('p',null,v),w===L.expect?el('p',{class:'sim-take'},el('b',null,'Real-world rule: '),L.takeaway):null,
    el('button',{type:'button',class:'btn ghost sm','data-k':'lesson',onclick:()=>root.dispatchEvent(new CustomEvent('agentsim:lesson',{bubbles:true,detail:L.lesson}))},'OPEN LESSON '+L.lesson+' ›')));}
  resBox.replaceChildren(...kids);}

 /* --- flow --- */
 function drawAll(){const ae=document.activeElement;const ak=ae&&root.contains(ae)&&ae.dataset?ae.dataset.k:null;
  drawLevels();drawProgram();drawPal();drawRun();drawRes();drawHud(G.sim&&G.frameIdx>=0?G.sim.frames[G.frameIdx]:null);drawLog();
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
  if(firstBotch)parts.push('The agent went past its context limit at step '+firstBotch+' and started dropping steps.');
  return parts.join(' ')||'The job was not finished.';}
 function land(i){const fr=G.sim.frames[i];G.frameIdx=i;fr.acts.forEach(x=>G.log.push({t:line(x),bad:x.ev.err||x.ev.spill,hand:x.hand}));
  const msg=fr.acts.map(line).join('  │  ');caption(msg,fr.acts.some(x=>x.ev.botch)?'botch':fr.acts.some(x=>x.ev.err||x.ev.spill)?'bad':'ok');
  drawHud(fr);drawMission(fr.lanes,false);drawProgram();drawLog();}
 function run(m){const L=lv();stop();G.mode=m;G.sim=simulate(L,G.plans[L.id],m);G.frameIdx=-1;G.log=[{t:'RUN '+m.toUpperCase()+' · '+G.plans[L.id].length+' steps'}];
  stage.setLevel(L);stage.snapTo(initLanes(L));stage.setCrew(m,G.plans[L.id]);drawMission(null,false);caption(m==='solo'?'One agent does every step. Watch its context ring.':'Each step goes to its specialist. Pink packets are hand-off briefs.');
  G.running=true;drawAll();
  if(RM){skip();return;}
  stage.start();let i=0;
  const next=()=>{if(i>=G.sim.frames.length){G.timer=setTimeout(finish,250);return;}const fr=G.sim.frames[i];const k=i;i++;G.frameIdx=k;drawProgram();
   const dur=1000/G.speed;stage.play(fr,dur,()=>{land(k);G.timer=setTimeout(next,dur*0.6);});};
  G.timer=setTimeout(next,400);}
 function skip(){if(!G.sim)return;stop();stage.flush();for(let i=Math.max(0,G.frameIdx+1);i<G.sim.frames.length;i++)G.sim.frames[i].acts.forEach(x=>G.log.push({t:line(x),bad:x.ev.err||x.ev.spill,hand:x.hand}));
  G.frameIdx=G.sim.frames.length-1;if(G.frameIdx>=0)stage.snapTo(G.sim.frames[G.frameIdx].lanes);finish();}
 function finish(){stop();const L=lv(),s=G.sim;const r={ok:s.ok,goals:s.goals,time:s.time,tokens:s.tokens,spills:s.spills,errors:s.errors,why:s.ok?'':whyFail(s)};G.res[L.id][G.mode]=r;
  saved[L.id]=Object.assign({},saved[L.id]||{},{[G.mode]:s.ok});store.set('agentsim.res',saved);
  const lastL=s.frames.length?s.frames[s.frames.length-1].lanes:initLanes(L);drawMission(lastL,true);
  G.log.push({t:G.mode.toUpperCase()+' RUN '+(s.ok?'COMPLETE.':'FAILED.'),bad:!s.ok});caption(G.mode.toUpperCase()+' RUN '+(s.ok?'COMPLETE: job done.':'FAILED. '+r.why),s.ok?'done':'bad');announce(G.mode+' run '+(s.ok?'complete, job done.':'failed. '+r.why));
  drawAll();if(G.frameIdx>=0)drawHud(s.frames[G.frameIdx]);setTimeout(()=>{if(!G.running)stage.stop();},2500);}
 drawIntro();reset();
 return {destroy(){stop();stage.stop();}};
}
window.AgentSim={mount,_t:{simulate,autoPlan,LEVELS}};
})();
