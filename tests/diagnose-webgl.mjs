import {chromium} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {signIn} from './computer-session.js';

const base=process.env.WEBGL_URL??'http://127.0.0.1:5186';
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:2});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/computer.html?renderer=webgl2');await page.waitForFunction(()=>window.bufferComputer);await signIn(page);
 const samples=await page.evaluate(async()=>{
  const c=bufferComputer,s=c.screen,switches=[],fonts=[];
  await s.rendererReady;await c.setSetting('motion',false);await c.setSetting('idleEnabled',false);
  const document=c.openApp('notebook',{text:'Preserve this document across backend changes.'},{animate:false});
  // Warm font files and native metrics before measuring warm interactions.
  for(const font of ['iosevka-fixed','victor-mono-italic','ibm-plex-mono'])await c.setSetting('font',font);
  for(let round=0;round<5;round++)for(const backend of ['html','webgl2']){
   const start=performance.now();await s.setRenderer(backend);const ms=performance.now()-start;
   if(s.rendererInfo.effective!==backend||!s.rendererInfo.ready)throw Error('Backend diagnostic fell back');
   if(document.data.text!=='Preserve this document across backend changes.')throw Error('Document changed');
   c.render();switches.push({round,backend,ms,info:s.rendererInfo});
  }
  for(const backend of ['html','webgl2']){
   await s.setRenderer(backend);
   for(let round=0;round<5;round++)for(const font of ['iosevka-fixed','victor-mono-italic','ibm-plex-mono']){
    const start=performance.now();await c.setSetting('font',font);fonts.push({backend,round,font,ms:performance.now()-start});
   }
  }
  const result={switches,fonts,grid:[s.cols,s.rows],framebuffer:[s.display.canvas.width,s.display.canvas.height],error:s.display.renderer.gl.getError()};
  c.dispose();return result;
 });
 const result={date:new Date().toISOString(),sourceCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),browser:browser.version(),base,viewport:[1920,1080],dpr:2,...samples,errors,note:'Warm API completion times with five actual transitions to each backend. Font assets/metrics are already cached. Includes resource preparation and synchronous submission, not physical input-to-photon latency. No timing runs or captures run concurrently.'};
 await writeFile('docs/webgl-lifecycle-diagnostics.json',JSON.stringify(result,null,2));
 console.log(JSON.stringify(result));if(errors.length||samples.error)throw Error('Lifecycle diagnostic failed');
}finally{await browser.close();}
