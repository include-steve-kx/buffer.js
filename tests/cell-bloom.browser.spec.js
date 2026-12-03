import {test,expect} from '@playwright/test';
import {signIn} from './computer-session.js';
async function ready(page,route='/computer.html'){
 await page.goto(route);await page.waitForFunction(()=>window.bufferComputer||window.bufferDesktop);await signIn(page);
 await page.evaluate(async()=>{const c=window.bufferComputer??window.bufferDesktop;if(window.bufferComputer){await c.setSetting('idleEnabled',false);await c.setSetting('motion',false);}else c.state.paused=true;c.render();});
}
async function fixture(page){await ready(page);return page.evaluate(async()=>{const c=bufferComputer,Host=c.screen.constructor,stage=c.screen.element;c.dispose();window.cellFixture=new Host(stage);await cellFixture.setTypography({font:'ibm-plex-mono',size:16,weight:300});await cellFixture.display.configure({bloom:false,fisheye:false,led:false,scanlines:false,vignette:false});const s=cellFixture;s.display.presentation.style.backgroundColor='#000';for(let y=0;y<s.rows;y++)for(let x=0;x<s.cols;x++)s.buffer.set(x,y,' ','#fff','#000');for(const[x,color]of[[12,'#fff'],[30,'#00ff00'],[40,'#ff0000']])for(let y=5;y<9;y++)for(let dx=0;dx<4;dx++)s.buffer.set(x+dx,y,' ',color,color);s.buffer.set(5,3,'.','#fff','#000');s.buffer.set(6,3,'@','#fff','#000');s.buffer.draw();return{white:s.client(14,6.5),halo:s.client(16.2,6.5),green:s.client(34.2,6.5),red:s.client(44.2,6.5),dark:s.client(23,6.5),dpr:devicePixelRatio};});}
async function apply(page,value){await page.evaluate(async value=>{const c=window.cellFixture??window.bufferComputer??window.bufferDesktop;await(c.display?c.display.configure(value):c.setDisplayEffects?c.setDisplayEffects(value):c.setSetting('display',value));if(window.cellFixture)c.buffer.draw();else c.render();await new Promise(requestAnimationFrame);},value);}
async function pixels(page,points){const png=await page.screenshot();return page.evaluate(async({png,points})=>{const im=new Image();im.src='data:image/png;base64,'+png;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return Object.fromEntries(Object.entries(points).filter(([k])=>k!=='dpr').map(([k,p])=>[k,[...ctx.getImageData(Math.round(p.x*points.dpr),Math.round(p.y*points.dpr),1,1).data].slice(0,3)]));},{png:png.toString('base64'),points});}
test.beforeEach(({page})=>{page.errors=[];page.on('pageerror',e=>page.errors.push(e.message));});test.afterEach(({page})=>expect(page.errors).toEqual([]));

test('coarse and glyph-detail cell glow produce real colored halos without capturing HTML',async({page})=>{
 const points=await fixture(page),before=await pixels(page,points);expect(before.halo).toEqual([0,0,0]);
 for(const method of['cell-glow','cell-detail']){
  await apply(page,{bloom:true,bloomMethod:method,bloomThreshold:0,bloomStrength:.5});
  const state=await page.evaluate(()=>{const d=cellFixture.display,m=d.cellBloom;return{active:d.activeMethod,status:d.status,stats:m?.stats,size:m?[m.canvas.width,m.canvas.height]:null,error:m?.gl.getError()};});
  expect(state.active,state.status).toBe(method);expect(state.stats.screenPixelReads).toBe(0);expect(state.error).toBe(0);expect(state.size[0]).toBeLessThan(page.viewportSize().width);
  const sample=await pixels(page,points);expect(sample.white).toEqual([255,255,255]);expect(sample.halo[0]).toBeGreaterThan(5);expect(sample.green[1]-sample.green[0]).toBeGreaterThan(5);expect(sample.red[0]-sample.red[1]).toBeGreaterThan(5);expect(Math.max(...sample.dark)).toBeLessThanOrEqual(1);
 }
});
test('glyph caches retain punctuation, follow its baseline and stay unchanged during ordinary draws',async({page})=>{
 await fixture(page);await apply(page,{bloom:true,bloomMethod:'cell-detail'});
 const before=await page.evaluate(()=>{const m=cellFixture.display.cellBloom,dot=m.profile.get('.'),at=m.profile.get('@');let top=0,bottom=0;dot.mask.forEach((v,i)=>{if(i<16)top+=v;else bottom+=v;});return{dot:dot.mean,at:at.mean,top,bottom,builds:m.stats.glyphRasterizations,frames:m.stats.frames};});
 expect(before.dot).toBeGreaterThan(0);expect(before.at).toBeGreaterThan(before.dot);expect(before.bottom).toBeGreaterThan(before.top);
 await page.evaluate(async()=>{for(let i=0;i<6;i++){cellFixture.buffer.draw();await new Promise(requestAnimationFrame);}});
 expect(await page.evaluate(()=>({builds:cellFixture.display.cellBloom.stats.glyphRasterizations,frames:cellFixture.display.cellBloom.stats.frames}))).toEqual({builds:before.builds,frames:before.frames});
});
test('two changed cells upload only their glyph ids and reuse colors and coverage',async({page})=>{
 await fixture(page);await apply(page,{bloom:true,bloomMethod:'cell-detail'});
 const result=await page.evaluate(()=>{const s=cellFixture,m=s.display.cellBloom,before={...m.stats};s.buffer.set(15,12,'@','#fff','#000');s.buffer.set(16,12,'@','#fff','#000');s.buffer.draw();return{changed:m.stats.changedCells-before.changedCells,bytes:m.stats.uploadedBytes-before.uploadedBytes,builds:m.stats.glyphRasterizations-before.glyphRasterizations,inspected:m.stats.inspectedCells-before.inspectedCells,cols:s.cols,error:m.gl.getError()};});
 expect(result.changed).toBe(2);expect(result.bytes).toBe(4);expect(result.builds).toBe(0);expect(result.inspected).toBe(result.cols);expect(result.error).toBe(0);
});
test('cell emission follows final background highlights and shadow colors, with reusable font data',async({page})=>{
 await fixture(page);await apply(page,{bloom:true,bloomMethod:'cell-detail',bloomThreshold:.25});
 const result=await page.evaluate(()=>{const s=cellFixture,m=s.display.cellBloom,index=20+12*s.cols,builds=m.stats.glyphRasterizations;s.buffer.set(20,12,' ','#000','#fff');s.buffer.draw();const bright=[...m.back.slice(index*4,index*4+4)];s.buffer.set(20,12,' ','#000','#444');s.buffer.draw();return{bright,dark:[...m.back.slice(index*4,index*4+4)],builds:m.stats.glyphRasterizations-builds};});
 result.bright.forEach(v=>expect(v).toBeCloseTo(1));result.dark.forEach(v=>expect(v).toBe(0));expect(result.builds).toBe(0);
 const before=await page.evaluate(()=>({...cellFixture.display.cellBloom.stats}));await apply(page,{bloomStrength:.25});expect(await page.evaluate(()=>cellFixture.display.cellBloom.stats.uploadedBytes)).toBe(before.uploadedBytes);expect(await page.evaluate(()=>cellFixture.display.cellBloom.stats.glyphRasterizations)).toBe(before.glyphRasterizations);
});
test('CSS color changes update emission without glyph reads or changed HTML rows',async({page})=>{
 await fixture(page);await apply(page,{bloom:true,bloomMethod:'cell-detail',bloomThreshold:.25});
 const result=await page.evaluate(()=>{const s=cellFixture,m=s.display.cellBloom,index=20+12*s.cols;s.element.style.setProperty('--cell-test-ink','#fff');s.buffer.set(20,12,'@','var(--cell-test-ink)','#000');s.buffer.draw();const bright=[...m.front.slice(index*4,index*4+4)],builds=m.stats.glyphRasterizations;s.element.style.setProperty('--cell-test-ink','#f00');s.buffer.draw();return{bright,dark:[...m.front.slice(index*4,index*4+4)],builds:m.stats.glyphRasterizations-builds,lines:s.buffer.stats.changedLines,error:m.gl.getError()};});
 result.bright.forEach(v=>expect(v).toBeCloseTo(1));result.dark.forEach(v=>expect(v).toBe(0));expect(result.builds).toBe(0);expect(result.lines).toBe(0);expect(result.error).toBe(0);
});
test('cell glow switches cleanly between all backends and preserves DOM and master bypass',async({page})=>{
 await ready(page);await page.evaluate(()=>window.originalCellInk=bufferComputer.screen.display.ink);
 for(const method of['cell-detail','gpu-gaussian','svg-glow','cell-glow','svg']){await apply(page,{bloomMethod:method});const result=await page.evaluate(()=>{const d=bufferComputer.screen.display;return{active:d.activeMethod,same:d.ink===originalCellInk,hook:!!bufferComputer.buffer.onAfterDraw};});expect(result.active).toBe(method);expect(result.same).toBe(true);expect(result.hook).toBe(method.startsWith('cell-'));}
 await apply(page,{bloomMethod:'cell-detail'});await apply(page,{enabled:false});expect(await page.locator('.terminal-cell-glow,.terminal-gpu,svg.terminal-filter-definitions').count()).toBe(0);expect(await page.evaluate(()=>bufferComputer.buffer.onAfterDraw)).toBe(null);
});
test('cell glow keeps picking and resources synchronized through fonts, resizing and fractional DPR',async({browser})=>{
 for(const dpr of[2,1.5]){const context=await browser.newContext({viewport:{width:1001,height:777},deviceScaleFactor:dpr}),page=await context.newPage();try{
  await ready(page);await apply(page,{bloomMethod:'cell-detail'});await page.setViewportSize({width:691,height:661});await page.evaluate(async()=>{await bufferComputer.setSetting('font','iosevka-fixed');await bufferComputer.setSetting('characterSize',20);await bufferComputer.setSetting('fontWeight',400);bufferComputer.render();await bufferComputer.screen.display.ready;});
  const r=await page.evaluate(()=>{const s=bufferComputer.screen,m=s.display.cellBloom,p=s.client(20.5,12.5);return{active:s.display.activeMethod,point:s.point(p.x,p.y),error:m.gl.getError(),field:[m.canvas.width,m.canvas.height],expected:[Math.ceil(s.display.width/s.cellWidth*4),Math.ceil(s.display.height/s.cellHeight*8)]};});expect(r.active).toBe('cell-detail');expect(r.point).toMatchObject({x:20,y:12});expect(r.error).toBe(0);expect(r.field).toEqual(r.expected);
 }finally{await context.close();}}
});
test('cell context loss restores SVG with a persistent fallback status',async({page})=>{
 await ready(page);await apply(page,{bloomMethod:'cell-detail'});await page.evaluate(()=>bufferComputer.screen.display.cellBloom.gl.getExtension('WEBGL_lose_context').loseContext());await expect.poll(()=>page.evaluate(()=>bufferComputer.screen.display.activeMethod)).toBe('svg');expect(await page.locator('.terminal-cell-glow').count()).toBe(0);
 await apply(page,{bloomStrength:.5,fisheye:false});expect(await page.evaluate(()=>bufferComputer.screen.display.status)).toContain('Cell Bloom unavailable');await apply(page,{bloomMethod:'svg-glow'});expect(await page.evaluate(()=>bufferComputer.screen.display.status)).toBe('');
});
test('unsupported WebGL cell glow has a usable SVG fallback on both interfaces',async({page})=>{
 await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args);};});
 for(const route of['/computer.html','/']){await ready(page,route);await apply(page,{bloomMethod:'cell-detail'});expect(await page.evaluate(()=>(window.bufferComputer??bufferDesktop).screen.display.activeMethod)).toBe('svg');expect(await page.evaluate(()=>(window.bufferComputer??bufferDesktop).screen.display.status)).toContain('Cell Bloom unavailable');expect(await page.locator('.terminal-cell-glow').count()).toBe(0);}
});
test('cell glow menu choices remain clickable through the lens and persist on both interfaces',async({page})=>{
 async function click(label,id){const p=await page.evaluate(({label,id})=>{const c=window.bufferComputer??window.bufferDesktop;c.render();const r=c.ui.controls().find(r=>id?r.id===id:r.id.startsWith('menu-')&&r.label.trim().replace(/^\*\s*/,'')===label);if(!r)throw Error('Missing menu '+(id??label));return c.screen.client(r.x+Math.min(2,r.width/2),r.y+.5);},{label,id});await page.mouse.move(p.x,p.y);await page.evaluate(()=>new Promise(requestAnimationFrame));await page.mouse.click(p.x,p.y);await page.evaluate(()=>new Promise(requestAnimationFrame));}
 for(const route of['/computer.html','/']){
  await ready(page,route);await click(null,'bar-View');await click('Display effects');await click('Bloom');await click('Method');await click('Cell glow (glyph detail)');
  await page.evaluate(async()=>{const c=window.bufferComputer??window.bufferDesktop;await c.screen.display.ready;c.render();if(window.bufferComputer)c.saveSession();else localStorage.setItem('buffer-js-desktop-v4',JSON.stringify(c.project()));});
  expect(await page.evaluate(()=>(window.bufferComputer??window.bufferDesktop).screen.display.activeMethod)).toBe('cell-detail');
  await page.reload();await page.waitForFunction(()=>window.bufferComputer||window.bufferDesktop);await signIn(page);await page.evaluate(()=>(window.bufferComputer??window.bufferDesktop).screen.display.ready);expect(await page.evaluate(()=>(window.bufferComputer??window.bufferDesktop).screen.display.activeMethod)).toBe('cell-detail');
 }
});
