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
