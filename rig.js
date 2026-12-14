/* RIG: what this computer can run.
   detect(): reads what a browser exposes (GPU name via WebGL, CPU threads, a capped RAM hint).
   fit(): decides whether a model fits a rig, from its parameter count or quantized file sizes.
   Works in the browser (window.Rig) and in Node (module.exports) so the logic is unit-tested. */
(function(root){
'use strict';
// VRAM in GB for common GPUs, most specific first. Laptop variants before desktop ones.
const GPUS=[
 [/rtx\s*5090/i,32],[/rtx\s*5080.*laptop/i,16],[/rtx\s*5080/i,16],[/rtx\s*5070\s*ti.*laptop/i,12],[/rtx\s*5070\s*ti/i,16],[/rtx\s*5070.*laptop/i,8],[/rtx\s*5070/i,12],[/rtx\s*5060\s*ti/i,16],[/rtx\s*5060.*laptop/i,8],[/rtx\s*5060/i,8],
 [/rtx\s*4090.*laptop/i,16],[/rtx\s*4090/i,24],[/rtx\s*4080.*laptop/i,12],[/rtx\s*4080/i,16],[/rtx\s*4070\s*ti\s*super/i,16],[/rtx\s*4070\s*ti/i,12],[/rtx\s*4070\s*super/i,12],[/rtx\s*4070.*laptop/i,8],[/rtx\s*4070/i,12],
 [/rtx\s*4060\s*ti/i,8],[/rtx\s*4060.*laptop/i,8],[/rtx\s*4060/i,8],[/rtx\s*4050/i,6],
 [/rtx\s*3090/i,24],[/rtx\s*3080\s*ti.*laptop/i,16],[/rtx\s*3080\s*ti/i,12],[/rtx\s*3080.*laptop/i,8],[/rtx\s*3080/i,10],[/rtx\s*3070/i,8],[/rtx\s*3060.*laptop/i,6],[/rtx\s*3060/i,12],[/rtx\s*3050/i,4],
 [/rtx\s*2080\s*ti/i,11],[/rtx\s*2080/i,8],[/rtx\s*2070/i,8],[/rtx\s*2060/i,6],[/gtx\s*1080\s*ti/i,11],[/gtx\s*1080/i,8],[/gtx\s*1070/i,8],[/gtx\s*1060/i,6],
 [/rx\s*7900\s*xtx/i,24],[/rx\s*7900\s*xt/i,20],[/rx\s*7900\s*gre/i,16],[/rx\s*7800\s*xt/i,16],[/rx\s*7700\s*xt/i,12],[/rx\s*7600/i,8],[/rx\s*9070/i,16],[/rx\s*9060\s*xt/i,16],
 [/rx\s*6950|rx\s*6900|rx\s*6800/i,16],[/rx\s*6750|rx\s*6700/i,12],[/rx\s*6650|rx\s*6600/i,8],
 [/arc.*a770/i,16],[/arc.*a750/i,8],[/arc.*b580/i,12],[/arc.*b570/i,10]
];
const num=(v,lo,hi)=>{const n=Number(v);return Number.isFinite(n)&&n>=lo&&n<=hi?n:null;};
function cleanGpu(raw){const s=String(raw||'').trim();if(!s)return '';
 const m=s.match(/^ANGLE \(([^,]+),\s*(.+?)(?:\s*\(0x[0-9a-f]+\))?\s*(?:Direct3D|OpenGL|Vulkan|Metal|vs_|,|\)\s*$)/i);
 let n=m?m[2]:s;n=n.replace(/\s*\(0x[0-9a-f]+\)/ig,'').replace(/\s*Direct3D.*$/i,'').replace(/^(NVIDIA|AMD|Intel)\s*,\s*/i,'').trim();return n.slice(0,80);}
function vramFor(name){const s=String(name||'');for(const [re,gb] of GPUS)if(re.test(s))return gb;return null;}
function isApple(name){return /apple\s*(m\d|gpu)/i.test(String(name||''));}
/* Browser detection. Best effort: browsers hide or round some of this on purpose. */
function detect(nav,doc){nav=nav||(typeof navigator!=='undefined'?navigator:{});doc=doc||(typeof document!=='undefined'?document:null);
 const out={threads:num(nav.hardwareConcurrency,1,512),ram_hint:num(nav.deviceMemory,0.25,1024),gpu_raw:'',gpu:'',vram_gb:null,unified:false,os:'',notes:[]};
 const ua=String(nav.userAgent||'');out.os=/Windows/.test(ua)?'Windows':/Mac OS X|Macintosh/.test(ua)?'macOS':/Android/.test(ua)?'Android':/iPhone|iPad/.test(ua)?'iOS':/Linux/.test(ua)?'Linux':'';
 try{if(doc){const c=doc.createElement('canvas');const gl=c.getContext('webgl')||c.getContext('experimental-webgl');if(gl){const ext=gl.getExtension('WEBGL_debug_renderer_info');out.gpu_raw=String((ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))||gl.getParameter(gl.RENDERER)||'');}}}catch(e){}
 out.gpu=cleanGpu(out.gpu_raw);out.vram_gb=vramFor(out.gpu);
 if(isApple(out.gpu)||(out.os==='macOS'&&/apple/i.test(out.gpu_raw))){out.unified=true;out.notes.push('Apple Silicon shares memory between CPU and GPU.');}
 if(out.ram_hint!=null&&out.ram_hint>=8)out.notes.push('Browsers cap the memory they report at 8 GB, so enter your real RAM.');
 if(out.gpu&&out.vram_gb==null&&!out.unified)out.notes.push('Unknown GPU memory: enter your VRAM.');
 if(!out.gpu)out.notes.push('This browser hides the GPU model. Enter it yourself.');
 return out;}
/* Fit a model to a rig. spec: {params_b, active_b?, q4_gb?, q8_gb?}. rig: {vram_gb, ram_gb, unified}. */
function fit(spec,rig){spec=spec||{};rig=rig||{};
 const p=num(spec.params_b,0.05,5000),act=num(spec.active_b,0.05,5000);
 const q4=num(spec.q4_gb,0.05,5000)??(p!=null?p*0.57:null),q8=num(spec.q8_gb,0.05,10000)??(p!=null?p*1.07:null);
 if(q4==null)return {level:'unknown',label:'Size not stated',need:null};
 const ram=num(rig.ram_gb,1,4096)||0,unified=!!rig.unified;const vram=unified?ram*0.7:(num(rig.vram_gb,0,1024)||0);
 const OV=1.5;const need=Math.round((q4+OV)*10)/10;
 if(!vram&&!ram)return {level:'unknown',label:'Set up this rig to check',need};
 if(q8!=null&&q8+OV<=vram)return {level:'gpu',label:unified?'Runs in unified memory, even at Q8':'Runs fully on the GPU, even at Q8',need};
 if(q4+OV<=vram)return {level:'gpu',label:unified?'Runs in unified memory at Q4':'Runs fully on the GPU at Q4',need};
 const budget=unified?0:vram+Math.max(0,ram*0.75-4);
 if(!unified&&q4+OV<=budget){const moe=act!=null&&p!=null&&act<p*0.5;return moe&&act<=20?{level:'offload',label:'Runs with CPU offload at usable speed (only '+fmt(act)+'B active)',need}:{level:'offload',label:'Runs with CPU offload, but slowly',need};}
 return {level:'no',label:'Too big for this machine (needs about '+Math.ceil(q4+OV)+' GB)',need};}
function fmt(n){return n>=10?String(Math.round(n)):String(Math.round(n*10)/10);}
const api={detect,fit,cleanGpu,vramFor,GPUS};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Rig=api;
})(typeof window!=='undefined'?window:globalThis);
