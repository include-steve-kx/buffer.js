import {chromium,webkit,firefox} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {signIn} from './computer-session.js';
import {glyphImageMetrics} from './glyph-image-metrics.js';
const base=process.env.WEBGL_URL??'http://127.0.0.1:5184',out=process.env.WEBGL_CAPTURE_OUTPUT??'docs/images/webgl';
const engine=process.env.WEBGL_CAPTURE_BROWSER??'chrome';
const force8=process.env.WEBGL_CAPTURE_RGBA8==='1';
await mkdir(out,{recursive:true});const browser=await ({chrome:chromium,webkit,firefox})[engine].launch(engine==='chrome'?{channel:'chrome'}:{}),results=[],fontMetrics=[],errors=[];
try{
 const page=await browser.newPage({viewport:{width:1001,height:777},deviceScaleFactor:2});page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{const Native=Date,fixed=Date.parse('2026-12-03T17:00:00Z');window.Date=class extends Native{constructor(...args){super(...(args.length?args:[fixed]));}static now(){return fixed;}};});
 await page.goto(base+'/computer.html?renderer=webgl2');await page.waitForFunction(()=>window.bufferComputer);await signIn(page);
 await page.evaluate(async()=>{
  const c=bufferComputer;await c.setSetting('motion',false);await c.setSetting('idleEnabled',false);for(const w of [...c.manager.windows])c.closeWindow(w,true);
  c.openApp('effects',{effect:'axes3d',paused:true,frozen:3},{animate:false,bounds:{x:2,y:3,width:65,height:28}});
  c.openApp('notebook',{text:'Renderer comparison\n\n@ . , : ; ! ? _ / \\ |\n┌─┬─┐  ░▒▓█  ←→↑↓\nThin glyphs and window shadows.\n\nAll content remains cell data.'},{animate:false,bounds:{x:30,y:9,width:67,height:22}});c.render();
 });
 for(const preset of ['off','original','soft']){
  const buffers=[];
  for(const backend of ['html','webgl2']){
   await page.evaluate(async({backend,preset,force8})=>{const c=bufferComputer;await c.screen.setRenderer(backend);if(c.screen.rendererInfo.effective!==backend)throw Error('Capture backend fell back');if(force8&&backend==='webgl2')c.screen.display.renderer.float=false;await c.setSetting('display',{enabled:preset!=='off',bloomMethod:preset==='soft'?'svg-glow':'svg'});c.render();if(c.screen.rendererInfo.effective!==backend)throw Error('Capture presentation failed');await new Promise(requestAnimationFrame);}, {backend,preset,force8});
   const file=`${preset}-${backend}.png`,png=await page.screenshot({path:`${out}/${file}`});buffers.push(png.toString('base64'));
  }
  const comparison=await page.evaluate(async images=>{
   const all=[];for(const base64 of images){const im=new Image();im.src='data:image/png;base64,'+base64;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);all.push(ctx.getImageData(0,0,c.width,c.height).data);}
   let sum=0,different=0,max=0;for(let i=0;i<all[0].length;i+=4){let d=0;for(let j=0;j<3;j++){const v=Math.abs(all[0][i+j]-all[1][i+j]);sum+=v;d=Math.max(d,v);max=Math.max(max,v);}if(d>4)different++;}
   return{meanAbsoluteChannelDifference:sum/(all[0].length/4*3),pixelsDifferingByMoreThan4:different/(all[0].length/4),maxChannelDifference:max};
  },buffers);results.push({preset,...comparison});
 }
 // A controlled typography sheet gives foreground bounds independently of
 // the application's window geometry and makes font drift easy to inspect.
 if(!force8){await page.evaluate(async()=>{const Type=bufferComputer.screen.constructor;bufferComputer.dispose();document.querySelector('#stage').replaceChildren();window.sheet=new Type(document.querySelector('#stage'),{renderer:'webgl2',menuPadding:3});await sheet.rendererReady;await sheet.display.configure({enabled:false});});
 for(const font of ['ibm-plex-mono','victor-mono-italic','turret-road','vt323']){
  await page.evaluate(async font=>{const s=sheet;await s.setTypography({font,size:20,weight:font==='vt323'?400:300});s.buffer.setClearArgs(' ','white','black');s.buffer.clearAll();
   for(let y=2;y<10;y++)s.buffer.writeText(2,y,'Mg@_.,;:!?/\\│┌─┬┐╭─╮░▒▓█▄▀↗αé😀',y%2?'#c9cbd0':'white','black');s.buffer.draw();},font);
  const images=[],geometry=await page.evaluate(()=>({...sheet.client(2,2),width:sheet.cellWidth,height:sheet.cellHeight,dpr:devicePixelRatio,baseline:sheet.geometry.baseline,atlasAscent:sheet.display.renderer.atlas.ascent,atlasDescent:sheet.display.renderer.atlas.descent}));
  for(const backend of ['html','webgl2']){await page.evaluate(async backend=>{await sheet.setRenderer(backend);sheet.buffer.draw();},backend);images.push((await page.screenshot({path:`${out}/font-${font}-${backend}.png`})).toString('base64'));}
  const metrics=await page.evaluate(glyphImageMetrics,{images,g:geometry});fontMetrics.push({font,geometry,metrics});
 }}
 await writeFile(out+'/comparison.json',JSON.stringify({date:new Date().toISOString(),sourceCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),browser:browser.version(),base,viewport:[1001,777],dpr:2,forceRGBA8:force8,results,fontMetrics,errors,note:'Full-image differences include grayscale antialiasing; they are diagnostics, not a substitute for visual review. Glyph energy and centroids use M/g/@ cell interiors on the controlled typography sheet, in physical pixels.'},null,2));
 console.log(JSON.stringify({results,fontMetrics,errors}));if(errors.length)throw Error(errors.join('\n'));
}finally{await browser.close();}
