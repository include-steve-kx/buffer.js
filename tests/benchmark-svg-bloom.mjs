import { chromium } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { signIn } from './computer-session.js';

const base=process.env.SVG_BLOOM_URL??'http://127.0.0.1:5183';
const output=process.env.SVG_BLOOM_OUTPUT??'docs/svg-bloom-comparison.json';
const steps=40,rounds=3,cases=[],errors=[],visuals=[];
const phase=process.env.SVG_BLOOM_PHASE??'all';
const summary=a=>{const v=[...a].sort((a,b)=>a-b);return{medianMs:v[Math.floor(v.length*.5)]??0,p95Ms:v[Math.min(v.length-1,Math.floor(v.length*.95))]??0,samples:v.length};};
const browser=await chromium.launch({channel:'chrome'});
async function fixture(page){
 await page.goto(base+'/computer.html');await page.waitForFunction(()=>window.bufferComputer);await signIn(page);
 return page.evaluate(async()=>{
  const c=bufferComputer,Host=c.screen.constructor,stage=c.screen.element;c.dispose();window.svgFixture=new Host(stage);
  await svgFixture.setTypography({font:'ibm-plex-mono',size:16,weight:300});
  await svgFixture.display.configure({enabled:true,bloom:false,fisheye:false,led:false,scanlines:false,vignette:false});
  const s=svgFixture,p={background:'#10167d',foreground:'#c9cbd0',panel:'#bfc3cc',ink:'#141c47'};
  s.display.presentation.style.backgroundColor=p.background;
  window.svgPalette=p;
  window.svgTick=(step,dense=false)=>{
   const restore=i=>{const x=i%s.cols,y=Math.floor(i/s.cols);s.buffer.set(x,y,'0123456789ABCDEF'[(i*13+(dense?step%2:0))%16],p.foreground,p.background);};
   if(dense)for(let i=0;i<s.cols*s.rows;i++)restore(i);
   else{
    if(window.svgPrevious!==undefined)restore(svgPrevious);
    const x=Math.floor(s.cols*(.5+.38*Math.sin(step*.31))),y=Math.floor(s.rows*(.5+.3*Math.sin(step*.21)));
    window.svgPrevious=x+y*s.cols;s.buffer.set(x,y,'@',p.ink,p.panel);
   }
   s.buffer.draw();
  };
  svgTick(0,true);return{grid:[s.cols,s.rows],cell:[s.cellWidth,s.cellHeight]};
 });
}
async function finishTrace(cdp){
 const complete=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve));await cdp.send('Tracing.end');const{stream}=await complete;
 let text='';for(;;){const c=await cdp.send('IO.read',{handle:stream});text+=c.base64Encoded?Buffer.from(c.data,'base64').toString():c.data;if(c.eof)break;}await cdp.send('IO.close',{handle:stream});
 const events=JSON.parse(text).traceEvents;
 return Object.fromEntries(['Paint','RasterTask','GPUTask','Layout','UpdateLayoutTree'].map(name=>{const v=events.filter(e=>e.name===name&&e.ph==='X'&&Number.isFinite(e.dur)).map(e=>e.dur/1000);return[name,{count:v.length,totalTaskMs:v.reduce((a,b)=>a+b,0),...summary(v)}];}));
}
try{
 const info=await browser.newBrowserCDPSession(),system=await info.send('SystemInfo.getInfo');
 if(phase==='all'||phase==='performance'){
  const page=await browser.newPage({viewport:{width:1676,height:907},deviceScaleFactor:2});page.on('pageerror',e=>errors.push(e.message));
  const geometry=await fixture(page),cdp=await page.context().newCDPSession(page);await cdp.send('Performance.enable');
  const conditions=['sparse highlight','full character changes'].flatMap(workload=>[false,true].flatMap(fisheye=>[2,8,16].map(radius=>({workload,fisheye,radius,strength:1}))));
  for(const fisheye of[false,true])conditions.push({workload:'sparse highlight',fisheye,radius:8,strength:.25});
  for(let round=0;round<rounds;round++)for(const condition of round%2?[...conditions].reverse():conditions)for(const method of round%2?['svg-glow','svg']:['svg','svg-glow']){
   const setup=await page.evaluate(async({condition,method})=>{
    const s=svgFixture;await s.display.configure({bloom:true,bloomMethod:method,bloomRadius:condition.radius,bloomStrength:condition.strength,bloomThreshold:.25,fisheye:condition.fisheye,fisheyeStrength:.08});
    svgTick(0,true);window.svgPrevious=undefined;
    for(let i=0;i<12;i++){svgTick(i,condition.workload==='full character changes');await new Promise(requestAnimationFrame);}
    return{actualMethod:s.display.activeMethod,primitives:s.display.filter.children.length,settings:s.display.settings};
   },{condition,method});
   if(setup.actualMethod!==method)throw Error('Wrong SVG method: '+setup.actualMethod);
   const before=await cdp.send('Performance.getMetrics');await cdp.send('Tracing.start',{categories:'devtools.timeline,cc,gpu,viz,benchmark',transferMode:'ReturnAsStream'});
   const measured=await page.evaluate(async({steps,dense})=>{
    const s=svgFixture,b=s.buffer.stats,original={...b},builds=s.display.filterBuilds,intervals=[],updates=[];let previous;
    for(let i=0;i<steps;i++){const now=await new Promise(requestAnimationFrame);if(previous!==undefined)intervals.push(now-previous);previous=now;const begin=performance.now();svgTick(i,dense);updates.push(performance.now()-begin);}
    await new Promise(requestAnimationFrame);
    return{intervals,updates,frames:b.frames-original.frames,changedLines:b.totalLineWrites-original.totalLineWrites,filterRebuilds:s.display.filterBuilds-builds};
   },{steps,dense:condition.workload==='full character changes'});
   const trace=await finishTrace(cdp),after=await cdp.send('Performance.getMetrics');
   const get=(d,n)=>d.metrics.find(v=>v.name===n)?.value??0;
   const metrics=Object.fromEntries(['TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration','LayoutCount','RecalcStyleCount'].map(n=>[n,get(after,n)-get(before,n)]));
   const item={round,...condition,method,...setup,...measured,metrics,trace,raf:summary(measured.intervals),update:summary(measured.updates)};
   cases.push(item);console.log(JSON.stringify({round,...condition,method,cpuMs:metrics.TaskDuration*1000/steps,rasterMs:trace.RasterTask.totalTaskMs/steps,rafP95:item.raf.p95Ms,lines:measured.changedLines}));
  }
  await page.close();
  await writeFile(output,JSON.stringify({date:new Date().toISOString(),sourceCommit:'5dfcac47b064e4e140027649e21dcaf38c234220',hardware:execFileSync('/usr/sbin/sysctl',['-n','machdep.cpu.brand_string'],{encoding:'utf8'}).trim(),browser:browser.version(),gpu:system.gpu.devices,viewport:[1676,907],dpr:2,framebuffer:[3352,1814],geometry,steps,rounds,
   methodology:'Controlled real TerminalScreen/Buffer HTML grid, after disposing desktop timers and animations. Sparse highlights change at most two cells; dense updates change every character on alternating deterministic frames. Two SVG methods, physical spread 2/8/16, lens off/on, strength 1 plus sparse spread-8 strength .25. Three paired rounds alternate method and condition order, twelve warmup steps and forty measured draws per case. No concurrent tests or captures. Main-thread CDP task duration and summed raster-task wall work are separate workload measures, not hardware GPU time or latency; rAF reports scheduling. All masks off to isolate SVG. No runtime changes or user preferences modified.',cases,errors},null,2));
 }
 if(phase==='all'||phase==='visual'){
  const page=await browser.newPage({viewport:{width:1001,height:777},deviceScaleFactor:2});page.on('pageerror',e=>errors.push(e.message));await fixture(page);
  const geometry=await page.evaluate(()=>{
   const s=svgFixture,b=s.buffer,swatches=[['Theme blue','#10167d'],['Middle gray','#808080'],['Dark green','#07130c'],['Light panel','#bfc3cc'],['Black','#000000'],['Theme purple','#2d216b'],['Red','#ff0000'],['Green','#00ff00'],['Blue','#0000ff']];
   for(let y=0;y<s.rows;y++)for(let x=0;x<s.cols;x++)b.set(x,y,' ','#000','#000');
   const width=Math.floor(s.cols/3),height=Math.floor(s.rows/3),points=[];
   for(let i=0;i<swatches.length;i++){
    const[name,color]=swatches[i],x=i%3*width+1,y=Math.floor(i/3)*height+1,w=width-2,h=height-2,foreground=i===3?'#141c47':'#ffffff';
    for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++)b.set(x+dx,y+dy,' ',foreground,color);
    for(const[line,dy]of[[name,1],['ABC abc 123 @#',3]])for(let j=0;j<line.length;j++)b.set(x+2+j,y+dy,line[j],foreground,color);
    for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++)b.set(x+4+dx,y+6+dy,' ','#fff','#fff');
    const bg=s.client(x+w-4,y+7),halo=s.client(x+6,y+7),text=s.client(x+2,y+3);
    points.push({name,color,background:bg,halo:{x:halo.x+3/devicePixelRatio,y:halo.y},text:{x:text.x,y:text.y,width:13*s.cellWidth,height:s.cellHeight}});
   }
   s.display.presentation.style.backgroundColor='#000';b.draw();return{points,dpr:devicePixelRatio};
  });
  await mkdir('docs/images/svg-bloom',{recursive:true});
  for(const preset of[{id:'off',bloom:false,method:'svg',strength:1,threshold:.25},{id:'original',bloom:true,method:'svg',strength:1,threshold:.25},{id:'original-zero-threshold',bloom:true,method:'svg',strength:1,threshold:0},{id:'soft',bloom:true,method:'svg-glow',strength:1,threshold:.25},{id:'soft-quarter-strength',bloom:true,method:'svg-glow',strength:.25,threshold:.25}]){
   await page.evaluate(async p=>{await svgFixture.display.configure({bloom:p.bloom,bloomMethod:p.method,bloomStrength:p.strength,bloomThreshold:p.threshold,bloomRadius:8,fisheye:false});await new Promise(requestAnimationFrame);},preset);
   const png=await page.screenshot({path:`docs/images/svg-bloom/${preset.id}.png`});
   const samples=await page.evaluate(async({base64,geometry})=>{
    const image=new Image();image.src='data:image/png;base64,'+base64;await image.decode();const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
    const read=p=>[...ctx.getImageData(Math.round(p.x*geometry.dpr),Math.round(p.y*geometry.dpr),1,1).data].slice(0,3);
    const lum=rgb=>rgb.map(c=>c/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((sum,c,i)=>sum+c*[.2126,.7152,.0722][i],0);
    return geometry.points.map(p=>{const r=p.text,d=geometry.dpr,data=ctx.getImageData(Math.round(r.x*d),Math.round(r.y*d),Math.floor(r.width*d),Math.floor(r.height*d)).data;let min=1;for(let i=0;i<data.length;i+=4)min=Math.min(min,lum([data[i],data[i+1],data[i+2]]));const background=read(p.background);return{name:p.name,input:p.color,background,halo:read(p.halo),darkestTextLuminance:min,panelStrokeRatio:(lum(background)+.05)/(min+.05)};});
   },{base64:png.toString('base64'),geometry});visuals.push({...preset,samples});
  }
  await writeFile('docs/svg-bloom-pixels.json',JSON.stringify({date:new Date().toISOString(),viewport:[1001,777],dpr:2,geometry,settings:{physicalSpread:8,fisheye:false,otherMasks:false},note:'Rendered screenshot samples from uniform panel interiors, 3 physical pixels outside a white block, and the darkest rasterized text stroke. PanelStrokeRatio is a rendered diagnostic, not a WCAG font/accessibility qualification. Screenshots taken after all timing runs.',visuals,errors},null,2));await page.close();
 }
 if(phase!=='performance'){
  const page=await browser.newPage({viewport:{width:800,height:400},deviceScaleFactor:2});page.on('pageerror',e=>errors.push(e.message));await fixture(page);
  const point=await page.evaluate(()=>{
   const s=svgFixture;document.querySelector('#stage').style.backgroundColor='#000';
   for(let y=0;y<s.rows;y++)for(let x=0;x<s.cols;x++)s.buffer.set(x,y,' ','#fff','transparent');
   for(let y=8;y<10;y++)for(let x=20;x<22;x++)s.buffer.set(x,y,' ','#fff','#fff');s.buffer.draw();return s.client(22,9);
  });
  const alphaProbe=[];
  for(const opaque of[false,true])for(const method of['svg','svg-glow']){
   await page.evaluate(async({opaque,method})=>{const s=svgFixture;s.display.presentation.style.backgroundColor=opaque?'#000':'transparent';await s.display.configure({bloom:true,bloomMethod:method,bloomStrength:1,bloomRadius:8,bloomThreshold:.25,fisheye:false});await new Promise(requestAnimationFrame);},{opaque,method});
   const png=await page.screenshot();
   const samples=await page.evaluate(async({base64,point})=>{const image=new Image();image.src='data:image/png;base64,'+base64;await image.decode();const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const ctx=c.getContext('2d');ctx.drawImage(image,0,0);return[1,3,6,12,24,40].map(offset=>({offset,rgb:[...ctx.getImageData(Math.round(point.x*2)+offset,Math.round(point.y*2),1,1).data].slice(0,3)}));},{base64:png.toString('base64'),point});
   alphaProbe.push({opaque,method,samples});
  }
  const transparent=alphaProbe.filter(p=>!p.opaque);if(transparent[0].samples.some((v,i)=>v.rgb.some((c,j)=>Math.abs(c-transparent[1].samples[i].rgb[j])>2)))throw Error('Transparent white-source alpha probe did not match.');
  let pixels;try{pixels=JSON.parse(await readFile('docs/svg-bloom-pixels.json','utf8'));}catch{pixels={};}
  pixels.alphaProbe={date:new Date().toISOString(),viewport:[800,400],dpr:2,note:'Same white rectangle over the same visually black stage; only the filtered source background changes between transparent and opaque black. Both methods agree within two 8-bit steps with a transparent source. No LED, lens, scanline or vignette.',cases:alphaProbe};await writeFile('docs/svg-bloom-pixels.json',JSON.stringify(pixels,null,2));await page.close();
 }
 if(errors.length)throw Error(errors.join('\n'));
 console.log('Saved SVG comparison '+phase);
}catch(error){await writeFile(output.replace(/\.json$/,'.partial.json'),JSON.stringify({cases,visuals,errors,failure:error.stack},null,2));throw error;}finally{await browser.close();}
