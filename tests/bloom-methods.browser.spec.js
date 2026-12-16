import {test,expect} from '@playwright/test';
import {signIn} from './computer-session.js';

async function ready(page,route='/computer.html'){
 await page.goto(route);await page.waitForFunction(()=>window.bufferComputer||window.bufferDesktop);await signIn(page);
 await page.evaluate(async()=>{const c=window.bufferComputer??window.bufferDesktop;if(window.bufferComputer){await c.setSetting('idleEnabled',false);await c.setSetting('motion',false);}else c.state.paused=true;c.render();});
}
async function apply(page,value){await page.evaluate(async value=>{const c=window.bufferComputer??window.bufferDesktop;await(window.fixture?fixture.display.configure(value):c.setDisplayEffects?c.setDisplayEffects(value):c.setSetting('display',value));if(window.fixture){fixture.buffer.draw();}else c.render();await new Promise(requestAnimationFrame);},value);}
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

test('both remaining SVG methods render colored light and keep the original HTML source',async({page})=>{
 const points=await fixture(page);for(const method of['svg','svg-glow']){await apply(page,{bloom:true,bloomMethod:method,bloomStrength:.5,bloomThreshold:0});const p=await pixels(page,points);expect(p.white).toEqual([255,255,255]);expect(p.halo[0]).toBeGreaterThan(5);expect(p.green[1]-p.green[0]).toBeGreaterThan(5);expect(p.red[0]-p.red[1]).toBeGreaterThan(5);expect(Math.max(...p.dark)).toBeLessThanOrEqual(1);expect(await page.locator('#stage canvas').count()).toBe(0);}
});
test('both interfaces show only two method choices and save SVG soft glow',async({page})=>{
 for(const route of['/computer.html','/']){await ready(page,route);await bloomMenu(page);
 const controls=await page.evaluate(()=>{const c=window.bufferComputer??window.bufferDesktop;return c.ui.controls().map(r=>r.label.trim());});expect(controls).not.toContain('Glow resolution');expect(controls).not.toContain('SVG fallback active');
 await click(page,'Method');
 // The actionable method controls are drawn in the same stage as everything else.
 const choices=await page.evaluate(()=>{const c=window.bufferComputer??window.bufferDesktop;return c.ui.controls().filter(r=>r.id.startsWith('menu-')&&/^(\*\s*)?(Original SVG|SVG soft glow)$/.test(r.label.trim())).map(r=>r.label.trim().replace(/^\*\s*/,''));});expect(choices).toEqual(['Original SVG','SVG soft glow']);
 await click(page,'SVG soft glow');await page.evaluate(()=>{if(window.bufferComputer)bufferComputer.saveSession();else localStorage.setItem('buffer-js-desktop-v4',JSON.stringify(bufferDesktop.project()));});await page.reload();await page.waitForFunction(()=>window.bufferComputer||window.bufferDesktop);await signIn(page);await page.evaluate(()=>(window.bufferComputer??window.bufferDesktop).screen.display.ready);expect(await page.evaluate(()=>(window.bufferComputer??window.bufferDesktop).screen.display.activeMethod)).toBe('svg-glow');
 }
});
test('saved experimental profiles migrate on both interfaces while keeping their display preferences',async({page})=>{
 await page.addInitScript(()=>{const value=sessionStorage.getItem('retired-bloom-fixture');if(value){const{key,saved}=JSON.parse(value);localStorage.setItem(key,JSON.stringify(saved));sessionStorage.removeItem('retired-bloom-fixture');}});
 for(const route of['/computer.html','/'])for(const method of['gpu-dual','cell-detail','svg-bitmap','svg-cells']){
  await ready(page,route);await page.evaluate(method=>{if(window.bufferComputer){bufferComputer.saveSession();const key='buffer-computer-session-v2',saved=JSON.parse(localStorage.getItem(key));Object.assign(saved.settings.display,{bloomMethod:method,bloomScale:.25,bloomStrength:.75,ledPitch:6});sessionStorage.setItem('retired-bloom-fixture',JSON.stringify({key,saved}));}else{const saved=bufferDesktop.project();Object.assign(saved.state.display,{bloomMethod:method,bloomScale:.25,bloomStrength:.75,ledPitch:6});sessionStorage.setItem('retired-bloom-fixture',JSON.stringify({key:'buffer-js-desktop-v4',saved}));}},method);
  await page.reload();await page.waitForFunction(()=>window.bufferComputer||window.bufferDesktop);await signIn(page);await page.evaluate(()=>(window.bufferComputer??window.bufferDesktop).screen.display.ready);const actual=await page.evaluate(()=>{const c=window.bufferComputer??window.bufferDesktop;return{settings:c.screen.display.settings,active:c.screen.display.activeMethod,error:c.screen.display.status,canvases:c.screen.element.querySelectorAll('canvas').length};});expect(actual.settings).toMatchObject({bloomMethod:'svg',bloomStrength:.75,ledPitch:6});expect(actual.settings).not.toHaveProperty('bloomScale');expect(actual.active).toBe('svg');expect(actual.canvases).toBe(0);expect(actual.error).toBe('');
 }
});

// These cases inspect HTML/SVG internals. WebGL has its own equally strict contract checks.
test.beforeEach(async ({page}) => { await page.addInitScript(() => localStorage.setItem("buffer-renderer-v1", "html")); });
