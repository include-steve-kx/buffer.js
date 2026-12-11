import {test,expect} from '@playwright/test';
import {signIn} from './computer-session.js';
import {collectBuildInfo} from '../scripts/build-info.mjs';
const ready=async(page,renderer='webgl2')=>{page.errors=[];page.on('pageerror',e=>page.errors.push(e.message));await page.goto('computer.html?renderer='+renderer);await page.waitForFunction(()=>window.bufferComputer);await signIn(page);await page.evaluate(async()=>{await bufferComputer.setSetting('motion',false);await bufferComputer.setSetting('idleEnabled',false);});};
const click=async(page,id)=>{const point=await page.evaluate(id=>{const c=bufferComputer;c.render();const r=c.ui.regions.find(r=>r.id===id);if(!r)throw Error('Missing '+id);return c.screen.client(r.x+Math.min(1.5,r.width/2),r.y+.5);},id);await page.mouse.click(point.x,point.y);await page.evaluate(()=>bufferComputer.render());};
const about=async page=>{
 const direct=await page.evaluate(()=>bufferComputer.ui.regions.some(r=>r.id==='bar-Computer'));
 if(direct)await click(page,'bar-Computer');
 else {await click(page,'bar-more');const id=await page.evaluate(()=>bufferComputer.ui.regions.find(r=>r.id.startsWith('menu-')&&r.label.trim()==='Computer')?.id);await click(page,id);}
 const item=await page.evaluate(()=>{const c=bufferComputer;c.render();return{first:c.menus.stack.at(-1)?.items[0]?.label,id:c.ui.regions.find(r=>r.id.startsWith('menu-')&&r.label.trim()==='About This Computer')?.id};});
 expect(item.first).toBe('About This Computer');await click(page,item.id);await expect.poll(()=>page.evaluate(()=>bufferComputer.dialog?.title)).toBe('About This Computer');
};
test.afterEach(({page})=>expect(page.errors??[]).toEqual([]));

test('Computer opens About first with real revision, copy/source actions and preserved editor selection',async({page})=>{
 await page.addInitScript(()=>{window.aboutClipboard='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.aboutClipboard=value;}}});window.open=(...args)=>{window.aboutSource=args;return null;};});
 await ready(page);const id=await page.evaluate(()=>{const w=bufferComputer.openApp('notebook',{text:'keep this draft',dirty:true},{animate:false});bufferComputer.render();return w.id;});await click(page,id+'-source');await page.locator('textarea').evaluate(el=>el.setSelectionRange(2,7));
 await about(page);const metadata=collectBuildInfo();await expect.poll(()=>page.evaluate(()=>bufferComputer.dialog.build.revision)).toBe(metadata.revision);
 const info=await page.evaluate(()=>{const c=bufferComputer;c.render();return{body:c.dialog.text,revision:c.dialog.build.revision,canvas:document.querySelectorAll('#stage canvas').length,rows:document.querySelectorAll('#stage [data-buffer-y]').length};});
 expect(info.revision).toMatch(/^[a-f0-9]{40}$/);expect(info.body).toContain('Version 0.2.0');expect(info.body).toContain('#'+metadata.revision.slice(0,10));expect(info.body).toContain('Operating system:');expect(info.body).toContain('Browser:');expect(info.body).toContain('Renderer: WebGL2');expect(info.canvas).toBe(1);expect(info.rows).toBe(0);
 await click(page,'dialog-about-copy');await expect.poll(()=>page.evaluate(()=>window.aboutClipboard)).toContain('Full revision: '+metadata.revision);await click(page,'dialog-about-source');expect(await page.evaluate(()=>window.aboutSource)).toEqual([metadata.repository,'_blank','noopener,noreferrer']);
 await click(page,'dialog-about-revision');expect(await page.evaluate(()=>window.aboutSource)).toEqual([metadata.repository+'/commit/'+metadata.revision,'_blank','noopener,noreferrer']);
 await page.keyboard.press('Tab');await page.keyboard.press('Enter');expect(await page.evaluate(()=>window.aboutSource)).toEqual([metadata.repository,'_blank','noopener,noreferrer']);
 await page.keyboard.press('Escape');expect(await page.evaluate(()=>bufferComputer.dialog)).toBeNull();expect(await page.locator('textarea').evaluate(el=>[el.value,el.selectionStart,el.selectionEnd])).toEqual(['keep this draft',2,7]);
});
test('late development metadata cannot reopen a closed About panel',async({page})=>{
 let release,finished;const gate=new Promise(resolve=>release=resolve),done=new Promise(resolve=>finished=resolve);
 await page.route('**/__buffer/build-info',async route=>{await gate;await route.fulfill({contentType:'application/json',body:JSON.stringify({version:'9.9.9',revision:'f'.repeat(40),mode:'development'})});finished();});
 await ready(page);await about(page);await page.keyboard.press('Escape');release();await done;await expect.poll(()=>page.evaluate(()=>bufferComputer.dialog)).toBeNull();
});
test('About supports compact grids and HTML presentation with scrollable information',async({page})=>{
 await page.addInitScript(()=>{window.open=(...args)=>{window.aboutSource=args;return null;};});
 await page.setViewportSize({width:390,height:720});await ready(page,'html');await page.evaluate(()=>bufferComputer.setSetting('characterSize',24));await about(page);
 expect(await page.evaluate(()=>bufferComputer.dialog.text)).toContain('Renderer: HTML');expect(await page.locator('#stage canvas').count()).toBe(0);expect(await page.locator('#stage [data-buffer-y]').count()).toBeGreaterThan(0);
 await click(page,'dialog-about-revision');expect((await page.evaluate(()=>window.aboutSource))[0]).toMatch(/^https:\/\/github.com\/include-steve-kx\/buffer.js\/commit\/[a-f0-9]{40}$/);
 const before=await page.evaluate(()=>{const c=bufferComputer;c.render();return{max:c.dialog.helpMaxScroll,controls:c.ui.controls().every(r=>r.x>=0&&r.y>=0&&r.x+r.width<=c.screen.cols&&r.y+r.height<=c.screen.rows)};});expect(before.controls).toBe(true);expect(before.max).toBeGreaterThan(0);await page.keyboard.press('PageDown');expect(await page.evaluate(()=>bufferComputer.dialog.scroll)).toBeGreaterThan(0);await click(page,'dialog-ok');expect(await page.evaluate(()=>bufferComputer.dialog)).toBeNull();
});
