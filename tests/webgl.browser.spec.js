import { test, expect } from '@playwright/test';
import { signIn } from './computer-session.js';
import { glyphImageMetrics } from './glyph-image-metrics.js';

const app=()=>window.bufferComputer??window.bufferDesktop;
async function ready(page,route='/computer.html?renderer=webgl2'){
  await page.goto(route);await page.waitForFunction(()=>window.bufferComputer||window.bufferDesktop);await signIn(page);
  await page.evaluate(async()=>{const c=window.bufferComputer??window.bufferDesktop;await c.screen.rendererReady;if(window.bufferComputer){await c.setSetting('idleEnabled',false);await c.setSetting('motion',false);}else c.state.paused=true;c.render();});
}
async function fixture(page){
  await ready(page);
  await page.evaluate(async()=>{
    const c=bufferComputer,Type=c.screen.constructor;c.dispose();const stage=document.querySelector('#stage');stage.replaceChildren();
    window.fixture=new Type(stage,{renderer:'webgl2',menuPadding:3});await fixture.rendererReady;await fixture.display.configure({enabled:false});
    fixture.buffer.setClearArgs(' ','#fff','#10167d');fixture.buffer.clearAll();fixture.buffer.draw();
  });
}
test.beforeEach(({page})=>{page.errors=[];page.on('pageerror',e=>page.errors.push(e.message));});
test.afterEach(({page})=>expect(page.errors).toEqual([]));

test('both interfaces default to one WebGL canvas with no HTML painting',async({page})=>{
  for(const route of ['/?renderer=webgl2','/computer.html?renderer=webgl2']){
    await ready(page,route);
    await page.evaluate(()=>{if(window.bufferComputer){bufferComputer.openApp('playroom',{}, {animate:false});bufferComputer.render();}});
    expect(await page.evaluate(()=>{const c=window.bufferComputer??window.bufferDesktop;return c.screen.rendererInfo;})).toMatchObject({requested:'webgl2',effective:'webgl2',ready:true,fallbackReason:''});
    await expect(page.locator('#stage canvas.terminal-webgl')).toHaveCount(1);await expect(page.locator('[data-buffer-y],.terminal-filter-definitions,.terminal-display-texture')).toHaveCount(0);
  }
});

test('direct mutation uploads one cell, unchanged draws upload nothing, colors and picking agree',async({page})=>{
  await fixture(page);
  const r=await page.evaluate(()=>{
    const s=fixture,b=s.buffer,g=s.display.renderer,gl=g.gl;
    b.b[4][5].c='@';b.draw();const changed={...g.stats};b.draw();const unchanged={...g.stats};
    b.set(2,3,' ','#fff','#123456');b.draw();const p=s.client(2.5,3.5),rect=s.element.getBoundingClientRect(),bytes=new Uint8Array(4);
    gl.readPixels(Math.floor((p.x-rect.left)*s.display.dpr),s.display.canvas.height-1-Math.floor((p.y-rect.top)*s.display.dpr),1,1,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    return {changed,unchanged,bytes:[...bytes],pick:s.point(p.x,p.y),rows:b._lines.length,error:gl.getError()};
  });
  expect(r.changed.changedCells).toBe(1);expect(r.unchanged.uploadBytes).toBe(r.changed.uploadBytes);expect(r.unchanged.draws).toBe(r.changed.draws);
  expect(r.bytes).toEqual([18,52,86,255]);expect(r.pick).toMatchObject({x:2,y:3});expect(r.rows).toBe(0);expect(r.error).toBe(0);
});

test('backend switches preserve application state, text inputs and only one presentation',async({page})=>{
  await ready(page);
  const before=await page.evaluate(()=>{const c=bufferComputer,w=c.openApp('notebook',{}, {animate:false});c.render();return {id:w.id,apps:c.manager.windows.map(w=>w.app),font:c.screen.typography};});
  for(const renderer of ['html','webgl2','html','webgl2']){
    await page.evaluate(async renderer=>{await bufferComputer.screen.setRenderer(renderer);bufferComputer.render();},renderer);
    expect(await page.evaluate(()=>({apps:bufferComputer.manager.windows.map(w=>w.app),font:bufferComputer.screen.typography,info:bufferComputer.screen.rendererInfo}))).toMatchObject({apps:before.apps,font:before.font,info:{effective:renderer,ready:true}});
    await expect(page.locator('#stage canvas.terminal-webgl')).toHaveCount(renderer==='webgl2'?1:0);
    if(renderer==='webgl2')await expect(page.locator('[data-buffer-y],.terminal-filter-definitions')).toHaveCount(0);
    else expect(await page.locator('[data-buffer-y]').count()).toBeGreaterThan(1);
  }
});

test('all font faces build glyphs with stable geometry, fallback symbols and no GL errors',async({page})=>{
  test.setTimeout(120000);await fixture(page);
  const result=await page.evaluate(async()=>{
    const s=fixture,results=[];
    for(const font of s.fonts)for(const weight of font.weights){
      await s.setTypography({font:font.id,weight,size:16});s.buffer.writeText(1,3,'Mg@┌─┬┐█░↗é😀', '#c9cbd0','#10167d');s.buffer.draw();
      const p=s.client(s.cols-1.5,s.rows-1.5);
      results.push({font:font.id,weight,p:s.point(p.x,p.y),expected:{x:s.cols-2,y:s.rows-2},error:s.display.renderer.gl.getError(),atlas:s.display.renderer.atlas.key});
    }return results;
  });
  expect(result.length).toBeGreaterThan(60);for(const r of result){expect(r.p,`${r.font} ${r.weight}`).toMatchObject(r.expected);expect(r.error,`${r.font} ${r.weight}`).toBe(0);}
});

test('fisheye mapping and physical effects keep cell targets aligned through resize',async({page})=>{
  await fixture(page);await page.setViewportSize({width:1001,height:777});
  const result=await page.evaluate(async()=>{
    const s=fixture;await s.display.configure({enabled:true,fisheye:true,fisheyeStrength:.35,bloom:true,bloomRadius:8});s.buffer.draw();
    const checks=[];for(const x of [.5,8.5,s.cols-.5])for(const y of [.5,5.5,s.rows-.5]){const p=s.client(x,y);checks.push({x:Math.floor(x),y:Math.floor(y),p:s.point(p.x,p.y)});}
    const a=s.rendererInfo;await s.display.configure({bloomMethod:'svg-glow'});s.buffer.draw();const b=s.rendererInfo;
    const canvas=s.display.canvas.getBoundingClientRect();
    return {checks,a,b,gapX:s.gapX,gapY:s.gapY,width:s.geometry.width,height:s.geometry.height,canvasWidth:canvas.width,canvasHeight:canvas.height,error:s.display.renderer.gl.getError()};
  });
  for(const c of result.checks)expect(c.p).toMatchObject({x:c.x,y:c.y});expect(result.a.effective).toBe('webgl2');expect(result.b.effective).toBe('webgl2');expect(result.error).toBe(0);expect(result.gapX).toBeGreaterThanOrEqual(0);expect(result.gapY).toBeGreaterThanOrEqual(0);
  expect(result.canvasWidth).toBeCloseTo(result.width,4);expect(result.canvasHeight).toBeCloseTo(result.height,4);
});

test('context loss restores GPU resources from the existing Buffer',async({page})=>{
  await fixture(page);
  await page.evaluate(()=>{fixture.buffer.writeText(2,2,'PRESERVE');fixture.buffer.draw();window.contextLoss=fixture.display.renderer.gl.getExtension('WEBGL_lose_context');contextLoss.loseContext();});
  await page.waitForFunction(()=>fixture.display.lost);
  await page.evaluate(()=>contextLoss.restoreContext());
  await page.waitForFunction(()=>fixture.rendererInfo.ready);
  const r=await page.evaluate(()=>{fixture.buffer.draw();return{info:fixture.rendererInfo,text:fixture.buffer.text(),error:fixture.display.renderer.gl.getError()};});
  expect(r.info.effective).toBe('webgl2');expect(r.text).toContain('PRESERVE');expect(r.error).toBe(0);
});

test('unavailable WebGL falls back to HTML without changing the requested backend',async({page})=>{
  await page.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind==='webgl2'?null:get.call(this,kind,...args);};});
  await ready(page);const info=await page.evaluate(()=>bufferComputer.screen.rendererInfo);
  expect(info).toMatchObject({requested:'webgl2',effective:'html',ready:true});expect(info.fallbackReason).toContain('unavailable');
  expect(await page.locator('[data-buffer-y]').count()).toBeGreaterThan(0);
});

test('shader failure releases its context, preserves the requested backend and remains retryable',async({page})=>{
  await page.addInitScript(()=>{
    window.failShaders=true;window.failedContextsReleased=0;const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args){
      const gl=get.call(this,kind,...args);if(kind==='webgl2'&&gl&&!gl.testPatched){
        gl.testPatched=true;const parameter=gl.getShaderParameter.bind(gl),log=gl.getShaderInfoLog.bind(gl),extension=gl.getExtension.bind(gl);
        gl.getShaderParameter=(s,p)=>failShaders&&p===gl.COMPILE_STATUS?false:parameter(s,p);
        gl.getShaderInfoLog=s=>failShaders?'Test shader initialization failed':log(s);
        gl.getExtension=name=>{const e=extension(name);return name==='WEBGL_lose_context'&&e?{loseContext(){failedContextsReleased++;e.loseContext();},restoreContext:()=>e.restoreContext()}:e;};
      }return gl;
    };
  });
  await ready(page);expect(await page.evaluate(()=>bufferComputer.screen.rendererInfo)).toMatchObject({requested:'webgl2',effective:'html',fallbackReason:'Test shader initialization failed'});
  expect(await page.evaluate(()=>failedContextsReleased)).toBe(1);
  await page.evaluate(async()=>{failShaders=false;await bufferComputer.screen.setRenderer('webgl2');bufferComputer.render();});
  expect(await page.evaluate(()=>bufferComputer.screen.rendererInfo)).toMatchObject({effective:'webgl2',ready:true,fallbackReason:''});
});

test('rapid font and backend changes preserve the latest request and release old presentations',async({page})=>{
  await fixture(page);
  const r=await page.evaluate(async()=>{
    const s=fixture;await Promise.all([s.setTypography({font:'turret-road',weight:300}),s.setTypography({font:'iosevka-fixed',weight:200}),s.setRenderer('html'),s.setRenderer('webgl2')]);
    s.buffer.writeText(0,0,'LATEST');s.buffer.draw();const info=s.rendererInfo;
    const unchanged=await s.setRenderer('webgl2');const bytes=s.display.renderer.memoryBytes;
    for(let i=0;i<8;i++){await s.setTypography({font:i%2?'ibm-plex-mono':'victor-mono-italic',weight:300});s.buffer.draw();}
    return{info,unchanged,font:s.typography,bytes,after:s.display.renderer.memoryBytes,canvases:s.element.querySelectorAll('canvas').length,error:s.display.renderer.gl.getError()};
  });
  expect(r.info.effective).toBe('webgl2');expect(r.info.ready).toBe(true);expect(r.canvases).toBe(1);expect(r.error).toBe(0);expect(r.after).toBeLessThan(10*1024*1024);
});

test('zero-sized hosts skip draws, RGBA8 glow works, and disposal removes presentation resources',async({page})=>{
  await fixture(page);
  const r=await page.evaluate(async()=>{
    const s=fixture,host=s.element,r=s.display.renderer,gl=r.gl,check=gl.checkFramebufferStatus.bind(gl);let failFloat=true;
    gl.checkFramebufferStatus=target=>{if(failFloat&&r.targets.glowA?.format===gl.RGBA16F){failFloat=false;return gl.FRAMEBUFFER_UNSUPPORTED;}return check(target);};
    await s.display.configure({enabled:true,bloom:true});s.buffer.draw();const fallback={info:s.rendererInfo,error:s.display.renderer.gl.getError()};
    host.style.display='none';s.measure();const before=s.display.renderer.stats.draws;s.buffer.draw();const skipped=s.display.renderer.stats.draws===before;
    host.style.display='';s.measure();s.buffer.draw();const restored=s.rendererInfo;const p=s.setTypography({font:'turret-road'});s.dispose();return{fallback,skipped,restored,canceled:await p,canvases:host.querySelectorAll('canvas').length};
  });
  expect(r.fallback.info.diagnostics.glowFormat).toBe('RGBA8');expect(r.fallback.error).toBe(0);expect(r.skipped).toBe(true);expect(r.restored.ready).toBe(true);expect(r.canceled).toBeNull();expect(r.canvases).toBe(0);
});

test('GPU allocation limits trigger a visible HTML fallback without altering authored cells or preference',async({page})=>{
  await fixture(page);
  await page.evaluate(async()=>{await fixture.setRenderer('webgl2');fixture.buffer.writeText(2,2,'KEEP');fixture.buffer.draw();fixture.display.renderer.maxTexture=16;fixture.measure();});
  await page.waitForFunction(()=>fixture.rendererInfo.effective==='html');
  const r=await page.evaluate(()=>({info:fixture.rendererInfo,text:fixture.buffer.text(),saved:localStorage.getItem('buffer-renderer-v1'),status:fixture.display.status}));
  expect(r.info.requested).toBe('webgl2');expect(r.info.fallbackReason).toContain('GPU limits');expect(r.text).toContain('KEEP');expect(r.saved).toBe('webgl2');expect(r.status).toContain('using HTML');
});

test('clickable cell callbacks use the same warped geometry and ignore margins',async({page})=>{
  await fixture(page);await page.setViewportSize({width:1001,height:777});
  const p=await page.evaluate(async()=>{const s=fixture;await s.display.configure({enabled:true,fisheye:true,fisheyeStrength:.35,bloom:false});window.cellClicks=[];const pixel=s.buffer.b[5][8];pixel.clickable=true;pixel.clickCbs.push(p=>cellClicks.push([p.x,p.y]));s.buffer.draw();return s.client(8.5,5.5);});
  await page.mouse.click(p.x,p.y);await page.mouse.click(.25,.25);expect(await page.evaluate(()=>cellClicks)).toEqual([[8,5]]);
});

test('a font prepared before context loss cannot commit stale atlas handles after IME ends',async({page})=>{
  await fixture(page);
  await page.evaluate(async()=>{await fixture.setTypography({font:'turret-road'});await fixture.setTypography({font:'ibm-plex-mono'});fixture.element.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));window.pendingFont=fixture.setTypography({font:'turret-road'});});
  await page.waitForFunction(()=>fixture.compositionWaiters.size>0);
  await page.evaluate(()=>{window.contextLoss=fixture.display.renderer.gl.getExtension('WEBGL_lose_context');contextLoss.loseContext();});
  await page.waitForFunction(()=>fixture.display.lost);await page.evaluate(()=>contextLoss.restoreContext());await page.waitForFunction(()=>fixture.rendererInfo.ready);
  const r=await page.evaluate(async()=>{fixture.element.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));await pendingFont;fixture.buffer.draw();return{font:fixture.typography,info:fixture.rendererInfo,error:fixture.display.renderer.gl.getError()};});
  expect(r.font.font).toBe('turret-road');expect(r.info.effective).toBe('webgl2');expect(r.error).toBe(0);
});

test('pending HTML preparation follows resize and disposal cancels its lens without a late presentation',async({page})=>{
  await fixture(page);
  await page.evaluate(async()=>{
    await fixture.display.configure({enabled:true,fisheye:true});
    const Native=Image;window.Image=class extends Native{set onload(fn){this.callback=fn;super.onload=fn?()=>setTimeout(()=>this.callback?.(),120):null;}get onload(){return this.callback;}};
    window.switching=fixture.setRenderer('html');
  });
  await page.waitForFunction(()=>fixture.pendingDisplay?.pending);
  await page.setViewportSize({width:1103,height:789});
  const r=await page.evaluate(async()=>{await fixture.setTypography({font:'iosevka-fixed'});await switching;return{info:fixture.rendererInfo,gap:fixture.gapX,left:parseFloat(fixture.display.ink.style.left),width:fixture.display.map.width,expected:fixture.geometry.width};});
  expect(r.info.effective).toBe('html');expect(r.left).toBe(r.gap);expect(r.width).toBe(r.expected);
  await page.evaluate(async()=>{await fixture.setRenderer('webgl2');window.switching=fixture.setRenderer('html');});await page.waitForFunction(()=>fixture.pendingDisplay?.pending);
  const end=await page.evaluate(async()=>{fixture.dispose();return{result:await switching,children:document.querySelectorAll('#stage canvas,#stage .terminal-presentation,#stage .terminal-filter-definitions').length};});
  expect(end).toEqual({result:null,children:0});
});

test('queued font changes retain only the active atlas and latest IME preparation',async({page})=>{
  await fixture(page);
  await page.evaluate(()=>{
    const r=fixture.display.renderer,prepare=r.prepareTypography.bind(r);window.atlasTracking={live:0,peak:0,created:0};
    r.prepareTypography=(...args)=>{const a=prepare(...args);if(a){atlasTracking.created++;atlasTracking.live++;atlasTracking.peak=Math.max(atlasTracking.peak,atlasTracking.live);const dispose=a.dispose.bind(a);a.dispose=()=>{if(!a.disposed)atlasTracking.live--;dispose();};}return a;};
    fixture.element.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));window.queuedFonts=[];
  });
  for(const [index,size] of [18,20,22].entries()){
    await page.evaluate(size=>{queuedFonts.push(fixture.setTypography({size}));},size);
    await page.waitForFunction(n=>atlasTracking.created===n&&fixture.compositionWaiters.size>0,index+1);
  }
  const result=await page.evaluate(async()=>{
    const sequential={...atlasTracking};fixture.element.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));await Promise.all(queuedFonts);
    fixture.element.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));atlasTracking.peak=atlasTracking.live;const before=atlasTracking.created;
    const parallel=[18,20,24].map(size=>fixture.setTypography({size}));
    while(!fixture.compositionWaiters.size)await new Promise(r=>setTimeout(r,0));
    const burst={created:atlasTracking.created-before,peak:atlasTracking.peak};
    fixture.element.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));await Promise.all(parallel);fixture.buffer.draw();
    const error=fixture.display.renderer.gl.getError(),size=fixture.typography.size;fixture.dispose();return{sequential,burst,error,size,live:atlasTracking.live};
  });
  expect(result.sequential.live).toBe(1);expect(result.sequential.peak).toBe(1);
  expect(result.burst.created).toBe(1);expect(result.burst.peak).toBe(2);expect(result.error).toBe(0);expect(result.size).toBe(24);expect(result.live).toBe(0);
});

test('the original readiness promise waits for HTML after initial font preparation fails',async({page})=>{
  await fixture(page);
  const result=await page.evaluate(async()=>{
    const Type=fixture.constructor,host=fixture.element;fixture.dispose();host.replaceChildren();
    const load=FontFace.prototype.load;FontFace.prototype.load=()=>Promise.reject(Error('Forced initial font failure'));
    const s=new Type(host,{renderer:'webgl2',font:'turret-road',fontSize:18});const originalReady=s.rendererReady;
    try{return await originalReady;}finally{FontFace.prototype.load=load;s.dispose();}
  });
  expect(result).toMatchObject({requested:'webgl2',effective:'html',ready:true});expect(result.fallbackReason).toContain('Forced initial font failure');
});

test.describe('Retina typography',()=>{
  test.use({viewport:{width:1001,height:777},deviceScaleFactor:2});
  test('rendered glyph coverage and baselines match the HTML reference',async({page})=>{
    await fixture(page);
    for(const font of ['ibm-plex-mono','victor-mono-italic','turret-road','vt323']){
      await page.evaluate(async font=>{const s=fixture;await s.setTypography({font,size:20,weight:font==='vt323'?400:300});s.buffer.setClearArgs(' ','white','black');s.buffer.clearAll();s.buffer.writeText(2,2,'Mg@','white','black');s.buffer.draw();},font);
      const images=[],g=await page.evaluate(()=>({...fixture.client(2,2),width:fixture.cellWidth,height:fixture.cellHeight,dpr:devicePixelRatio}));
      for(const backend of ['html','webgl2']){await page.evaluate(async backend=>{await fixture.setRenderer(backend);fixture.buffer.draw();},backend);images.push((await page.screenshot()).toString('base64'));}
      const result=await page.evaluate(glyphImageMetrics,{images,g});
      // One cached coverage mask is linearly sampled at fractional X positions;
      // allow subpixel rasterizer variation, while keeping baselines stricter.
      for(const r of result){expect(Math.abs(r.deltaX),font+r.glyph).toBeLessThan(1);expect(Math.abs(r.deltaY),font+r.glyph).toBeLessThan(.6);expect(r.energyRatio,font+r.glyph).toBeGreaterThan(.85);expect(r.energyRatio,font+r.glyph).toBeLessThan(1.15);}
    }
  });
});
