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
