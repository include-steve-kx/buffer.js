import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {signIn} from './computer-session.js';
const base=process.env.SVG_INPUT_PERF_URL??'http://127.0.0.1:5183',methods=['svg','svg-bitmap','svg-cells','cell-glow','cell-detail'],records=[],errors=[];
const browser=await chromium.launch({channel:'chrome'});
await mkdir('docs/images/svg-input-bloom',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:1001,height:777},deviceScaleFactor:2,timezoneId:'America/New_York'});page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{const RealDate=Date,fixed=Date.parse('2026-12-02T17:00:00-05:00');globalThis.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[fixed]));}static now(){return fixed;}};});
 await page.goto(base+'/computer.html');await page.waitForFunction(()=>window.bufferComputer);await signIn(page);
 await page.evaluate(async()=>{const c=bufferComputer;await c.setSetting('motion',false);await c.setSetting('idleEnabled',false);for(const w of [...c.manager.windows])c.closeWindow(w,true);const w=c.openApp('effects',{effect:'axes3d',paused:true,frozen:3.2},{animate:false});c.manager.maximize(w);c.render();});
 await page.waitForTimeout(5200);
 for(const method of methods){
  const info=await page.evaluate(async method=>{const c=bufferComputer;await c.setSetting('display',{bloom:true,bloomMethod:method,bloomStrength:1,bloomRadius:8,bloomThreshold:.25,fisheye:true,fisheyeStrength:.08});await c.screen.display.ready;c.render();for(let i=0;i<2;i++)await new Promise(requestAnimationFrame);const d=c.screen.display;await d.svgInput?.whenReady();const m=d.cellBloom??d.svgInput;if(d.activeMethod!==method)throw Error(d.status);return{active:d.activeMethod,field:m?m.width?[m.width,m.height]:[m.canvas.width,m.canvas.height]:null,cellStats:m?.stats,grid:[c.screen.cols,c.screen.rows]};},method);
  await page.screenshot({path:`docs/images/svg-input-bloom/desktop-${method}.png`});records.push({scene:'frozen axes desktop',method,...info});
 }
 async function click(label,id){const p=await page.evaluate(({label,id})=>{const c=bufferComputer;c.render();const r=c.ui.controls().find(r=>id?r.id===id:r.id.startsWith('menu-')&&r.label.trim().replace(/^\*\s*/,'')===label);if(!r)throw Error('Missing '+(id??label));return c.screen.client(r.x+Math.min(2,r.width/2),r.y+.5);},{label,id});await page.mouse.move(p.x,p.y);await page.evaluate(()=>new Promise(requestAnimationFrame));await page.mouse.click(p.x,p.y);await page.evaluate(()=>new Promise(requestAnimationFrame));}
 await click(null,'bar-View');await click('Display effects');await click('Bloom');await click('Method');await page.screenshot({path:'docs/images/svg-input-bloom/menu.png'});
 const geometry=await page.evaluate(async()=>{
  const c=bufferComputer,Host=c.screen.constructor,stage=c.screen.element;c.dispose();window.cellComparison=new Host(stage);const s=cellComparison;await s.setTypography({font:'ibm-plex-mono',size:16,weight:300});await s.display.configure({bloom:false,fisheye:false,led:false,scanlines:false,vignette:false});s.display.presentation.style.backgroundColor='#000';
  for(let y=0;y<s.rows;y++)for(let x=0;x<s.cols;x++)s.buffer.set(x,y,' ','#000','#000');
  const swatches=[['Theme blue','#10167d'],['Middle gray','#808080'],['Dark green','#07130c'],['Light panel','#bfc3cc'],['Black','#000000'],['Theme purple','#2d216b'],['Red','#ff0000'],['Green','#00ff00'],['Blue','#0000ff']],w=Math.floor(s.cols/3),h=Math.floor(s.rows/3),points=[];
  for(let i=0;i<swatches.length;i++){
   const[name,color]=swatches[i],x=i%3*w+1,y=Math.floor(i/3)*h+1,fg=i===3?'#141c47':'#fff';
   for(let dy=0;dy<h-2;dy++)for(let dx=0;dx<w-2;dx++)s.buffer.set(x+dx,y+dy,' ',fg,color);
   for(const[text,dy]of[[name,1],['ABC abc 123 @#',3],['. , : ; _ - | /',5]])for(let j=0;j<text.length;j++)s.buffer.set(x+2+j,y+dy,text[j],fg,color);
   for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++)s.buffer.set(x+4+dx,y+7+dy,' ','#fff','#fff');
   const background=s.client(x+w-4,y+8),halo=s.client(x+6,y+8),text=s.client(x+2,y+3);points.push({name,color,background,halo:{x:halo.x+3/devicePixelRatio,y:halo.y},text:{x:text.x,y:text.y,width:13*s.cellWidth,height:s.cellHeight}});
  }
  s.buffer.draw();return{points,dpr:devicePixelRatio};
 });
 const swatchRecords=[];
 for(const method of['off',...methods]){
  const info=await page.evaluate(async method=>{const s=cellComparison;await s.display.configure({bloom:method!=='off',bloomMethod:method==='off'?'svg':method,bloomStrength:1,bloomRadius:8,bloomThreshold:.25});s.buffer.draw();await new Promise(requestAnimationFrame);if(method!=='off'&&s.display.activeMethod!==method)throw Error(s.display.status);await s.display.svgInput?.whenReady();const m=s.display.cellBloom??s.display.svgInput;return{field:m?m.width?[m.width,m.height]:[m.canvas.width,m.canvas.height]:null,glyphRasterizations:m?.stats.glyphRasterizations,screenPixelReads:m?.stats.screenPixelReads};},method);
  const png=await page.screenshot({path:`docs/images/svg-input-bloom/swatches-${method}.png`});
  const samples=await page.evaluate(async({method,png,geometry})=>{
   const image=new Image();image.src='data:image/png;base64,'+png;await image.decode();const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);const pixels=ctx.getImageData(0,0,image.width,image.height);window.cellPictures??={};cellPictures[method]=pixels;
   const read=p=>[...ctx.getImageData(Math.round(p.x*geometry.dpr),Math.round(p.y*geometry.dpr),1,1).data].slice(0,3);
   const lum=rgb=>rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
   return geometry.points.map(p=>{const r=p.text,d=geometry.dpr,data=ctx.getImageData(Math.round(r.x*d),Math.round(r.y*d),Math.floor(r.width*d),Math.floor(r.height*d)).data;let min=1;for(let i=0;i<data.length;i+=4)min=Math.min(min,lum([data[i],data[i+1],data[i+2]]));const background=read(p.background);return{name:p.name,background,halo:read(p.halo),panelStrokeRatio:(lum(background)+.05)/(min+.05)};});
  },{method,png:png.toString('base64'),geometry});swatchRecords.push({method,...info,samples});
 }
 const differences=await page.evaluate(()=>{
  const source=cellPictures.off.data,reference=cellPictures.svg.data;return['svg-bitmap','svg-cells','cell-glow','cell-detail'].map(method=>{
   const data=cellPictures[method].data;let total=0,glowTotal=0,count=0,energy=0,refEnergy=0;
   for(let i=0;i<data.length;i+=4){let difference=0,active=false;for(let c=0;c<3;c++){difference+=Math.abs(data[i+c]-reference[i+c]);energy+=Math.max(0,data[i+c]-source[i+c]);refEnergy+=Math.max(0,reference[i+c]-source[i+c]);if(data[i+c]-source[i+c]>1||reference[i+c]-source[i+c]>1)active=true;}total+=difference;if(active){glowTotal+=difference;count++;}}
   return{method,meanAbsoluteRGBError:total/(data.length/4*3),glowRegionMeanAbsoluteRGBError:glowTotal/(count*3),glowRegionPixels:count,displayRGBIncreaseRatio:energy/refEnergy};
  });
 });
 await writeFile('docs/svg-input-bloom-visuals.json',JSON.stringify({date:new Date().toISOString(),viewport:[1001,777],dpr:2,font:{id:'ibm-plex-mono',size:16,weight:300},settings:{strength:1,physicalSpread:8,threshold:.25},desktop:records,swatches:swatchRecords,differences,note:'Desktop uses the default LED/scanline/vignette and 8% lens with a fixed clock and paused axes at 3.2 seconds. Swatches disable all other effects and have identical source content. RGB errors compare final display pixels against Original SVG, not a perceptual score. Stroke ratios are raster-sample diagnostics, not accessibility qualification. No captures ran during timing.',errors},null,2));
 if(errors.length)throw Error(errors.join('\n'));
}finally{await browser.close();}
