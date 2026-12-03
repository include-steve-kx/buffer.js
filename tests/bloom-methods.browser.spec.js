import {test,expect} from '@playwright/test';
import {signIn} from './computer-session.js';

async function ready(page,route='/computer.html'){
 await page.goto(route);await page.waitForFunction(()=>window.bufferComputer||window.bufferDesktop);await signIn(page);
 await page.evaluate(async()=>{const c=window.bufferComputer??window.bufferDesktop;if(window.bufferComputer){await c.setSetting('idleEnabled',false);await c.setSetting('motion',false);}else c.state.paused=true;c.render();});
}
async function apply(page,value){await page.evaluate(async value=>{const c=window.bufferComputer??window.bufferDesktop;await(window.fixture?fixture.display.configure(value):c.setDisplayEffects?c.setDisplayEffects(value):c.setSetting('display',value));if(window.fixture){fixture.buffer.draw();await fixture.display.gpu?.whenPainted();}else c.render();await new Promise(requestAnimationFrame);},value);}
async function fixture(page){
 await ready(page,'/');
 return page.evaluate(async()=>{const c=bufferDesktop,Host=c.screen.constructor,stage=c.screen.element;c.dispose();window.fixture=new Host(stage);
 await fixture.typographyReady;await fixture.setTypography({font:'ibm-plex-mono',size:16,weight:300});await fixture.display.configure({enabled:true,led:false,scanlines:false,vignette:false,fisheye:false,bloom:false});
 for(let y=0;y<fixture.rows;y++)for(let x=0;x<fixture.cols;x++)fixture.buffer.set(x,y,' ','#000','#000');
 for(const [x,color]of[[12,'#fff'],[30,'#00ff00'],[40,'#ff0000']])for(let y=5;y<9;y++)for(let i=0;i<4;i++)fixture.buffer.set(x+i,y,' ',color,color);
 fixture.buffer.set(5,3,'@','#fff','#000');fixture.buffer.draw();
 return{halo:fixture.client(16.2,6.5),white:fixture.client(14,6.5),green:fixture.client(34.2,6.5),red:fixture.client(44.2,6.5),dark:fixture.client(23,6.5),dpr:devicePixelRatio};});
}
async function pixels(page,points){const png=await page.screenshot();return page.evaluate(async({png,points})=>{const image=new Image();image.src='data:image/png;base64,'+png;await image.decode();const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const ctx=c.getContext('2d');ctx.drawImage(image,0,0);return Object.fromEntries(Object.entries(points).filter(([k])=>k!=='dpr').map(([k,p])=>[k,[...ctx.getImageData(Math.round(p.x*points.dpr),Math.round(p.y*points.dpr),1,1).data].slice(0,3)]));},{png:png.toString('base64'),points});}
async function click(page,label,id){const p=await page.evaluate(async({label,id})=>{const c=window.bufferComputer??window.bufferDesktop;await c.screen.display.ready;c.render();const r=c.ui.controls().find(r=>id?r.id===id:r.id.startsWith('menu-')&&r.label.trim().replace(/^\*\s*/,'')===label);if(!r)throw Error('Missing '+(id??label));return c.screen.client(r.x+Math.min(2,r.width/2),r.y+.5);},{label,id});await page.mouse.move(p.x,p.y);await page.evaluate(()=>new Promise(requestAnimationFrame));await page.mouse.down();await page.mouse.up();await page.evaluate(()=>new Promise(requestAnimationFrame));}
async function bloomMenu(page){await click(page,null,'bar-View');await click(page,'Display effects');await click(page,'Bloom');}
test.beforeEach(({page})=>{page.errors=[];page.on('pageerror',e=>page.errors.push(e.message));});
test.afterEach(({page})=>expect(page.errors).toEqual([]));

test('SVG soft glow reduces the graph to two stages while reference retains its threshold and bypass',async({page})=>{
 await fixture(page);await apply(page,{bloom:true,bloomMethod:'svg'});
 expect(await page.evaluate(()=>fixture.display.filter.children.length)).toBe(4);
 await apply(page,{bloomMethod:'svg-glow',bloomThreshold:1});expect(await page.evaluate(()=>fixture.display.filter.children.length)).toBe(2);
 expect(await page.evaluate(()=>fixture.display.activeMethod)).toBe('svg-glow');
 await apply(page,{bloomMethod:'svg'});expect(await page.locator('svg.terminal-filter-definitions').count()).toBe(0);
});

test('all GPU Bloom filters capture real HTML and produce colored halos at half and quarter resolution',async({page})=>{
 const points=await fixture(page),before=await pixels(page,points);
 expect(before.white).toEqual([255,255,255]);expect(before.halo).toEqual([0,0,0]);
 for(const method of['gpu-gaussian','gpu-dual','gpu-mipmap'])for(const scale of[.5,.25]){
  await apply(page,{bloom:true,bloomMethod:method,bloomScale:scale,bloomStrength:.5,bloomRadius:8,bloomThreshold:0});
  expect(await page.evaluate(()=>fixture.display.activeMethod)).toBe(method);
  const sampled=await pixels(page,points);expect(sampled.white).toEqual([255,255,255]);expect(sampled.halo[0],method+scale).toBeGreaterThan(5);
  expect(sampled.green[1]-sampled.green[0],method+scale).toBeGreaterThan(5);expect(sampled.red[0]-sampled.red[1],method+scale).toBeGreaterThan(5);expect(Math.max(...sampled.dark),method+scale).toBeLessThanOrEqual(1);
  const extent=await page.evaluate(()=>({source:fixture.display.presentation.getBoundingClientRect().width,canvas:fixture.display.gpu.canvas.width,glow:fixture.display.gpu.sizes[0].width}));expect(extent.source).toBeGreaterThan(0);expect(extent.glow).toBe(Math.ceil(extent.canvas*scale));
 }
 await page.screenshot({path:'.impeccable/review/bloom-methods-pixels.png'});
});

test('GPU method menus, pixel picking and saved settings work on both interfaces',async({page})=>{
 for(const route of['/computer.html','/']){
  await ready(page,route);await bloomMenu(page);await click(page,'Method');await click(page,'GPU Dual Kawase');
  await page.evaluate(()=>(window.bufferComputer??window.bufferDesktop).screen.display.ready);
  await bloomMenu(page);await click(page,'Glow resolution');await click(page,'Quarter');
  const result=await page.evaluate(async()=>{const c=window.bufferComputer??window.bufferDesktop;await c.screen.display.ready;c.render();await c.screen.display.gpu.whenPainted();const s=c.screen,p=s.client(20.5,12.5);return{mode:s.display.activeMethod,scale:s.display.settings.bloomScale,point:s.point(p.x,p.y)};});
  expect(result.mode).toBe('gpu-dual');expect(result.scale).toBe(.25);expect(result.point).toMatchObject({x:20,y:12});
  const target=await page.evaluate(()=>{const c=window.bufferComputer??window.bufferDesktop,r=c.ui.regions.find(r=>r.id==='bar-View');return c.screen.client(r.x+2,r.y+.5);});await page.mouse.click(target.x,target.y);await expect.poll(()=>page.evaluate(()=>(window.bufferComputer??window.bufferDesktop).menus.opened)).toBe(true);
  await page.keyboard.press('Escape');await page.evaluate(()=>{if(window.bufferComputer)bufferComputer.saveSession();else localStorage.setItem('buffer-js-desktop-v4',JSON.stringify(bufferDesktop.project()));});
  await page.reload();await page.waitForFunction(()=>window.bufferComputer||window.bufferDesktop);await signIn(page);await page.evaluate(()=>(window.bufferComputer??window.bufferDesktop).screen.display.ready);
  expect(await page.evaluate(()=>(window.bufferComputer??window.bufferDesktop).screen.display.activeMethod)).toBe('gpu-dual');
 }
});

test('native capture preserves the original DOM through resize, font changes, mode changes and bypass',async({page})=>{
 await ready(page);await apply(page,{bloomMethod:'gpu-gaussian'});
 await page.evaluate(()=>{window.originalInk=bufferComputer.screen.display.ink;window.originalLine=originalInk.firstElementChild;});
 for(const size of[{width:1001,height:777},{width:690,height:660},{width:1440,height:960}]){await page.setViewportSize(size);await page.evaluate(async()=>{const c=bufferComputer;await c.screen.display.ready;c.render();await c.screen.display.gpu?.whenPainted();});}
 await page.evaluate(async()=>{await bufferComputer.setSetting('font','iosevka-fixed');await bufferComputer.setSetting('characterSize',20);bufferComputer.render();await bufferComputer.screen.display.gpu.whenPainted();});
 expect(await page.evaluate(()=>bufferComputer.screen.display.ink===originalInk)).toBe(true);
 await apply(page,{bloomMethod:'svg'});expect(await page.locator('.terminal-gpu').count()).toBe(0);
 expect(await page.evaluate(()=>({parent:bufferComputer.screen.display.presentation.parentElement.id,drawable:bufferComputer.screen.display.presentation.hasAttribute('drawable'),width:bufferComputer.screen.display.presentation.style.width}))).toEqual({parent:'stage',drawable:false,width:''});
 await apply(page,{bloomMethod:'gpu-mipmap'});await apply(page,{enabled:false});expect(await page.locator('.terminal-gpu, svg.terminal-filter-definitions').count()).toBe(0);
});

test('unsupported native capture keeps functional SVG Bloom and shows a recoverable status',async({page})=>{
 await page.addInitScript(()=>{if(globalThis.GPUQueue)Object.defineProperty(GPUQueue.prototype,'drawElementImageToTexture',{configurable:true,value:undefined});});
 await ready(page);await apply(page,{bloomMethod:'gpu-gaussian'});
 expect(await page.evaluate(()=>bufferComputer.screen.display.activeMethod)).toBe('svg');expect(await page.locator('.terminal-gpu').count()).toBe(0);
 expect(await page.evaluate(()=>bufferComputer.screen.display.status)).toContain('using SVG');
 await apply(page,{fisheye:false,bloomStrength:.5});expect(await page.evaluate(()=>bufferComputer.screen.display.status)).toContain('using SVG');
 await apply(page,{fisheye:true});await page.setViewportSize({width:1001,height:777});
 await page.waitForFunction(()=>bufferComputer.screen.display.map?.width===1001);expect(await page.evaluate(()=>bufferComputer.screen.display.status)).toContain('using SVG');
 await apply(page,{bloomMethod:'svg-glow'});expect(await page.evaluate(()=>bufferComputer.screen.display.activeMethod)).toBe('svg-glow');expect(await page.evaluate(()=>bufferComputer.screen.display.status)).toBe('');
});

test('lost devices restore the DOM and delayed native initialization cannot block switching back',async({page})=>{
 await ready(page);await apply(page,{bloomMethod:'gpu-dual'});await page.evaluate(()=>bufferComputer.screen.display.gpu.device.destroy());
 await expect.poll(()=>page.evaluate(()=>bufferComputer.screen.display.activeMethod)).toBe('svg');expect(await page.locator('.terminal-gpu').count()).toBe(0);
 await page.evaluate(()=>{const gpu=navigator.gpu,original=gpu.requestAdapter.bind(gpu);window.realAdapter=original;gpu.requestAdapter=()=>new Promise(resolve=>{window.releaseAdapter=()=>original().then(resolve);});window.pendingBloom=bufferComputer.setSetting('display',{bloomMethod:'gpu-gaussian'});});
 await page.waitForFunction(()=>!!window.releaseAdapter);await apply(page,{bloomMethod:'svg'});
 expect(await page.evaluate(()=>bufferComputer.screen.display.activeMethod)).toBe('svg');
 await page.evaluate(async()=>{await releaseAdapter();await pendingBloom;navigator.gpu.requestAdapter=realAdapter;});expect(await page.locator('.terminal-gpu').count()).toBe(0);
 expect(await page.evaluate(()=>bufferComputer.settings.display.bloomMethod)).toBe('svg');
});

test('native source-only diagnostics preserve the physical image at Retina and fractional DPR',async({browser})=>{
 for(const dpr of[2,1.5]){
  const context=await browser.newContext({viewport:{width:1001,height:777},deviceScaleFactor:dpr}),page=await context.newPage();
  try{
   const points=await fixture(page),original=await pixels(page,points);
   await apply(page,{bloom:true,bloomMethod:'gpu-gaussian',bloomScale:.25});
   await page.evaluate(async()=>{fixture.display.gpu.benchmarkBypass=true;await fixture.display.gpu.whenPainted();});
   const native=await pixels(page,points);for(const key of Object.keys(original))for(let channel=0;channel<3;channel++)expect(Math.abs(native[key][channel]-original[key][channel])).toBeLessThanOrEqual(1);
   expect(await page.evaluate(()=>fixture.display.gpu.canvas.width)).toBe(Math.ceil(1001*dpr));
  }finally{await context.close();}
 }
});

test('static native capture stays idle and parameter edits reuse allocated targets',async({page})=>{
 await fixture(page);await apply(page,{bloom:true,bloomMethod:'gpu-dual'});
 const before=await page.evaluate(async()=>{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);return{frames:fixture.display.gpu.stats.frames,builds:fixture.display.gpu.stats.rebuilds};});
 await page.evaluate(async()=>{for(let i=0;i<6;i++)await new Promise(requestAnimationFrame);});
 expect(await page.evaluate(()=>fixture.display.gpu.stats.frames)).toBe(before.frames);
 await apply(page,{bloomStrength:.35,bloomThreshold:.5});expect(await page.evaluate(()=>fixture.display.gpu.stats.rebuilds)).toBe(before.builds);
 expect(await page.evaluate(()=>fixture.display.gpu.stats.frames)).toBeGreaterThan(before.frames);
});

test('native fisheye samples the same visible marker positions as SVG',async({page})=>{
 await fixture(page);await apply(page,{bloom:false,fisheye:true,fisheyeStrength:.25});
 const points=await page.evaluate(()=>({white:fixture.client(14,6.5),green:fixture.client(32,6.5),red:fixture.client(42,6.5),dark:fixture.client(23,6.5),dpr:devicePixelRatio}));
 const original=await pixels(page,points);expect(original.white).toEqual([255,255,255]);expect(original.green).toEqual([0,255,0]);
 await apply(page,{bloom:true,bloomMethod:'gpu-mipmap'});await page.evaluate(async()=>{fixture.display.gpu.benchmarkBypass=true;await fixture.display.gpu.whenPainted();});
 const native=await pixels(page,points);expect(native).toEqual(original);
});
