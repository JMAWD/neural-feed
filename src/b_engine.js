function lab(lv,a){return (lv.lanes.length>1?['A','B'][a.lane]+' · ':'')+ACT[a.t][1]+((a.t==='ROT'||a.t==='DUMP')?' '+(a.k+1):'');}
function autoPlan(lv){const p=[];lv.lanes.forEach((ln,li)=>{p.push({t:'CART_IN',lane:li});ln.pipes.forEach((ok,k)=>{if(!ok)p.push({t:'ROT',k,lane:li});});if(ln.leak>=0)p.push({t:'INSPECT',lane:li});ln.fill.forEach((c,j)=>{p.push({t:'OPEN',lane:li},{t:'CLOSE',lane:li});if(j<ln.fill.length-1)p.push({t:'NEXT',lane:li});});ln.dump.forEach(k=>p.push({t:'DUMP',k,lane:li}));});return p;}
function palette(lv){const p=[];lv.lanes.forEach((ln,li)=>{p.push({t:'CART_IN',lane:li});ln.pipes.forEach((_,k)=>p.push({t:'ROT',k,lane:li}));if(ln.leak>=0)p.push({t:'INSPECT',lane:li});p.push({t:'OPEN',lane:li},{t:'CLOSE',lane:li},{t:'NEXT',lane:li});for(let k=0;k<ln.carts;k++)p.push({t:'DUMP',k,lane:li});});return p;}

/* ---------- simulation ---------- */
function initLanes(lv){return lv.lanes.map(ln=>({pipes:ln.pipes.slice(),open:false,pos:-1,carts:Array.from({length:ln.carts},()=>({fill:0,full:false,dumped:false})),leak:ln.leak,fixed:false,spill:0}));}
const clone=x=>JSON.parse(JSON.stringify(x));
const BOTCH={CLOSE:'Solo agent lost track and forgot to close the valve.',ROT:'Solo agent turned the wrong pipe.',NEXT:'Solo agent lost track of which cart was next.',OPEN:'Solo agent forgot to open the valve.',CART_IN:'Solo agent forgot to bring the cart in.',DUMP:'Solo agent forgot to empty the cart.',INSPECT:'Solo agent skipped the inspection.'};
function step(L,a,mode,botch){const ev={msg:'',err:false,spill:false,botch};
 const who=t=>mode==='solo'?'Solo agent':({valve:'Valve agent',pipe:'Pipe agent',cart:'Cart agent',dump:'Dump agent',insp:'Inspector'})[ACT[t][0]];
 if(botch){ev.err=true;ev.msg=BOTCH[a.t];if(a.t==='ROT'){if(L.pipes.length>1){const w=(a.k+1)%L.pipes.length;L.pipes[w]=!L.pipes[w];}else ev.msg='Solo agent lost track and skipped turning the pipe.';}}
 else switch(a.t){
  case 'CART_IN':if(L.pos>=0){ev.err=true;ev.msg='A cart is already under the outlet.';}else{L.pos=0;ev.msg=who(a.t)+' rolled cart 1 under the outlet.';}break;
  case 'ROT':L.pipes[a.k]=!L.pipes[a.k];ev.msg=who(a.t)+' turned pipe '+(a.k+1)+(L.pipes[a.k]?' into line.':' out of line.');break;
  case 'OPEN':if(L.open){ev.err=true;ev.msg='The valve was already open.';}else{L.open=true;ev.msg=who(a.t)+' opened the valve.';}break;
  case 'CLOSE':if(!L.open){ev.err=true;ev.msg='The valve was already closed.';}else{L.open=false;ev.msg=who(a.t)+' closed the valve.';}break;
  case 'NEXT':if(L.pos<0){ev.err=true;ev.msg='No cart is in place yet.';}else if(L.pos>=L.carts.length-1){ev.err=true;ev.msg='No more carts on the track.';}else{if(L.open){L.spill++;ev.spill=true;ev.msg='The line moved with the valve open. Liquid on the floor.';}else ev.msg=who(a.t)+' moved the line one cart down.';L.pos++;}break;
  case 'DUMP':{const c=L.carts[a.k];if(!c||c.fill<1){ev.err=true;ev.msg='Cart '+(a.k+1)+' has nothing in it to empty.';}else{c.fill=0;c.dumped=true;ev.msg=who(a.t)+' emptied cart '+(a.k+1)+'.';}}break;
  case 'INSPECT':if(L.leak>=0&&!L.fixed){if(mode==='solo')ev.msg='Solo agent checked its own pipework: “looks fine”. It missed the crack.';else{L.fixed=true;ev.msg='Inspector found a crack in pipe '+(L.leak+1)+' and patched it.';}}else ev.msg=who(a.t)+' checked the line. All good.';break;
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

function simulate(lv,plan,mode){const lanes=initLanes(lv);const frames=[];let ctx=0,tokens=0,errors=0;
 if(mode==='solo'){let t=0;plan.forEach((a,i)=>{ctx++;const botch=ctx>CAP&&(ctx-CAP)%2===1;const ev=step(lanes[a.lane],a,mode,botch);if(ev.err)errors++;tokens+=200+60*ctx;t+=1;frames.push({lanes:clone(lanes),acts:[{i,a,ev,agent:'solo',hand:false,ctx}],ctx,time:t,tokens,errors});});}
 else{const laneT=lv.lanes.map(()=>0),last=lv.lanes.map(()=>null),actx={};
  const q=lv.lanes.map((_,li)=>plan.map((a,i)=>({a,i})).filter(x=>x.a.lane===li));const n=Math.max(0,...q.map(x=>x.length));
  for(let s=0;s<n;s++){const acts=[];q.forEach((qq,li)=>{const x=qq[s];if(!x)return;const ag=ACT[x.a.t][0];const hand=!!last[li]&&last[li]!==ag;last[li]=ag;laneT[li]+=1+(hand?HAND:0);tokens+=250+(hand?450:0);const key=li+':'+ag;actx[key]=(actx[key]||0)+1;const c=actx[key];const ev=step(lanes[li],x.a,mode,c>CAP&&(c-CAP)%2===1);if(ev.botch)ev.msg=ev.msg.replace('Solo agent',({valve:'Valve agent',pipe:'Pipe agent',cart:'Cart agent',dump:'Dump agent',insp:'Inspector'})[ag]);if(ev.err)errors++;acts.push({i:x.i,a:x.a,ev,agent:ag,hand,ctx:c});});frames.push({lanes:clone(lanes),acts,ctx:0,time:Math.max(...laneT),tokens,errors});}}
 const spills=lanes.reduce((s,L)=>s+L.spill,0);
 const goals=lv.lanes.every((ln,li)=>{const L=lanes[li];return ln.fill.every(k=>L.carts[k].full)&&ln.dump.every(k=>L.carts[k].dumped&&L.carts[k].fill===0)&&!L.open;});
 const last=frames[frames.length-1];
 return {frames,ok:goals&&spills===0&&plan.length>0,goals,spills,errors,time:last?last.time:0,tokens,steps:plan.length};}
