import {test,expect} from '@playwright/test';
import {signIn} from './computer-session.js';

const click = async (page,id) => {
  const point=await page.evaluate(id=>{const c=window.bufferComputer??window.bufferDesktop;c.render();const r=c.ui.regions.find(r=>r.id===id);if(!r)throw Error('Missing '+id);return c.screen.client(r.x+r.width/2,r.y+.5);},id);
  await page.mouse.click(point.x,point.y);await page.evaluate(()=>(window.bufferComputer??window.bufferDesktop).render());
};
async function computer(page,route='./') {
  await page.goto(route);await page.waitForFunction(()=>window.bufferComputer);await signIn(page);
  await page.evaluate(async()=>{const c=bufferComputer;await c.screen.rendererReady;await c.setSetting('idleEnabled',false);await c.setSetting('motion',false);c.render();});
}
test.beforeEach(({page})=>{
  page.errors=[];page.failedAssets=[];
  page.on('pageerror',e=>page.errors.push(e.message));
  page.on('response',r=>{if(new URL(r.url()).origin===new URL(test.info().project.use.baseURL).origin&&r.status()>=400)page.failedAssets.push(r.status()+' '+r.url());});
  page.on('requestfailed',r=>page.failedAssets.push(r.url()+': '+r.failure()?.errorText));
});
test.afterEach(({page})=>{expect(page.errors).toEqual([]);expect(page.failedAssets).toEqual([]);});

test('published Computer defaults to WebGL and loads fonts, cursors, worker and WASM from its base',async({page})=>{
  await computer(page);
  expect(await page.evaluate(()=>bufferComputer.screen.rendererInfo)).toMatchObject({requested:'webgl2',effective:'webgl2',ready:true,fallbackReason:''});
  await expect(page.locator('#stage canvas.terminal-webgl')).toHaveCount(1);await expect(page.locator('[data-buffer-y]')).toHaveCount(0);
  const id=await page.evaluate(async()=>{await bufferComputer.fs.write('/Projects/pages-check.js','console.log("PAGES_WORKER_READY");');return bufferComputer.jobs.run('/Projects/pages-check.js').id;});
  await expect.poll(()=>page.evaluate(id=>bufferComputer.jobs.jobs.find(j=>j.id===id)?.status,id)).toBe('completed');
  expect(await page.evaluate(id=>bufferComputer.jobs.jobs.find(j=>j.id===id).output.join('\n'),id)).toContain('PAGES_WORKER_READY');
  const assets=await page.evaluate(()=>performance.getEntriesByType('resource').map(r=>r.name));
  const prefix=new URL('.',test.info().project.use.baseURL).pathname;
  expect(assets.some(url=>new URL(url).pathname.startsWith(prefix+'fonts/'))).toBe(true);
  expect(assets.some(url=>new URL(url).pathname.startsWith(prefix+'cursors/'))).toBe(true);
  await click(page,'bar-Computer');await click(page,'menu-0-0');
  expect(await page.evaluate(()=>bufferComputer.dialog.text)).toContain('Build Production');
  expect(await page.evaluate(()=>bufferComputer.dialog.build.revision)).toMatch(/^[a-f0-9]{40}$/);
});

test('legacy Playroom bookmarks resolve to Computer and retain unrelated query parameters and fragments',async({page})=>{
  await computer(page,'playroom.html?from=bookmark#saved');
  const expected=new URL('computer.html',test.info().project.use.baseURL),url=new URL(page.url());
  expect([expected.pathname,expected.pathname.replace(/\.html$/,'')]).toContain(url.pathname);expect(url.searchParams.has('app')).toBe(false);expect(url.searchParams.get('from')).toBe('bookmark');expect(url.hash).toBe('#saved');
  expect(await page.evaluate(()=>bufferComputer.manager.windows.some(w=>w.app==='playroom'))).toBe(false);
});

test('retired Playroom launch links use Computer while the in-desktop app and saved workspace remain available',async({page})=>{
  await computer(page,'computer.html?app=playroom&renderer=webgl2#saved');
  const url=new URL(page.url());expect(['computer.html','computer'].map(path=>new URL(path,test.info().project.use.baseURL).pathname)).toContain(url.pathname);expect(url.searchParams.has('app')).toBe(false);expect(url.searchParams.get('renderer')).toBe('webgl2');expect(url.hash).toBe('#saved');
  expect(await page.evaluate(()=>bufferComputer.manager.windows.some(w=>w.app==='playroom'))).toBe(false);
  await click(page,'desktop-playroom');await page.keyboard.press('Enter');await expect.poll(()=>page.evaluate(()=>bufferComputer.manager.active?.app)).toBe('playroom');
  await page.evaluate(()=>{const c=bufferComputer;c.openApp('notebook',{text:'Retain this draft',dirty:true},{animate:false});c.saveSession();});
  await computer(page,'computer.html?app=playroom');
  expect(new URL(page.url()).searchParams.has('app')).toBe(false);
  expect(await page.evaluate(()=>bufferComputer.manager.windows.filter(w=>w.app==='playroom').length)).toBe(1);
  expect(await page.evaluate(()=>bufferComputer.manager.active?.data.text)).toBe('Retain this draft');
});

test('only Computer remains: retired demos and their assets are absent, with no legacy menu',async({page})=>{
  await computer(page);await click(page,'bar-Computer');
  const labels=await page.evaluate(()=>bufferComputer.ui.regions.filter(r=>r.id.startsWith('menu-')).map(r=>r.label.trim()));
  expect(labels).not.toContain('Graphics playground');expect(labels).not.toContain('Original 3D example');
  expect(labels).toContain('About This Computer');
  for(const route of ['playground','playground/','playground.html','classic','classic/','classic.html']) {
    const response=await page.request.get(new URL(route,test.info().project.use.baseURL).href);
    expect(response.status(),route).toBe(404);
    expect(await response.text()).not.toContain('id="stage"');
  }
});
