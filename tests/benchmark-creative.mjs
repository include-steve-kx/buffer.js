import { signIn } from "./computer-session.js";
import { chromium } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
const base=process.env.BASE_URL??'http://127.0.0.1:5181';const browser=await chromium.launch({channel:'chrome'}),results=[];
for(const viewport of [{width:1440,height:960,size:16},{width:3840,height:2160,size:16},{width:390,height:844,size:24}]){
 const page=await browser.newPage({viewport});await page.goto(base+'/computer.html');await page.waitForFunction(()=>window.bufferComputer); await signIn(page);await page.evaluate(async size=>{const c=bufferComputer;await c.setSetting('motion',false);await c.setSetting('idleEnabled',false);await c.setSetting('characterSize',size);for(const w of [...c.manager.windows])c.closeWindow(w,true);},viewport.size);
 for(const app of ['gallery','feedback','wires','photobooth','playroom']){
  const result=await page.evaluate(async app=>{const c=bufferComputer,w=c.openApp(app,{}, {animate:false});if(app==='photobooth'){c.photoCamera(w).demo();c.photoCamera(w).update(performance.now(),1);w.data.grid=true;}const times=[];for(let i=0;i<65;i++){const start=performance.now();if(app==='photobooth')c.photoCamera(w).update(performance.now()+i*120,i*.1);else if(app!=='playroom'){w.data.paused=false;c.creative.tick(w,.033);}c.render();void document.querySelector('#stage').offsetHeight;const t=performance.now()-start;if(i>=15)times.push(t);}times.sort((a,b)=>a-b);const result={app,cols:c.screen.cols,rows:c.screen.rows,median:times[25],p95:times[47],max:times.at(-1),samples:50};c.closeWindow(w,true);return result;},app);results.push({...viewport,...result});
 }
 await page.close();
}
await browser.close();await writeFile('docs/creative-benchmark.json',JSON.stringify({scope:'Headless Chrome, synchronous model step + composition + DOM patch + forced layout. Includes generated input sampling for Photo Booth; excludes real camera decode, asynchronous paint/compositing, audio and user hardware camera latency. 15 warmup / 50 measured samples per case.',results},null,2));console.log(JSON.stringify(results));
