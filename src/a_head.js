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
  lanes:[{pipes:[false],carts:3,leak:-1,fill:[0,1],dump:[0]}],prefill:false,expect:'solo',
  verdict:'Solo wins. The whole job fits easily in one agent’s context, so splitting it only adds hand-offs: every brief costs time and tokens and buys nothing.',
  takeaway:'For a small, bounded task, use one agent. Research in the first briefing found subagents made short coding tasks worse.'},
 {id:'long',name:'Long plant',lesson:1,real:'Like a big multi-file refactor',
  story:'Same kind of job, much longer: three pipes, six carts. The program is already written. Run it with one agent, then with a team, and watch the solo agent’s context ring.',
  lanes:[{pipes:[false,true,false],carts:6,leak:-1,fill:[0,1,2,3,4,5],dump:[0]}],prefill:true,expect:'team',
  verdict:'Team wins, even though it is slower. The solo agent’s context overflows after step 14 and it starts dropping steps, so carts overflow. Each team agent only holds its own part of the job and stays under its limit. The team is also cheaper, because the solo agent re-reads its whole growing history on every step.',
  takeaway:'Split long jobs so no single agent has to hold everything. Splitting buys headroom, not infinity: pad the plan far enough and a team agent overflows too.'},
 {id:'twin',name:'Twin lines',lesson:2,real:'Like two features in separate files',
  story:'Two separate lines that share nothing. One cart each. A solo agent has to do line A and then line B. A team can put a crew on each line at once.',
  lanes:[{pipes:[false],carts:2,leak:-1,fill:[0],dump:[]},{pipes:[false],carts:2,leak:-1,fill:[0],dump:[]}],prefill:true,expect:'team',
  verdict:'Team wins on time. The lines are independent, so two crews work them in parallel while the solo agent has to finish line A before it can start line B.',
  takeaway:'Run agents in parallel only when the work truly splits, with no shared files or shared valve. That is Lesson 2: parallel agents in separate worktrees.'},
 {id:'leak',name:'Hidden leak',lesson:3,real:'Like a subtle bug in your own code',
  story:'Pipe 2 has a hairline crack nobody has spotted. The program inspects the pipes before opening the valve. The question is who does the inspecting.',
  lanes:[{pipes:[false,true],carts:2,leak:1,fill:[0],dump:[]}],prefill:true,expect:'team',
  verdict:'Team wins. The solo agent checks its own pipework and sees what it expects to see. A separate Inspector with fresh eyes finds the crack and patches it before the valve opens.',
  takeaway:'Have a separate agent review the work, with only the spec and the result in front of it. That is Lesson 3: review agents.'}
];
