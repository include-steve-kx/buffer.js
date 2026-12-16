import { signIn } from "./computer-session.js";
import {chromium} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
const browser=await chromium.launch({channel:'chrome'}), cases=[];
const settings={enabled:true,led:true,ledStrength:.12,ledPitch:5,scanlines:true,scanlineStrength:.08,scanlinePitch:8,vignette:true,vignetteStrength:.3,fisheye:true,fisheyeStrength:.08};
try {
 for(const route of ['/computer.html','/']) {
  const page=await browser.newPage({viewport:{width:1676,height:963},deviceScaleFactor:2});await page.goto((process.env.LAB_URL??'http://127.0.0.1:5180')+route);await page.waitForFunction(()=>window.bufferComputer||window.bufferDesktop); await signIn(page);
  await page.evaluate(async settings=>{const c=window.bufferComputer??window.bufferDesktop;if(window.bufferComputer){await c.setSetting('motion',false);await c.setSetting('idleEnabled',false);for(const w of [...c.manager.windows])c.closeWindow(w,true);await c.setSetting('display',settings);}else{c.state.paused=true;await c.setDisplayEffects(settings);}c.render();},settings);
  const cdp=await page.context().newCDPSession(page);await cdp.send('Performance.enable');
  for(const fisheye of [false,true])for(const motion of ['within one cell','across cells']) {
   await page.evaluate(async fisheye=>{const c=window.bufferComputer??window.bufferDesktop;await(c.setDisplayEffects?c.setDisplayEffects({fisheye}):c.setSetting('display',{fisheye}));c.render();},fisheye);
   const before=await cdp.send('Performance.getMetrics');
   const result=await page.evaluate(async motion=>{const c=window.bufferComputer??window.bufferDesktop,stage=document.querySelector('#stage'),durations=[],intervals=[];let previous;const frames=c.buffer.stats.frames,builds=c.screen.display.builds;
    for(let i=0;i<105;i++){const now=await new Promise(requestAnimationFrame);if(i>=15)intervals.push(now-previous);previous=now;const p=c.screen.client((motion==='within one cell'?60:50+i%30)+.35+.2*Math.sin(i),30.5);const start=performance.now();stage.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerId:7,pointerType:'mouse',clientX:p.x,clientY:p.y,movementX:1}));if(i>=15)durations.push(performance.now()-start);}
    const stats=a=>{a.sort((a,b)=>a-b);return {medianMs:a[Math.floor(a.length*.5)],p95Ms:a[Math.floor(a.length*.95)]};};return{handler:stats(durations),callbacks:stats(intervals),appFrames:c.buffer.stats.frames-frames,mapBuilds:c.screen.display.builds-builds,cursorTransform:getComputedStyle(document.querySelector('img.desktop-cursor')).transform};
   },motion);
   const after=await cdp.send('Performance.getMetrics');const val=(m,n)=>m.metrics.find(x=>x.name===n)?.value??0;const metrics=Object.fromEntries(['LayoutCount','RecalcStyleCount','LayoutDuration','RecalcStyleDuration','TaskDuration'].map(n=>[n,val(after,n)-val(before,n)]));cases.push({route,fisheye,motion,...result,metrics});
  }
  await page.close();
 }
 const result={date:new Date().toISOString(),method:'Headless Chrome,1676x963 CSS at DPR2,static application,105 synthetic pointer events at rAF cadence;15 warmup,90 handler/interval samples. Same current-user display configuration before/after. CDP counters cover all105 events and scheduled app work; no GPU or physical input-to-photon timing claim.',cases};await writeFile(process.env.POINTER_OUTPUT??'docs/pointer-benchmark.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
