/* AGENT//SIM v2: you are the orchestrator. Run the same plan with one solo agent or a team of specialist agents,
   watch them work the plant, and compare time, tokens and mistakes. Engine rules are unit-tested (tests/unit.test.js). */
(function(){
'use strict';
const NS='http://www.w3.org/2000/svg';
const RM=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function el(tag,attrs,...kids){const n=document.createElement(tag);if(attrs)for(const k in attrs){const v=attrs[k];if(v==null||v===false)continue;if(k==='class')n.className=v;else if(k.slice(0,2)==='on')n.addEventListener(k.slice(2),v);else n.setAttribute(k,v===true?'':v);}for(const c of kids.flat()){if(c==null||c===false)continue;n.append(c instanceof Node?c:document.createTextNode(String(c)));}return n;}
function sv(tag,attrs,parent){const n=document.createElementNS(NS,tag);for(const k in attrs)n.setAttribute(k,attrs[k]);if(parent)parent.append(n);return n;}
const fmt=n=>Math.round(n).toLocaleString('en-GB');
const store={get(k){try{return JSON.parse(localStorage.getItem(k)||'null');}catch(e){return null;}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}};

const AG={solo:['Solo agent','#e8fbff'],valve:['Valve agent','#00e5ff'],pipe:['Pipe agent','#8a7dff'],cart:['Cart agent','#ffd23f'],dump:['Dump agent','#ff6a3d'],insp:['Inspector','#ff2bd6']};
const ACT={CART_IN:['cart','Cart in'],ROT:['pipe','Turn pipe'],OPEN:['valve','Open valve'],CLOSE:['valve','Close valve'],NEXT:['cart','Next cart'],DUMP:['dump','Empty cart'],INSPECT:['insp','Inspect']};
const CAP=14;            // context capacity of any one agent, in actions
const HAND=0.6;          // time cost of a hand-off between team agents

const LEVELS=[
 {id:'short',name:'Short job',lesson:1,real:'Like fixing one small bug',
  story:'A short, well-defined job. Get liquid into cart 1 and cart 2, then empty cart 1. You write the program: tap the actions below in the order they should happen.',
  hint:'Bring a cart in and turn the pipe into line before you open the valve. Close the valve before any cart moves.',
  lanes:[{pipes:[false],carts:3,leak:-1,fill:[0,1],dump:[0]}],prefill:false,expect:'solo',reason:'small',
  verdict:'Solo wins. The whole job fits easily in one agent’s context, so splitting it only adds hand-offs: every brief costs time and tokens and buys nothing.',
  takeaway:'For a small, bounded task, use one agent. Research in the first briefing found subagents made short coding tasks worse.'},
 {id:'long',name:'Long plant',lesson:1,real:'Like a big multi-file refactor',
  story:'Same kind of job, much longer: three pipes, six carts. The program is already written. Run it with one agent, then with a team, and watch the solo agent’s context ring.',
  lanes:[{pipes:[false,true,false],carts:6,leak:-1,fill:[0,1,2,3,4,5],dump:[0]}],prefill:true,expect:'team',reason:'overflow',
  verdict:'Team wins, even though it is slower. The solo agent’s context overflows after step 14 and it starts dropping steps, so carts overflow. Each team agent only holds its own part of the job and stays under its limit. The team is also cheaper, because the solo agent re-reads its whole growing history on every step.',
  takeaway:'Split long jobs so no single agent has to hold everything. Splitting buys headroom, not infinity: pad the plan far enough and a team agent overflows too.'},
 {id:'twin',name:'Twin lines',lesson:2,real:'Like two features in separate files',
  story:'Two separate lines that share nothing. One cart each. A solo agent has to do line A and then line B. A team can put a crew on each line at once.',
  lanes:[{pipes:[false],carts:2,leak:-1,fill:[0],dump:[]},{pipes:[false],carts:2,leak:-1,fill:[0],dump:[]}],prefill:true,expect:'team',reason:'split',
  verdict:'Team wins on time. The lines are independent, so two crews work them in parallel while the solo agent has to finish line A before it can start line B.',
  takeaway:'Run agents in parallel only when the work truly splits, with no shared files or shared valve. That is Lesson 2: parallel agents in separate worktrees.'},
 {id:'leak',name:'Hidden leak',lesson:3,real:'Like a subtle bug in your own code',
  story:'Pipe 2 has a hairline crack nobody has spotted. The program inspects the pipes before opening the valve. The question is who does the inspecting.',
  lanes:[{pipes:[false,true],carts:2,leak:1,fill:[0],dump:[]}],prefill:true,expect:'team',reason:'review',
  verdict:'Team wins. The solo agent checks its own pipework and sees what it expects to see. A separate Inspector with fresh eyes finds the crack and patches it before the valve opens.',
  takeaway:'Have a separate agent review the work, with only the spec and the result in front of it. That is Lesson 3: review agents.'},
 {id:'tangle',name:'Tangled line',lesson:1,real:'Like a fiddly change where each step depends on the last',
  story:'One line, four carts, and every step depends on exactly how the last step left the plant. The valve agent has to know where the cart is. The cart agent has to know the valve is shut. Nothing can happen at the same time.',
  lanes:[{pipes:[false,true],carts:4,leak:-1,fill:[0,1,2,3],dump:[0],coupled:true}],prefill:true,expect:'solo',reason:'coupled',
  verdict:'Solo wins, and the team fails. The job fits in one agent’s context and nothing can run in parallel. The team hands off on almost every step, each hand-off costs time and tokens, and on a job this tangled every few briefs lose a detail, so steps get missed.',
  takeaway:'When each step depends on the one before, keep it in one agent. A team only pays off when the work really splits.'}
];

const REASONS=[['small','The job is small enough for one agent'],['overflow','It is too long for one agent’s context'],['split','The work splits into parts that share nothing'],['review','It needs fresh eyes to catch a mistake'],['coupled','Every step depends on the one before']];
const SETUP_INFO=[
 ['state','Brief says what just happened','Each hand-off tells the next agent the current state of the plant.','Hand-offs lose information. Agents act on old facts.'],
 ['done','Brief says when it’s done','Each agent knows exactly when its part is finished.','Agents keep working after their part is finished.'],
 ['scoped','Own context only','Each agent sees only its own part, not the whole history.','Every agent reads the whole job, so the team overflows like one agent.'],
 ['insp','Separate inspector','Checks are done by an agent that did not do the work.','The pipe agent checks its own work and sees what it expects.']];
const FOR_REAL={
 short:{task:'One clear bug fix or a small feature.',how:'One agent and one good prompt. Say what to change, where, and what done looks like.',file:'prompt',code:'Fix the date parsing bug in src/invoice.ts.\nDone when: tests/invoice.test.ts passes and no other test breaks.\nOnly change src/invoice.ts.'},
 long:{task:'A refactor across many files, too big for one agent’s context.',how:'The main agent plans and splits the work by folder. Each folder goes to a subagent with its own brief. The main agent merges and runs the tests.',file:'.claude/agents/folder-refactor.md',code:'---\nname: folder-refactor\ndescription: Moves one folder to the new API client. Use for one folder at a time.\ntools: Read, Edit, Grep, Bash\n---\nYou own one folder, named in your brief. Only change files in it.\nYour brief tells you what the last agent changed.\nDone when: the folder builds and its tests pass.\nReport back the files you changed, nothing else.'},
 twin:{task:'Two features that touch different files.',how:'Give each feature its own git worktree and its own agent session, running at the same time. Merge each branch when its tests pass. Only do this when the parts share no files.',file:'terminal',code:'git worktree add ../feat-search -b feat-search\ngit worktree add ../feat-export -b feat-export\n# open one agent session in each folder,\n# each with its own brief and done condition'},
 leak:{task:'Any change that matters, before you merge it.',how:'A reviewer subagent that did not write the code. It gets the spec and the diff, nothing else, and it can read but not edit.',file:'.claude/agents/reviewer.md',code:'---\nname: reviewer\ndescription: Reviews a change against its spec. Use after every change, before merge.\ntools: Read, Grep, Bash\n---\nYou did not write this code. You get the spec and the diff.\nRun the tests. List what the spec asks for that the diff misses,\nand anything that looks wrong. Do not edit files.'},
 tangle:{task:'A delicate change where each step depends on the one before, like a database migration.',how:'One agent in one session. Make it plan first, keep a checklist, and check each result before the next step. Add a reviewer at the end if it matters.',file:'prompt',code:'Plan the migration first and show me the steps.\nThen do them in order in this session.\nAfter each step, check the result before you start the next one.\nStop and ask me if a check fails.'}};
function lab(lv,a){return (lv.lanes.length>1?['A','B'][a.lane]+' · ':'')+ACT[a.t][1]+((a.t==='ROT'||a.t==='DUMP')?' '+(a.k+1):'');}
function autoPlan(lv){const p=[];lv.lanes.forEach((ln,li)=>{p.push({t:'CART_IN',lane:li});ln.pipes.forEach((ok,k)=>{if(!ok)p.push({t:'ROT',k,lane:li});});if(ln.leak>=0)p.push({t:'INSPECT',lane:li});ln.fill.forEach((c,j)=>{p.push({t:'OPEN',lane:li},{t:'CLOSE',lane:li});if(j<ln.fill.length-1)p.push({t:'NEXT',lane:li});});ln.dump.forEach(k=>p.push({t:'DUMP',k,lane:li}));});return p;}
function palette(lv){const p=[];lv.lanes.forEach((ln,li)=>{p.push({t:'CART_IN',lane:li});ln.pipes.forEach((_,k)=>p.push({t:'ROT',k,lane:li}));if(ln.leak>=0)p.push({t:'INSPECT',lane:li});p.push({t:'OPEN',lane:li},{t:'CLOSE',lane:li},{t:'NEXT',lane:li});for(let k=0;k<ln.carts;k++)p.push({t:'DUMP',k,lane:li});});return p;}

/* ---------- team setup ---------- */
// The four settings you choose when you set up a real team of agents. All on is the recommended setup.
const SETUP_KEYS=['state','done','scoped','insp'];
const DEFAULT_SETUP={state:true,done:true,scoped:true,insp:true};
function normSetup(c){const o=Object.assign({},DEFAULT_SETUP);if(c&&typeof c==='object')SETUP_KEYS.forEach(k=>{if(typeof c[k]==='boolean')o[k]=c[k];});return o;}
function agentOf(a,cfg){return (a.t==='INSPECT'&&cfg&&cfg.insp===false)?'pipe':ACT[a.t][0];}
const NAME={solo:'Solo agent',valve:'Valve agent',pipe:'Pipe agent',cart:'Cart agent',dump:'Dump agent',insp:'Inspector'};

/* ---------- simulation ---------- */
function initLanes(lv){return lv.lanes.map(ln=>({pipes:ln.pipes.slice(),open:false,pos:-1,carts:Array.from({length:ln.carts},()=>({fill:0,full:false,dumped:false})),leak:ln.leak,fixed:false,spill:0}));}
const clone=x=>JSON.parse(JSON.stringify(x));
const BOTCH={CLOSE:'lost track and forgot to close the valve.',ROT:'turned the wrong pipe.',NEXT:'lost track of which cart was next.',OPEN:'forgot to open the valve.',CART_IN:'forgot to bring the cart in.',DUMP:'forgot to empty the cart.',INSPECT:'skipped the inspection.'};
const STALE={CLOSE:'thought the valve was already shut, so it left it open.',ROT:'turned the wrong pipe.',NEXT:'thought the line had already moved, so it left the cart where it was.',OPEN:'thought the valve was already open, so it did nothing.',CART_IN:'thought a cart was already in place.',DUMP:'thought the cart was already empty.',INSPECT:'thought the check was already done.'};
// name: who does the step. botch: the step goes wrong. selfCheck: the agent inspects its own work.
function step(L,a,name,botch,selfCheck){const ev={msg:'',err:false,spill:false,botch};const who=name;
 if(botch){ev.err=true;ev.msg=who+' '+BOTCH[a.t];if(a.t==='ROT'){if(L.pipes.length>1){const w=(a.k+1)%L.pipes.length;L.pipes[w]=!L.pipes[w];}else ev.msg=who+' lost track and skipped turning the pipe.';}}
 else switch(a.t){
  case 'CART_IN':if(L.pos>=0){ev.err=true;ev.msg='A cart is already under the outlet.';}else{L.pos=0;ev.msg=who+' rolled cart 1 under the outlet.';}break;
  case 'ROT':L.pipes[a.k]=!L.pipes[a.k];ev.msg=who+' turned pipe '+(a.k+1)+(L.pipes[a.k]?' into line.':' out of line.');break;
  case 'OPEN':if(L.open){ev.err=true;ev.msg='The valve was already open.';}else{L.open=true;ev.msg=who+' opened the valve.';}break;
  case 'CLOSE':if(!L.open){ev.err=true;ev.msg='The valve was already closed.';}else{L.open=false;ev.msg=who+' closed the valve.';}break;
  case 'NEXT':if(L.pos<0){ev.err=true;ev.msg='No cart is in place yet.';}else if(L.pos>=L.carts.length-1){ev.err=true;ev.msg='No more carts on the track.';}else{if(L.open){L.spill++;ev.spill=true;ev.msg='The line moved with the valve open. Liquid on the floor.';}else ev.msg=who+' moved the line one cart down.';L.pos++;}break;
  case 'DUMP':{const c=L.carts[a.k];if(!c||c.fill<1){ev.err=true;ev.msg='Cart '+(a.k+1)+' has nothing in it to empty.';}else{c.fill=0;c.dumped=true;ev.msg=who+' emptied cart '+(a.k+1)+'.';}}break;
  case 'INSPECT':if(L.leak>=0&&!L.fixed){if(selfCheck)ev.msg=who+' checked its own pipework: “looks fine”. It missed the crack.';else{L.fixed=true;ev.msg=who+' found a crack in pipe '+(L.leak+1)+' and patched it.';}}else ev.msg=who+' checked the line. All good.';break;
 }
 if(L.open){
  if(!L.pipes.every(Boolean)){L.spill++;ev.spill=true;ev.msg+=' A pipe is out of line: liquid on the floor.';}
  else{
   if(L.leak>=0&&!L.fixed){L.spill++;ev.spill=true;ev.msg+=' Liquid is leaking from pipe '+(L.leak+1)+'.';}
   if(L.pos<0){L.spill++;ev.spill=true;ev.msg+=' No cart under the outlet.';}
   else{const c=L.carts[L.pos];if(c.fill>=1){L.spill++;ev.spill=true;ev.msg+=' Cart '+(L.pos+1)+' is overflowing.';}else{c.fill=1;c.full=true;ev.msg+=' Cart '+(L.pos+1)+' filled.';}}
  }
 }
 return ev;}

// With no "done when" in its brief, an agent keeps working after its part is finished.
function extraFor(ag,lastA,lane){switch(ag){case 'valve':return {t:'OPEN',lane};case 'cart':return {t:'NEXT',lane};case 'pipe':return lastA.t==='ROT'?{t:'ROT',k:lastA.k,lane}:null;case 'dump':return {t:'DUMP',k:lastA.k,lane};default:return null;}}

function simulate(lv,plan,mode,setup){const cfg=normSetup(setup);const lanes=initLanes(lv);const frames=[];let ctx=0,tokens=0,errors=0,stale=0,extra=0,ctxBotch=0;
 if(mode==='solo'){let t=0;plan.forEach((a,i)=>{ctx++;const botch=ctx>CAP&&(ctx-CAP)%2===1;if(botch)ctxBotch++;const ev=step(lanes[a.lane],a,NAME.solo,botch,true);if(botch)ev.kind='ctx';if(ev.err)errors++;tokens+=200+60*ctx;t+=1;frames.push({lanes:clone(lanes),acts:[{i,a,ev,agent:'solo',hand:false,ctx}],ctx,time:t,tokens,errors});});}
 else{const laneT=lv.lanes.map(()=>0),last=lv.lanes.map(()=>null),hands=lv.lanes.map(()=>0),actx={};
  const q=lv.lanes.map((_,li)=>plan.map((a,i)=>({a,i})).filter(x=>x.a.lane===li));
  if(!cfg.done)q.forEach((qq,li)=>{const lastBy={};qq.forEach(x=>{lastBy[agentOf(x.a,cfg)]=x;});Object.keys(lastBy).sort((p,r)=>lastBy[p].i-lastBy[r].i).forEach(ag=>{const e=extraFor(ag,lastBy[ag].a,li);if(e)qq.push({a:e,i:-1,extra:true});});});
  const n=Math.max(0,...q.map(x=>x.length));
  for(let s=0;s<n;s++){const acts=[];q.forEach((qq,li)=>{const x=qq[s];if(!x)return;const ln=lv.lanes[li];const ag=agentOf(x.a,cfg);const hand=!!last[li]&&last[li]!==ag;last[li]=ag;
    const hk=ln.coupled?2.5:1;laneT[li]+=1+(hand?HAND*hk:0);
    const key=cfg.scoped?li+':'+ag:li+':all';actx[key]=(actx[key]||0)+1;const c=actx[key];
    tokens+=(cfg.scoped?250:200+60*c)+(hand?450*(ln.coupled?2:1):0);
    let isStale=false;if(hand){hands[li]++;const h=hands[li];isStale=(!cfg.state&&h%2===0)||(ln.coupled&&h%4===0);}
    const over=c>CAP&&(c-CAP)%2===1;const botch=over||isStale;
    const ev=step(lanes[li],x.a,NAME[ag],botch,!cfg.insp);
    if(botch){if(over){ev.kind='ctx';ctxBotch++;}else{ev.kind='stale';stale++;ev.msg=NAME[ag]+' got a brief without the latest state and '+STALE[x.a.t]+ev.msg.slice(ev.msg.indexOf('.')+1);}}
    if(x.extra){extra++;ev.extra=true;ev.msg=NAME[ag]+' had no “done when” in its brief and kept working. '+ev.msg;}
    if(ev.err)errors++;acts.push({i:x.i,a:x.a,ev,agent:ag,hand,ctx:c});});
   frames.push({lanes:clone(lanes),acts,ctx:0,time:Math.max(...laneT),tokens,errors});}}
 const spills=lanes.reduce((s,L)=>s+L.spill,0);
 const goals=lv.lanes.every((ln,li)=>{const L=lanes[li];return ln.fill.every(k=>L.carts[k].full)&&ln.dump.every(k=>L.carts[k].dumped&&L.carts[k].fill===0)&&!L.open;});
 const lastF=frames[frames.length-1];
 return {frames,ok:goals&&spills===0&&plan.length>0,goals,spills,errors,time:lastF?lastF.time:0,tokens,steps:plan.length,stale,extra,ctxBotch,setup:cfg};}

/* ---------- stage: canvas plant, liquid, drones ---------- */
const LH=250;
function geom(lv,li){const ln=lv.lanes[li];const n=ln.pipes.length;const y0=li*LH;const pipeY=y0+74;const pipeStart=128;const seg=n>=3?62:76;
 const pipeCx=ln.pipes.map((_,k)=>pipeStart+seg*k+seg/2);const xe=pipeStart+seg*n+6;const ox=xe+16;
 return {y0,pipeY,valveX:104,pipeStart,seg,pipeCx,xe,ox,nozzleY:y0+134,floorY:y0+234,cartTop:y0+170,cartH:40,cartW:46,spacing:66,tank:{x:18,y:y0+30,w:58,h:90}};}
const SHORT={solo:'SOLO',valve:'VALVE',pipe:'PIPE',cart:'CART',dump:'DUMP',insp:'INSPECT'};
function homeOf(key,g){switch(key){case 'valve':return [g.valveX,g.pipeY-48];case 'pipe':return [g.pipeCx[0],g.pipeY-48];case 'cart':return [g.ox+62,g.cartTop-34];case 'dump':return [40,g.cartTop+8];case 'insp':return [g.pipeCx[g.pipeCx.length-1]+34,g.y0+20];default:return [44,g.y0+160];}}

function makeStage(host){
 let LW=560;const cv=el('canvas',{class:'sim-canvas','aria-hidden':'true'});host.append(cv);
 const g2=cv.getContext('2d');
 let lv=null,G=[],V=[],T=[],scale=1,dpr=1,cssW=0,raf=0,last=0,clock=0,running=false,visible=true;
 let drones=[],packets=[],beams=[],pops=[],parts=[],queue=[],flash=0,bg=null,lastDrone=[],segGrad=null;const glows={};
 function glow(col){if(glows[col])return glows[col];const o=document.createElement('canvas');o.width=o.height=64;const c=o.getContext('2d');const gr=c.createRadialGradient(32,32,2,32,32,32);gr.addColorStop(0,col+'55');gr.addColorStop(1,col+'00');c.fillStyle=gr;c.fillRect(0,0,64,64);return glows[col]=o;}
 function setLevel(level){lv=level;G=lv.lanes.map((_,li)=>geom(lv,li));LW=Math.min(560,Math.max(390,...G.map((g,li)=>g.ox+lv.lanes[li].carts*g.spacing+g.cartW/2+14)));
  V=lv.lanes.map(ln=>({valve:0,pipe:ln.pipes.map(ok=>ok?0:90),pos:-1,fill:Array(ln.carts).fill(0),tilt:Array(ln.carts).fill(0),puddle:0,puddleX:0,patch:0}));
  T=lv.lanes.map(ln=>({open:false,valve:0,pipe:ln.pipes.map(ok=>ok?0:90),pos:-1,fill:Array(ln.carts).fill(0),spill:0,fixed:0}));
  drones=[];packets=[];beams=[];pops=[];parts=[];queue=[];flash=0;resize();}
 function setTargets(lanes,snap){lanes.forEach((L,li)=>{const t=T[li],v=V[li];const prevFill=t.fill.slice();
   t.open=L.open;t.valve=L.open?1:0;t.pipe=L.pipes.map(ok=>ok?0:90);t.pos=L.pos;t.fill=L.carts.map(c=>c.fill);t.fixed=L.fixed?1:0;
   if(L.spill>t.spill){const g=G[li];const k=L.pipes.findIndex(ok=>!ok);v.puddleX=k>=0?g.pipeStart+g.seg*k:(L.leak>=0&&!L.fixed?g.pipeCx[L.leak]:g.ox);}
   t.spill=L.spill;
   prevFill.forEach((f,i)=>{if(f>=1&&t.fill[i]===0)v.tilt[i]=1;});
   if(snap){v.valve=t.valve;v.pipe=t.pipe.slice();v.pos=t.pos;v.fill=t.fill.slice();v.patch=t.fixed;v.puddle=pudR(t.spill);v.tilt=v.tilt.map(()=>0);}});
  if(!running)draw();}
 const pudR=s=>s?Math.min(26+s*16,120):0;
 function resize(){const w=host.clientWidth||LW;cssW=w;scale=w/LW;dpr=Math.min(window.devicePixelRatio||1,2);const h=LH*(lv?lv.lanes.length:1)*scale;
  cv.style.height=h+'px';cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);bg=null;draw();}
 /* drones */
 function setCrew(mode,plan,cfg){drones=[];lastDrone=lv.lanes.map(()=>null);
  if(mode==='solo'){const [x,y]=homeOf('solo',G[0]);drones.push({key:'solo',lane:0,x,y,tx:x,ty:y,ctx:0,glitch:0,act:0});}
  else lv.lanes.forEach((_,li)=>{const used=new Set(plan.filter(a=>a.lane===li).map(a=>agentOf(a,cfg)));['valve','pipe','cart','dump','insp'].forEach(k=>{if(!used.has(k))return;const [x,y]=homeOf(k,G[li]);drones.push({key:k,lane:li,x,y,tx:x,ty:y,ctx:0,glitch:0,act:0});});});
  if(!running)draw();}
 function droneFor(agent,lane){return drones.find(d=>d.key==='solo')||drones.find(d=>d.key===agent&&d.lane===lane);}
 function spot(a){const g=G[a.lane];switch(a.t){
  case 'OPEN':case 'CLOSE':return {d:[g.valveX,g.pipeY-48],p:[g.valveX,g.pipeY]};
  case 'ROT':return {d:[g.pipeCx[a.k],g.pipeY-48],p:[g.pipeCx[a.k],g.pipeY]};
  case 'CART_IN':case 'NEXT':return {d:[g.ox+62,g.cartTop-34],p:[g.ox,g.cartTop+16]};
  case 'DUMP':{const x=g.ox+(a.k-Math.max(T[a.lane].pos,-1))*g.spacing;const cx=Math.min(Math.max(x,30),LW-30);return {d:[cx,g.cartTop-36],p:[Math.min(Math.max(x,12),LW-12),g.cartTop+12]};}
  case 'INSPECT':{const k=lv.lanes[a.lane].leak>=0?lv.lanes[a.lane].leak:0;return {d:[g.pipeCx[k],g.pipeY-48],p:[g.pipeCx[k],g.pipeY]};}}}
 function at(ms,fn){queue.push({at:clock+ms,fn});}
 /* play one engine frame over dur ms; calls done() when the action lands */
 function play(fr,dur,onLand){let landAt=0;fr.acts.forEach(x=>{const d=droneFor(x.agent,x.a.lane);const s=spot(x.a);if(!d)return;
   let lead;
   if(d.key==='solo'){d.tx=s.d[0];d.ty=s.d[1];lead=dur*0.42;}
   else{const prev=lastDrone[x.a.lane];if(x.hand&&prev&&prev!==d){packets.push({a:prev,b:d,t0:clock,dur:dur*0.4});lead=dur*0.45;}else lead=dur*0.18;d.tx=s.d[0];d.ty=s.d[1];lastDrone[x.a.lane]=d;}
   landAt=Math.max(landAt,lead);
   at(lead,()=>{d.ctx=x.ctx||0;d.act=1;beams.push({d,p:s.p,life:1,col:x.ev.botch?'#ff6a3d':AG[d.key][1]});
    if(x.ev.botch){d.glitch=1;pops.push({x:d.x,y:d.y-30,text:'?!',col:'#ff6a3d',life:1});}
    else if(x.ev.err)pops.push({x:s.p[0],y:s.p[1]-16,text:'\u00d7',col:'#ff6a3d',life:1});
    if(x.a.t==='INSPECT'&&!x.ev.botch){const found=/patched/.test(x.ev.msg);pops.push({x:s.p[0],y:s.p[1]-24,text:found?'CRACK FOUND':'LOOKS FINE',col:found?'#ff2bd6':'#9cc3cc',life:1.6});}
    if(x.ev.spill){flash=1;if(/overflowing/.test(x.ev.msg)){const g=G[x.a.lane];spray(g.ox-22,g.cartTop+2,26,-80,-90,g.floorY);spray(g.ox+22,g.cartTop+2,26,80,-90,g.floorY);}}});});
  at(landAt,()=>{setTargets(fr.lanes,false);if(onLand)onLand();});}
 function flush(){const q=queue.slice().sort((a,b)=>a.at-b.at);queue=[];q.forEach(e=>e.fn());}
 function snapTo(lanes){queue=[];packets=[];beams=[];pops=[];parts=[];setTargets(lanes,true);drones.forEach(d=>{d.x=d.tx;d.y=d.ty;d.glitch=0;});draw();}
 /* loop */
 function loop(ts){raf=0;if(!running)return;const dt=Math.min((ts-(last||ts))/1000,0.05);last=ts;clock+=dt*1000;
  if(queue.length){const due=queue.filter(e=>e.at<=clock);if(due.length){queue=queue.filter(e=>e.at>clock);due.sort((a,b)=>a.at-b.at).forEach(e=>e.fn());}}
  tick(dt);if(visible)draw();raf=requestAnimationFrame(loop);}
 function start(){if(RM){return;}if(running)return;running=true;cv.dataset.running='1';last=0;raf=requestAnimationFrame(loop);}
 function stop(){running=false;cv.dataset.running='0';if(raf)cancelAnimationFrame(raf);raf=0;}
 function setVisible(v){const was=visible;visible=v;if(v&&!was)draw();}
 const ease=(v,t,k,dt)=>v+(t-v)*Math.min(1,k*dt);
 function tick(dt){V.forEach((v,li)=>{const t=T[li];v.valve=ease(v.valve,t.valve,7,dt);v.pipe=v.pipe.map((a,k)=>ease(a,t.pipe[k],6,dt));v.pos=ease(v.pos,t.pos,4.5,dt);
   v.fill=v.fill.map((f,i)=>{const tf=t.fill[i];return tf>f?Math.min(tf,f+dt*1.6):ease(f,tf,5,dt);});v.tilt=v.tilt.map(x=>Math.max(0,x-dt*0.9));v.patch=ease(v.patch,t.fixed,4,dt);v.puddle=ease(v.puddle,pudR(t.spill),2.2,dt);});
  drones.forEach(d=>{d.x=ease(d.x,d.tx,5,dt);d.y=ease(d.y,d.ty,5,dt);d.glitch=Math.max(0,d.glitch-dt*1.2);d.act=Math.max(0,d.act-dt*2);});
  beams.forEach(b=>b.life-=dt*2.2);beams=beams.filter(b=>b.life>0);pops.forEach(p=>{p.life-=dt*0.8;p.y-=dt*14;});pops=pops.filter(p=>p.life>0);
  packets=packets.filter(p=>clock-p.t0<p.dur);flash=Math.max(0,flash-dt*1.5);
  parts.forEach(p=>{p.vy+=520*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;if(p.y>p.floor){p.y=p.floor;p.vy*=-0.25;p.vx*=0.5;p.life=Math.min(p.life,0.25);}});parts=parts.filter(p=>p.life>0);
  emitters(dt);}
 function spray(x,y,n,vx,vy,floor,col){for(let i=0;i<n&&parts.length<420;i++)parts.push({x,y,vx:vx+(Math.random()-0.5)*60,vy:vy+(Math.random()-0.5)*50,life:0.9+Math.random()*0.6,floor,col:col||'#00e5ff',r:1.2+Math.random()*1.6});}
 function flowInfo(li){const v=V[li],t=T[li],g=G[li];const open=t.open&&v.valve>0.55;if(!open)return {open:false,to:0,all:false};let to=0;for(let k=0;k<v.pipe.length;k++){if(v.pipe[k]<10)to=k+1;else break;}return {open:true,to,all:to===v.pipe.length};}
 function underCart(li){const v=V[li],t=T[li];if(t.pos<0||Math.abs(v.pos-t.pos)>0.08)return -1;return t.pos;}
 function emitters(dt){V.forEach((v,li)=>{const g=G[li],t=T[li],f=flowInfo(li);if(!f.open)return;const rate=dt*60;
   if(!f.all){const x=g.pipeStart+g.seg*f.to;spray(x,g.pipeY,Math.ceil(rate*1.6),120,-40,g.floorY);return;}
   const ln=lv.lanes[li];if(ln.leak>=0&&!t.fixed&&f.to>ln.leak)spray(g.pipeCx[ln.leak],g.pipeY+8,Math.ceil(rate*0.5),0,30,g.floorY,'#ff7ae3');
   const c=underCart(li);if(c<0)spray(g.ox,g.floorY-4,Math.ceil(rate),0,-120,g.floorY);
});}
 /* drawing. The board's own colours come from CSS so a skin can recolour it; agents keep their colours. */
 function cssv(n,d){try{return getComputedStyle(document.documentElement).getPropertyValue(n).trim()||d;}catch(e){return d;}}
 let ink=null;const INK=()=>ink||(ink=cssv('--board-ink','#0a161d'));
 window.addEventListener('nf:skin',()=>{bg=null;ink=null;draw();});
 function background(W,H){const o=document.createElement('canvas');o.width=W;o.height=H;const c=o.getContext('2d');
  const gr=c.createLinearGradient(0,0,0,H);gr.addColorStop(0,cssv('--board-a','#03070b'));gr.addColorStop(1,cssv('--board-b','#060d14'));c.fillStyle=gr;c.fillRect(0,0,W,H);
  c.strokeStyle=cssv('--board-grid','rgba(0,229,255,0.06)');c.lineWidth=1;const step=22*scale*dpr;for(let x=0;x<W;x+=step){c.beginPath();c.moveTo(x+.5,0);c.lineTo(x+.5,H);c.stroke();}for(let y=0;y<H;y+=step){c.beginPath();c.moveTo(0,y+.5);c.lineTo(W,y+.5);c.stroke();}
  c.setTransform(scale*dpr,0,0,scale*dpr,0,0);if(lv)lv.lanes.forEach((_,li)=>staticLane(c,li));
  return o;}
 function staticLane(c,li){const g=G[li],k=g.tank;
  if(lv.lanes.length>1){c.fillStyle='#7fa9b5';c.font='600 12px "JetBrains Mono",monospace';c.textAlign='right';c.fillText('LINE '+['A','B'][li],LW-12,g.y0+20);if(li>0){c.strokeStyle='rgba(0,229,255,0.15)';c.setLineDash([4,6]);line(c,0,g.y0,LW,g.y0);c.setLineDash([]);}}
  c.fillStyle='#071017';c.fillRect(0,g.floorY,LW,LH-(g.floorY-g.y0));c.strokeStyle='rgba(0,229,255,0.25)';c.lineWidth=1;line(c,0,g.floorY,LW,g.floorY);
  c.strokeStyle='#2a4a55';c.lineWidth=3;line(c,0,g.cartTop+g.cartH+12,LW,g.cartTop+g.cartH+12);
  c.strokeStyle='rgba(0,229,255,0.35)';c.setLineDash([4,4]);c.lineWidth=1.2;c.strokeRect(g.ox-g.cartW/2-5,g.cartTop-6,g.cartW+10,g.cartH+16);c.setLineDash([]);
  c.fillStyle='#08141b';c.strokeStyle='#2d6170';c.lineWidth=2;rr(c,k.x,k.y,k.w,k.h,6);c.fill();c.stroke();
  c.fillStyle='#7fa9b5';c.font='600 10px "JetBrains Mono",monospace';c.textAlign='center';c.fillText('SOURCE',k.x+k.w/2,k.y+k.h+14);
  pipeBody(c,k.x+k.w,g.pipeY,g.valveX-16,g.pipeY,14);pipeBody(c,g.xe-6,g.pipeY,g.ox+7,g.pipeY,14);pipeBody(c,g.ox,g.pipeY-7,g.ox,g.nozzleY,14);
  c.fillStyle='#1c3a46';c.strokeStyle='#2d6170';c.lineWidth=1.5;rr(c,g.ox-11,g.nozzleY-4,22,10,2);c.fill();c.stroke();}
 function draw(){if(!lv||!cv.width)return;const c=g2;c.setTransform(1,0,0,1,0,0);if(!bg)bg=background(cv.width,cv.height);c.drawImage(bg,0,0);
  c.setTransform(scale*dpr,0,0,scale*dpr,0,0);const t=clock/1000;
  lv.lanes.forEach((ln,li)=>drawLane(c,li,t));
  drawParts(c);drawDrones(c,t);drawFx(c,t);
  if(flash>0){c.setTransform(1,0,0,1,0,0);c.fillStyle='rgba(255,90,40,'+(flash*0.18)+')';c.fillRect(0,0,cv.width,cv.height);}}
 function pipeBody(c,x1,y1,x2,y2,w){c.lineCap='butt';c.strokeStyle=INK();c.lineWidth=w+4;line(c,x1,y1,x2,y2);c.strokeStyle='#1c3a46';c.lineWidth=w;line(c,x1,y1,x2,y2);c.strokeStyle='rgba(120,200,220,0.35)';c.lineWidth=2;line(c,x1,y1-w*0.28,x2,y2-w*0.28);}
 function line(c,x1,y1,x2,y2){c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();}
 function liquid(c,pts,t,w){c.save();c.lineCap='round';c.lineJoin='round';c.globalCompositeOperation='lighter';c.strokeStyle='rgba(0,229,255,0.22)';c.lineWidth=w+6;path(c,pts);c.strokeStyle='#00b8d4';c.lineWidth=w;path(c,pts);
  c.setLineDash([6,10]);c.lineDashOffset=-t*70;c.strokeStyle='rgba(210,255,255,0.85)';c.lineWidth=Math.max(1.5,w*0.35);path(c,pts);c.restore();}
 function path(c,pts){c.beginPath();c.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)c.lineTo(pts[i][0],pts[i][1]);c.stroke();}
 function drawLane(c,li,t){const g=G[li],v=V[li],tt=T[li],ln=lv.lanes[li];const f=flowInfo(li);
  const k=g.tank;const lvl=k.y+k.h*0.28+(f.open?Math.sin(t*3)*1.5:0);c.save();rr(c,k.x+3,k.y+3,k.w-6,k.h-6,4);c.clip();c.fillStyle='rgba(0,190,220,0.62)';c.beginPath();c.moveTo(k.x,k.y+k.h);for(let x=k.x;x<=k.x+k.w;x+=6)c.lineTo(x,lvl+Math.sin(x*0.25+t*4)*1.6);c.lineTo(k.x+k.w,k.y+k.h);c.fill();c.strokeStyle='rgba(210,255,255,0.7)';c.lineWidth=1.2;c.beginPath();for(let x=k.x;x<=k.x+k.w;x+=6)c.lineTo(x,lvl+Math.sin(x*0.25+t*4)*1.6);c.stroke();c.restore();
  if(tt.open&&v.valve>0.2)liquid(c,[[k.x+k.w,g.pipeY],[g.valveX-16,g.pipeY]],t,5);
  // pipe segments (rotate into line)
  ln.pipes.forEach((_,i)=>{const cx=g.pipeCx[i];const ang=v.pipe[i]*Math.PI/180;c.save();c.translate(cx,g.pipeY);c.rotate(ang);
   const hw=g.seg/2-3;c.fillStyle=INK();rr(c,-hw-2,-10,hw*2+4,20,3);c.fill();if(!segGrad){segGrad=c.createLinearGradient(0,-9,0,9);segGrad.addColorStop(0,'#2b5664');segGrad.addColorStop(.5,'#13303a');segGrad.addColorStop(1,'#1d3d48');}c.fillStyle=segGrad;rr(c,-hw,-8,hw*2,16,3);c.fill();
   c.fillStyle='#2d6170';c.fillRect(-hw-3,-11,5,22);c.fillRect(hw-2,-11,5,22);
   if(f.open&&i<f.to){c.restore();c.save();liquid(c,[[cx-hw,g.pipeY],[cx+hw,g.pipeY]],t,5);}
   c.restore();
   const aligned=v.pipe[i]<10;c.fillStyle=aligned?'rgba(0,229,255,0.9)':'#ff6a3d';c.font='700 11px "JetBrains Mono",monospace';c.textAlign='center';c.fillText('P'+(i+1),cx,g.pipeY+30);
   if(!aligned){c.strokeStyle='rgba(255,106,61,0.55)';c.setLineDash([3,3]);c.lineWidth=1;c.beginPath();c.arc(cx,g.pipeY,g.seg/2-2,0,Math.PI*2);c.stroke();c.setLineDash([]);}});
  // leak crack / patch
  if(ln.leak>=0){const cx=g.pipeCx[ln.leak];if(v.patch<0.5){c.strokeStyle='rgba(255,122,227,'+(f.open&&f.to>ln.leak?0.95:0.25)+')';c.lineWidth=1.2;c.beginPath();c.moveTo(cx-6,g.pipeY-7);c.lineTo(cx-1,g.pipeY-1);c.lineTo(cx-4,g.pipeY+3);c.lineTo(cx+3,g.pipeY+8);c.stroke();}
   if(v.patch>0.05){c.globalAlpha=v.patch;c.fillStyle='#ff2bd6';rr(c,cx-9,g.pipeY-11,18,22,2);c.fill();c.fillStyle='#05080d';for(let s=-6;s<8;s+=5)c.fillRect(cx-9,g.pipeY+s,18,2);c.globalAlpha=1;}}
  if(f.all){liquid(c,[[g.xe-6,g.pipeY],[g.ox,g.pipeY],[g.ox,g.nozzleY+4]],t,5);}
  // valve wheel
  const vo=v.valve;c.save();c.translate(g.valveX,g.pipeY);c.fillStyle=INK();c.beginPath();c.arc(0,0,17,0,Math.PI*2);c.fill();
  c.rotate(vo*Math.PI*1.5);c.strokeStyle=vo>0.5?'#00e5ff':'#3c6b78';c.lineWidth=3.5;c.beginPath();c.arc(0,0,14,0,Math.PI*2);c.stroke();c.lineWidth=2.5;for(let s=0;s<4;s++){c.rotate(Math.PI/2);line(c,0,0,13,0);}
  c.fillStyle=vo>0.5?'#00e5ff':'#3c6b78';c.beginPath();c.arc(0,0,4,0,Math.PI*2);c.fill();c.restore();
  c.fillStyle=vo>0.5?'#00e5ff':'#7fa9b5';c.font='700 10px "JetBrains Mono",monospace';c.textAlign='center';c.fillText(vo>0.5?'OPEN':'CLOSED',g.valveX,g.pipeY+32);
  // stream
  const uc=underCart(li);if(f.all){const yEnd=uc>=0?g.cartTop+g.cartH-4-(g.cartH-8)*v.fill[uc]:g.floorY;const pts=[];for(let y=g.nozzleY+6;y<=yEnd;y+=4)pts.push([g.ox+Math.sin(y*0.3+t*14)*1.2,y]);if(pts.length>1)liquid(c,pts,t,4);}
  // puddle
  if(v.puddle>1){const r=v.puddle;const pg=c.createRadialGradient(v.puddleX,g.floorY,2,v.puddleX,g.floorY,r);pg.addColorStop(0,'rgba(0,229,255,0.55)');pg.addColorStop(1,'rgba(0,229,255,0.05)');c.fillStyle=pg;c.beginPath();c.ellipse(v.puddleX,g.floorY+4,r,Math.max(4,r*0.14),0,0,Math.PI*2);c.fill();
   c.fillStyle='#ff6a3d';c.font='700 10px "JetBrains Mono",monospace';c.textAlign='center';c.fillText('SPILL ×'+tt.spill,v.puddleX,g.floorY+(LH-(g.floorY-g.y0))-4);}
  // carts
  let offL=0,offR=0;for(let i=0;i<ln.carts;i++){const x=g.ox+(i-v.pos)*g.spacing;if(x+g.cartW/2<0){offL++;continue;}if(x-g.cartW/2>LW){offR++;continue;}drawCart(c,g,x,i,v,tt,t);}
  c.fillStyle='#9cc3cc';c.font='700 11px "JetBrains Mono",monospace';if(offR){c.textAlign='right';c.fillText('+'+offR+' ›',LW-8,g.cartTop+g.cartH+32);}if(offL){c.textAlign='left';c.fillText('‹ +'+offL,8,g.cartTop+g.cartH+32);}}
 function drawCart(c,g,x,i,v,tt,t){const w=g.cartW,h=g.cartH,y=g.cartTop;const tilt=Math.sin(Math.min(1,v.tilt[i])*Math.PI)*0.45;c.save();c.translate(x,y+h);c.rotate(-tilt);c.translate(-x,-(y+h));
  const fill=v.fill[i];const full=tt.fill[i]>=1;c.beginPath();c.moveTo(x-w/2,y);c.lineTo(x+w/2,y);c.lineTo(x+w/2-4,y+h);c.lineTo(x-w/2+4,y+h);c.closePath();c.fillStyle='#0b1820';c.fill();
  c.save();c.clip();if(fill>0.01){const top=y+h-(h-6)*fill;c.fillStyle='rgba(0,200,230,0.9)';c.beginPath();c.moveTo(x-w,y+h);for(let xx=x-w/2;xx<=x+w/2;xx+=4)c.lineTo(xx,top+Math.sin(xx*0.35+t*5)*1.4);c.lineTo(x+w,y+h);c.fill();c.fillStyle='rgba(210,255,255,0.75)';c.fillRect(x-w/2,top-1,w,1.5);}c.restore();
  c.strokeStyle=full?'#00e5ff':'#ffd23f';c.lineWidth=2;c.beginPath();c.moveTo(x-w/2,y);c.lineTo(x+w/2,y);c.lineTo(x+w/2-4,y+h);c.lineTo(x-w/2+4,y+h);c.closePath();c.stroke();
  c.fillStyle='#ffd23f';c.fillRect(x-w/2-2,y-3,w+4,3);
  c.fillStyle=INK();c.strokeStyle='#ffd23f';c.lineWidth=2;[-12,12].forEach(dx=>{c.beginPath();c.arc(x+dx,y+h+6,5,0,Math.PI*2);c.fill();c.stroke();});
  c.fillStyle=fill>0.5?'#04222b':'#ffd23f';c.font='700 12px "JetBrains Mono",monospace';c.textAlign='center';c.fillText('C'+(i+1),x,y+h-8);c.restore();
  if(v.tilt[i]>0.05&&v.tilt[i]<0.9&&!RM)spray(x-w/2,y+6,1,-60,-20,g.floorY,'#00e5ff');}
 function rr(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();}
 function drawParts(c){c.save();c.globalCompositeOperation='lighter';parts.forEach(p=>{c.globalAlpha=Math.max(0,Math.min(1,p.life*1.5));c.fillStyle=p.col;c.fillRect(p.x-p.r,p.y-p.r,p.r*2,p.r*2);});c.restore();}
 function drawDrones(c,t){drones.forEach((d,i)=>{const col=AG[d.key][1];const over=d.ctx>CAP;const j=(over||d.glitch>0)&&!RM?(Math.random()-0.5)*(over?2.5:5)*(d.glitch+0.5):0;const x=d.x+j,y=d.y+Math.sin(t*3+i)*2;
   c.save();c.globalCompositeOperation='lighter';c.drawImage(glow(col),x-30,y-30,60,60);c.restore();
   if(d.glitch>0.05&&!RM){c.globalAlpha=d.glitch*0.8;c.fillStyle='#ff2bd6';c.beginPath();c.arc(x-4,y,11,0,Math.PI*2);c.fill();c.fillStyle='#00e5ff';c.beginPath();c.arc(x+4,y,11,0,Math.PI*2);c.fill();c.globalAlpha=1;}
   // context ring
   c.lineWidth=3;c.strokeStyle='rgba(255,255,255,0.08)';c.beginPath();c.arc(x,y,18,0,Math.PI*2);c.stroke();
   const fr=Math.min(d.ctx/CAP,1);if(fr>0){c.strokeStyle=over?(Math.floor(t*8)%2?'#ff6a3d':'#ffb08f'):col;c.beginPath();c.arc(x,y,18,-Math.PI/2,-Math.PI/2+fr*Math.PI*2);c.stroke();}
   // rotors
   c.strokeStyle='rgba(200,240,255,0.55)';c.lineWidth=1.5;const rw=8*Math.abs(Math.sin(t*40+i));[-9,9].forEach(dx=>{c.beginPath();c.ellipse(x+dx,y-13,rw,1.6,0,0,Math.PI*2);c.stroke();});
   // body
   c.fillStyle='#0b1a22';c.beginPath();c.arc(x,y,11,0,Math.PI*2);c.fill();c.strokeStyle=col;c.lineWidth=2;c.stroke();
   c.fillStyle=col;rr(c,x-6,y-2,12,4,2);c.fill();if(d.act>0){c.globalAlpha=d.act;c.strokeStyle=col;c.lineWidth=1.5;c.beginPath();c.arc(x,y,24+(1-d.act)*10,0,Math.PI*2);c.stroke();c.globalAlpha=1;}
   c.font='700 10px "JetBrains Mono",monospace';c.textAlign='center';c.fillStyle=over?'#ff6a3d':col;c.fillText(over?'OVERLOAD':SHORT[d.key],x,y+33);});}
 function drawFx(c,t){beams.forEach(b=>{c.save();c.globalCompositeOperation='lighter';c.globalAlpha=Math.max(0,b.life);c.strokeStyle=b.col;c.lineWidth=5;c.globalAlpha*=0.25;line(c,b.d.x,b.d.y+8,b.p[0],b.p[1]);c.globalAlpha=Math.max(0,b.life);c.lineWidth=1.5;line(c,b.d.x,b.d.y+8,b.p[0],b.p[1]);c.beginPath();c.arc(b.p[0],b.p[1],6+(1-b.life)*10,0,Math.PI*2);c.stroke();c.restore();});
  packets.forEach(p=>{const u=Math.min(1,(clock-p.t0)/p.dur);const ax=p.a.x,ay=p.a.y,bx=p.b.x,by=p.b.y;const mx=(ax+bx)/2,my=Math.min(ay,by)-40;const q=(s)=>[(1-s)*(1-s)*ax+2*(1-s)*s*mx+s*s*bx,(1-s)*(1-s)*ay+2*(1-s)*s*my+s*s*by];
   c.save();c.globalCompositeOperation='lighter';for(let k=0;k<6;k++){const s=Math.max(0,u-k*0.04);const [x,y]=q(s);c.globalAlpha=(1-k/6)*0.7;c.fillStyle='#ff7ae3';c.beginPath();c.arc(x,y,4-k*0.5,0,Math.PI*2);c.fill();}
   const [x,y]=q(u);c.globalAlpha=1;c.translate(x,y);c.rotate(Math.PI/4);c.fillStyle='#ffe0fa';c.fillRect(-4,-4,8,8);c.restore();
   if(scale>=0.7){c.fillStyle='#ff7ae3';c.font='700 9px "JetBrains Mono",monospace';c.textAlign='center';c.fillText('BRIEF',x,y-10);}});
  pops.forEach(p=>{c.globalAlpha=Math.max(0,Math.min(1,p.life));c.fillStyle=p.col;c.font='800 13px "JetBrains Mono",monospace';c.textAlign='center';c.fillText(p.text,p.x,p.y);c.globalAlpha=1;});}
window.addEventListener('resize',()=>{if(Math.min(window.devicePixelRatio||1,2)!==dpr)resize();});
 let pend=0;const ro=('ResizeObserver' in window)?new ResizeObserver(()=>{if(pend)return;pend=requestAnimationFrame(()=>{pend=0;if(Math.abs((host.clientWidth||0)-cssW)>1)resize();});}):null;if(ro)ro.observe(host);
 return {setLevel,setTargets,setCrew,play,flush,snapTo,start,stop,setVisible,resize,draw,get running(){return running;}};}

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
