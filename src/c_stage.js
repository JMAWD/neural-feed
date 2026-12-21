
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
