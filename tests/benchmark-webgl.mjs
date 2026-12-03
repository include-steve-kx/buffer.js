import {chromium} from '@playwright/test';
import {writeFile,mkdir,readFile,readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {signIn} from './computer-session.js';

const base=process.env.WEBGL_URL??'http://127.0.0.1:5186';
const output=process.env.WEBGL_BENCH_OUTPUT??'docs/webgl-benchmark';
const rounds=Number(process.env.WEBGL_BENCH_ROUNDS??5),seconds=Number(process.env.WEBGL_BENCH_SECONDS??5),warmup=Number(process.env.WEBGL_BENCH_WARMUP??120);
const phase=process.env.WEBGL_BENCH_PHASE??'all';
const workloadFilter=process.env.WEBGL_BENCH_WORKLOADS?.split(','),presetFilter=process.env.WEBGL_BENCH_PRESETS?.split(','),dprFilter=process.env.WEBGL_BENCH_DPRS?.split(',').map(Number);
const summary=a=>{const sorted=[...a].sort((a,b)=>a-b);return{medianMs:sorted[Math.floor(sorted.length*.5)]??0,p95Ms:sorted[Math.floor(sorted.length*.95)]??0,maxMs:sorted.at(-1)??0,samples:sorted.length};};
const presets={
 off:{enabled:false},fisheye:{enabled:true,led:false,scanlines:false,vignette:false,bloom:false,fisheye:true},
 original:{enabled:true,led:false,scanlines:false,vignette:false,fisheye:false,bloom:true,bloomMethod:'svg'},
 soft:{enabled:true,led:false,scanlines:false,vignette:false,fisheye:false,bloom:true,bloomMethod:'svg-glow'},
 default:{enabled:true,led:true,scanlines:true,vignette:true,fisheye:true,bloom:true,bloomMethod:'svg'},
 'default-soft':{enabled:true,led:true,scanlines:true,vignette:true,fisheye:true,bloom:true,bloomMethod:'svg-glow'},
};
const defaults={ledStrength:.12,ledPitch:5,scanlineStrength:.08,scanlinePitch:8,vignetteStrength:.3,fisheyeStrength:.08,bloomStrength:1,bloomRadius:8,bloomThreshold:.25};
const cases=[],cold=[],gpu=[],traces=[],errors=[];
let randomState=0x7f4a7c15;const orders=new Map();
function orderFor(round,key){
 if(!orders.has(key)){const order=Array.from({length:rounds},(_,i)=>i%2);for(let i=order.length-1;i>0;i--){randomState^=randomState<<13;randomState^=randomState>>>17;randomState^=randomState<<5;const j=(randomState>>>0)%(i+1);[order[i],order[j]]=[order[j],order[i]];}orders.set(key,order);}
 return orders.get(key)[round]?['webgl2','html']:['html','webgl2'];
}
const browser=await chromium.launch({channel:'chrome'}),info=await browser.newBrowserCDPSession(),system=await info.send('SystemInfo.getInfo');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
let hash=createHash('sha256');try{for(const file of (await readdir('dist/assets')).sort())if(/\.(js|css)$/.test(file))hash.update(await readFile('dist/assets/'+file));}catch{}
const environment={date:new Date().toISOString(),sourceCommit:git('rev-parse','HEAD'),runtimeDirty:git('diff','HEAD','--','src','renderer','computer','playground'),bundleSha256:hash.digest('hex'),harnessSha256:createHash('sha256').update(await readFile(new URL(import.meta.url))).digest('hex'),hardware:execFileSync('/usr/sbin/sysctl',['-n','machdep.cpu.brand_string'],{encoding:'utf8'}).trim(),os:execFileSync('/usr/bin/sw_vers',['-productVersion'],{encoding:'utf8'}).trim(),browser:browser.version(),gpu:system.gpu.devices,featureStatus:system.gpu.featureStatus,base,rounds,seconds,warmup,warmupPolicy:'120 frames on first condition/backend; 12 settling frames for subsequent paired rounds. Timed CPU/CDP measurements exclude warm-up.'};
await mkdir('docs',{recursive:true});

async function open(view,route='/computer.html?renderer=webgl2',origin=base){
 const start=performance.now(),page=await browser.newPage({viewport:{width:view.width,height:view.height},deviceScaleFactor:view.dpr});page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+route);await page.waitForFunction(()=>window.bufferComputer||window.bufferDesktop);
 const startupMs=performance.now()-start;
 const initialInfo=await page.evaluate(async()=>{const c=window.bufferComputer??window.bufferDesktop;await c.screen.rendererReady;return c.screen.rendererInfo;});
 const readyMs=performance.now()-start;await signIn(page);
 await page.evaluate(async()=>{const c=window.bufferComputer??window.bufferDesktop;await c.screen.rendererReady;
  if(window.bufferComputer){await c.setSetting('motion',false);await c.setSetting('idleEnabled',false);}else c.state.paused=true;
  const original=c.buffer.draw.bind(c.buffer);window.bench={active:false,renderer:[],eventAge:[],handlers:[],lastMs:0,sequence:0,submitted:0};
  c.buffer.draw=function(){const start=performance.now();original();const b=window.bench;b.lastMs=performance.now()-start;
   if(b.active){b.renderer.push(b.lastMs);if(b.sequence!==b.submitted){b.eventAge.push(performance.now()-b.eventStamp);b.submitted=b.sequence;}}
  };
  const stage=document.querySelector('#stage');
  stage.addEventListener('pointermove',e=>{if(bench.active){bench.handlerStart=performance.now();bench.eventStamp=e.timeStamp;bench.sequence++;}},{capture:true});
  stage.addEventListener('pointermove',()=>{if(bench.active)bench.handlers.push(performance.now()-bench.handlerStart);});
 });
 return{page,startupMs,readyMs,initialInfo};
}

async function setup(page,workload,backend,preset){
 return page.evaluate(async({workload,backend,preset,defaults})=>{
  const c=window.bufferComputer??window.bufferDesktop,switchStart=performance.now();if(c.screen.setRenderer)await c.screen.setRenderer(backend);const switchMs=performance.now()-switchStart;
  if(c.screen.rendererInfo&&c.screen.rendererInfo.effective!==backend)throw Error('Wrong effective backend: '+JSON.stringify(c.screen.rendererInfo));
  await c.screen.display.configure({...defaults,...preset});
  window.benchWorkload=workload;window.benchWindow=null;
  if(window.bufferComputer){
   for(const w of [...c.manager.windows])c.closeWindow(w,true);
   if(['axes','shuffle'].includes(workload)){const w=c.openApp('effects',{effect:workload==='axes'?'axes3d':'text-shuffle',paused:true,frozen:0},{animate:false});c.manager.maximize(w);window.benchWindow=w;}
   if(workload==='window'){
    c.openApp('effects',{effect:'axes3d',paused:true,frozen:3},{animate:false,bounds:{x:3,y:3,width:85,height:35}});
    window.benchWindow=c.openApp('notebook',{text:Array.from({length:50},(_,i)=>'window line '+i+' abcdefghijklmnopqrstuvwxyz').join('\n')},{animate:false,bounds:{x:18,y:9,width:75,height:28}});
   }
   if(workload==='drawing'){
    const w=c.openApp('draw',{}, {animate:false});c.manager.maximize(w);window.benchWindow=w;
    for(let y=-55;y<55;y++)for(let x=-100;x<100;x++)if(((x*13+y*7)&7)<3)w.data.cells.set(`${x},${y}`,{c:'@#+*'[Math.abs(x+y)%4],color:'#c9cbd0',backgroundColor:'#10167d'});
   }
   if(workload==='terminal'){
    const w=c.openApp('terminal',{}, {animate:false});c.manager.maximize(w);window.benchWindow=w;
    w.data.shell.output=Array.from({length:600},(_,i)=>'entry '+i+'  0123456789 abcdefghijklmnopqrstuvwxyz');
   }
   if(workload==='photo'){
    const w=c.openApp('photobooth',{}, {animate:false});c.manager.maximize(w);window.benchWindow=w;w.data.grid=true;
    const camera=c.photoCamera(w);camera.demo();const update=camera.update.bind(camera);camera.mode='fixture';
    window.benchPhotoUpdate=frame=>{camera.mode='demo';camera.lastSample=-Infinity;update(frame*120,frame/60);camera.mode='fixture';};
   }
  }else{
   c.windows.clear();c.state.inspector=false;c.setMode('automata');c.state.paused=true;c.state.simulationEnabled=true;c.automaton.setRule('B3678/S34678');c.automaton.clear();c.camera.home();c.camera.zoom=1;
   for(let y=-50;y<50;y++)for(let x=-100;x<100;x++)if(((Math.imul(x+100,374761393)^Math.imul(y+50,668265263))>>>0)%100<45)c.automaton.set(x,y,1);
   window.benchSeed=c.automaton.snapshot();
  }
  window.benchStep=frame=>{
   const c=window.bufferComputer??window.bufferDesktop,w=window.benchWindow;
   if(workload==='axes'||workload==='shuffle')w.data.frozen=frame/60;
   if(workload==='window')w.bounds=c.manager.fit({x:20+Math.round(Math.sin(frame*.04)*12),y:8+Math.round(Math.cos(frame*.04)*4),width:75+Math.round(Math.sin(frame*.025)*12),height:27+Math.round(Math.cos(frame*.025)*5)});
   if(workload==='drawing'){w.data.camera.x=Math.sin(frame*.03)*12;w.data.camera.y=Math.cos(frame*.02)*8;w.data.camera.zoom=1+Math.sin(frame*.02)*.2;}
   if(workload==='terminal'){w.data.shell.output.push('render frame '+frame+' @ . : # %');if(w.data.shell.output.length>800)w.data.shell.output.shift();w.data.scroll=frame%160;}
   if(workload==='photo')benchPhotoUpdate(frame);
   if(workload==='automata'){if(frame%32===0)c.automaton.restore(window.benchSeed);c.automaton.step();}
  };
  bench.active=false;c.render();
  const r=c.screen.display.renderer,gl=r?.gl,ext=gl?.getExtension('WEBGL_debug_renderer_info');
  return{grid:[c.screen.cols,c.screen.rows],settings:c.screen.display.settings,font:c.screen.typography,framebuffer:[Math.round(innerWidth*devicePixelRatio),Math.round(innerHeight*devicePixelRatio)],info:c.screen.rendererInfo,switchMs,gpuRenderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null};
 },{workload,backend,preset:presets[preset],defaults});
}

async function sample(page,workload,{measure=true,frames=null,warmFrames=warmup}={}){
 return page.evaluate(async({workload,seconds,warmup,warmFrames,measure,frames})=>{
  const c=window.bufferComputer??window.bufferDesktop,b=bench;
  b.active=false;for(let i=0;i<(measure?warmFrames:0);i++){await new Promise(requestAnimationFrame);benchStep(i);c.render();}
  b.renderer=[];b.eventAge=[];b.handlers=[];b.sequence=b.submitted=0;b.active=true;
  const initial=c.screen.rendererInfo?.diagnostics??{...c.buffer.stats},fullStart=c.renderStats?.fullFrames,patchStart=c.renderStats?.pointerFrames;
  const cpu=[],compose=[],layout=[],model=[],intervals=[];let previous,start=performance.now(),frame=0;
  do{
   const now=await new Promise(requestAnimationFrame);if(previous!==undefined)intervals.push(now-previous);previous=now;
   const m=performance.now();benchStep(frame+(measure?warmup:0));model.push(performance.now()-m);
   const t=performance.now();c.render(now);const after=performance.now();void document.querySelector('#stage').offsetHeight;
   const flush=performance.now()-after;layout.push(flush);cpu.push(performance.now()-t);compose.push(after-t-b.lastMs);frame++;
  }while(frames?frame<frames:performance.now()-start<seconds*1000);
  b.active=false;return{cpu,compose,layout,model,intervals,renderer:b.renderer,eventAge:b.eventAge,handlers:b.handlers,wallMs:performance.now()-start,frames:frame,
   fullFrames:c.renderStats?.fullFrames-fullStart,pointerFrames:c.renderStats?.pointerFrames-patchStart,initial,final:c.screen.rendererInfo?.diagnostics??{...c.buffer.stats}};
 },{workload,seconds,warmup,warmFrames,measure,frames});
}

async function pointerSample(page,warmFrames=warmup){
 await page.mouse.move(20,300);
 await page.evaluate(async warmup=>{bench.active=false;for(let i=0;i<warmup;i++)await new Promise(requestAnimationFrame);bench.renderer=[];bench.eventAge=[];bench.handlers=[];bench.sequence=bench.submitted=0;bench.active=true;bench.running=true;},warmFrames);
 const sampler=page.evaluate(async()=>{const c=bufferComputer,initial=c.screen.rendererInfo.diagnostics,intervals=[];let last;const start=performance.now();while(bench.running){const now=await new Promise(requestAnimationFrame);if(last!==undefined)intervals.push(now-last);last=now;}bench.active=false;return{intervals,renderer:bench.renderer,eventAge:bench.eventAge,handlers:bench.handlers,wallMs:performance.now()-start,frames:intervals.length,initial,final:c.screen.rendererInfo.diagnostics};});
 const viewport=page.viewportSize(),start=performance.now();let events=0;
 while(performance.now()-start<seconds*1000){await page.mouse.move(40+(events*31)%(viewport.width-80),viewport.height*.55+Math.sin(events*.21)*viewport.height*.18);events++;const wait=start+events*(1000/120)-performance.now();if(wait>0)await new Promise(r=>setTimeout(r,wait));}
 await page.evaluate(()=>{bench.running=false;});return{...await sampler,inputEvents:events};
}

function summarized(raw){const r={...raw};for(const key of ['cpu','compose','layout','model','intervals','renderer','eventAge','handlers'])if(Array.isArray(r[key]))r[key]=summary(r[key]);r.over25MsIntervals=raw.intervals.filter(x=>x>25).length;r.over50MsIntervals=raw.intervals.filter(x=>x>50).length;return r;}
async function warm(page,workload,frames){
 if(workload==='pointer')await page.mouse.move(20,300);
 await page.evaluate(async({workload,frames})=>{bench.active=false;const c=window.bufferComputer??window.bufferDesktop;for(let i=0;i<frames;i++){await new Promise(requestAnimationFrame);if(workload!=='pointer'){benchStep(i);c.render();}}},{workload,frames});
}
async function save(){await writeFile(output+'.json',JSON.stringify({environment,cold,gpu,traces,cases:cases.map(({raw,...c})=>({...c,measurement:summarized(raw)})),errors},null,2));await writeFile(output+'.raw.json.gz',gzipSync(JSON.stringify({environment,cases,cold,gpu,traces,errors})));}

async function finishTrace(cdp){
 const done=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve));await cdp.send('Tracing.end');const {stream}=await done;let text='';
 for(;;){const chunk=await cdp.send('IO.read',{handle:stream});text+=chunk.base64Encoded?Buffer.from(chunk.data,'base64').toString():chunk.data;if(chunk.eof)break;}await cdp.send('IO.close',{handle:stream});
 const events=JSON.parse(text).traceEvents;
 return Object.fromEntries(['Paint','RasterTask','GPUTask','Layout','UpdateLayoutTree','DrawFrame'].map(name=>{const a=events.filter(e=>e.name===name&&e.ph==='X'&&Number.isFinite(e.dur)).map(e=>e.dur/1000);return[name,{...summary(a),totalThreadWallMs:a.reduce((n,v)=>n+v,0)}];}));
}

try{
 const views=[{width:1920,height:1080,dpr:1},{width:1920,height:1080,dpr:2}];
 const warmed=new Set();const warmFramesFor=key=>{if(warmed.has(key))return Math.min(12,warmup);warmed.add(key);return warmup;};
 if(phase==='all'||phase==='timing')for(const view of views.filter(v=>!dprFilter||dprFilter.includes(v.dpr))){
  const {page}=await open(view);const cdp=await page.context().newCDPSession(page);await cdp.send('Performance.enable');
  // The sign-in notice suppresses the sparse pointer path for five seconds.
  // Let it expire before collecting either backend, rather than biasing pair 1.
  await page.waitForTimeout(5100);
  for(const workload of ['pointer','axes','shuffle','window','drawing','terminal','photo'].filter(w=>!workloadFilter||workloadFilter.includes(w))){
   const conditions=(['pointer','axes','shuffle','window','drawing'].includes(workload)?Object.keys(presets):['off','default']).filter(p=>!presetFilter||presetFilter.includes(p));
   for(const preset of conditions)for(let round=0;round<rounds;round++){
    for(const backend of orderFor(round,[view.dpr,workload,preset].join(':'))){
     const setupData=await setup(page,workload,backend,preset);
     const warmFrames=warmFramesFor([view.dpr,workload,preset,backend].join(':'));
     await warm(page,workload,warmFrames);const before=await cdp.send('Performance.getMetrics');
     const raw=workload==='pointer'?await pointerSample(page,0):await sample(page,workload,{warmFrames:0});
     raw.warmFrames=warmFrames;
     const after=await cdp.send('Performance.getMetrics'),metric=(d,n)=>d.metrics.find(x=>x.name===n)?.value??0;
     const metrics=Object.fromEntries(['TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration','LayoutCount'].map(n=>[n,metric(after,n)-metric(before,n)]));
     const item={view,workload,preset,round,backend,...setupData,metrics,raw};cases.push(item);
    }
    await save();console.log(JSON.stringify({view,workload,preset,round,pair:cases.slice(-2).map(c=>({backend:c.backend,renderer:summary(c.raw.renderer),raf:summary(c.raw.intervals),event:summary(c.raw.eventAge??[])}))}));
   }
  }await page.close();
  if(!workloadFilter||workloadFilter.includes('automata')){
  const {page:life}=await open(view,'/?renderer=webgl2');
  for(const preset of ['off','default'].filter(p=>!presetFilter||presetFilter.includes(p)))for(let round=0;round<rounds;round++)for(const backend of orderFor(round,'automata:'+view.dpr+':'+preset)){
   const setupData=await setup(life,'automata',backend,preset),warmFrames=warmFramesFor('automata:'+view.dpr+':'+preset+':'+backend),raw=await sample(life,'automata',{warmFrames});raw.warmFrames=warmFrames;cases.push({view,workload:'automata',preset,round,backend,...setupData,raw});await save();
  }await life.close();}
 }
 if(phase==='all'||phase==='baseline')for(const view of views)for(const preset of ['off','default'])for(let round=0;round<rounds;round++){
  for(const variant of round%2?['retained','baseline']:['baseline','retained']){
   const origin=variant==='baseline'?(process.env.WEBGL_BASELINE_URL??'http://127.0.0.1:5187'):base;
   const {page}=await open(view,'/computer.html?renderer=html',origin),setupData=await setup(page,'axes','html',preset),raw=await sample(page,'axes');
   cases.push({view,workload:'html-reference',preset,round,backend:variant,...setupData,origin,raw});await page.close();await save();
  }console.log(JSON.stringify({baseline:true,view,preset,round}));
 }
 if(phase==='all'||phase==='diagnostics'){
  for(const backend of ['html','webgl2'])for(let round=0;round<5;round++){
   const {page,startupMs,readyMs,initialInfo}=await open(views[0],'/computer.html?renderer='+backend);
   const changes=await page.evaluate(async()=>{const c=bufferComputer,times=[];for(const font of ['iosevka-fixed','victor-mono-italic','ibm-plex-mono']){const t=performance.now();await c.setSetting('font',font);times.push({font,ms:performance.now()-t});}return{fontChanges:times,info:c.screen.rendererInfo};});cold.push({backend,round,startupMs,readyMs,initialInfo,...changes});await page.close();
  }
  const {page}=await open(views[1]);
  for(const preset of Object.keys(presets)){
   await setup(page,'axes','webgl2',preset);await warm(page,'axes',120);
   await page.evaluate(()=>{const r=bufferComputer.screen.display.renderer;r.timer.clear();r.timer.samples={};r.profiling=true;});await sample(page,'axes',{frames:120,warmFrames:0});
   await page.evaluate(async()=>{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);const r=bufferComputer.screen.display.renderer;r.timer.poll();r.profiling=false;});
   gpu.push({preset,passes:await page.evaluate(()=>bufferComputer.screen.display.renderer.timer.samples)});
  }await page.close();
  const diagnostic=await open(views[1]),cdp=await diagnostic.page.context().newCDPSession(diagnostic.page);
  for(const workload of ['pointer','axes'])for(const backend of ['html','webgl2']){
   await setup(diagnostic.page,workload,backend,'default');await sample(diagnostic.page,workload,{measure:false,frames:120});
   await cdp.send('Tracing.start',{categories:'devtools.timeline,cc,gpu,viz,benchmark',transferMode:'ReturnAsStream'});
   const raw=workload==='pointer'?await pointerSample(diagnostic.page):await sample(diagnostic.page,workload,{measure:false,frames:180});
   traces.push({workload,backend,summary:await finishTrace(cdp),observed:summarized(raw)});
  }await diagnostic.page.close();
  // One matched historical geometry; no historical numbers are mixed into it.
  const view={width:1676,height:907,dpr:2},old=await open(view);
  for(const preset of ['default','default-soft'])for(let round=0;round<rounds;round++)for(const backend of orderFor(round,'historical:'+preset)){
   const setupData=await setup(old.page,'axes',backend,preset),raw=await sample(old.page,'axes');cases.push({view,workload:'axes',preset,round,backend,...setupData,raw});
  }await old.page.close();
 }
 if(phase==='all'||phase==='fonts'){
  const view=views[1],{page}=await open(view);
  for(const font of ['iosevka-fixed','victor-mono-italic']){
   await page.evaluate(async font=>{await bufferComputer.setSetting('font',font);},font);
   for(const preset of ['off','default'])for(let round=0;round<rounds;round++)for(const backend of orderFor(round,'font:'+font+':'+preset)){
    const setupData=await setup(page,'shuffle',backend,preset),raw=await sample(page,'shuffle');
    cases.push({view,workload:'font-shuffle',preset,round,backend,...setupData,raw});await save();
   }console.log(JSON.stringify({font,completed:true}));
  }await page.close();
 }
 await save();if(errors.length)throw Error(errors.join('\n'));console.log(JSON.stringify({completed:true,cases:cases.length,cold:cold.length,gpu:gpu.length,output}));
}finally{await browser.close();}
