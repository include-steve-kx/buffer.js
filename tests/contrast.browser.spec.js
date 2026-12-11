import {test,expect} from '@playwright/test';
import {signIn} from './computer-session.js';

test('theme and backend changes keep editors readable, selection correct and display preferences untouched',async({page})=>{
  test.setTimeout(60000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('computer.html?renderer=webgl2');await page.waitForFunction(()=>window.bufferComputer);await signIn(page);
  const initial=await page.evaluate(async()=>{const c=bufferComputer;await c.setSetting('motion',false);await c.setSetting('idleEnabled',false);for(const w of [...c.manager.windows])c.closeWindow(w,true);const w=c.openApp('code',{text:'const x = 42;\nconsole.log("Readable text");\n\nSelect, type, undo and scroll.',dirty:true},{animate:false});c.manager.maximize(w);c.render();return{win:w.id,display:JSON.stringify(c.settings.display),typography:c.screen.typography};});
  for(const renderer of ['webgl2','html']){
    await page.evaluate(async renderer=>{await bufferComputer.screen.setRenderer(renderer);bufferComputer.render();},renderer);
    for(const theme of ['blue','orchid','phosphor','amber','paper']){
      await page.evaluate(async theme=>{await bufferComputer.setSetting('theme',theme);bufferComputer.render();},theme);
      const point=await page.evaluate(id=>{const c=bufferComputer,r=c.ui.regions.find(r=>r.id===id+'-source');return c.screen.client(r.x+3,r.y+.5);},initial.win);await page.mouse.click(point.x,point.y);
      await page.locator('textarea').evaluate(e=>{e.setSelectionRange(0,5);e.dispatchEvent(new Event('select',{bubbles:true}));});
      await page.mouse.move(8,8); // Keep the independent grid-pointer highlight off the sampled text.
      const actual=await page.evaluate(()=>{const c=bufferComputer;c.render();const r=c.ui.regions.find(r=>r.id===c.manager.active.id+'-source'),cells=Array.from({length:7},(_,i)=>{const p=c.buffer.get(r.x+1+i,r.y);return[p.c,p.color,p.backgroundColor];});return{cells,display:JSON.stringify(c.settings.display),typography:c.screen.typography,theme:c.ui.theme,renderer:c.screen.rendererInfo.effective};});
      expect(actual.renderer).toBe(renderer);expect(actual.display).toBe(initial.display);expect(actual.typography).toEqual(initial.typography);
      for(let i=0;i<5;i++)expect(actual.cells[i]).toEqual(['const'[i],actual.theme.highlightForeground,actual.theme.highlightBackground]);
      expect(actual.cells[6]).toEqual(['x',actual.theme.inputForeground,actual.theme.inputBackground]);
      if(renderer==='webgl2'){
        await page.evaluate(async()=>{bufferComputer.render();await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
        await page.screenshot({path:'.impeccable/review/contrast-'+theme+'.png'});
      }
    }
  }
  await page.keyboard.type('let');expect(await page.locator('textarea').inputValue()).toContain('let x = 42;');
  await page.keyboard.press('ControlOrMeta+z');await expect(page.locator('textarea')).toHaveValue(/^const x = 42;/);
  expect(errors).toEqual([]);
});

test('Soft glow keeps Terminal selections and search fields readable in blue and paper',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('computer.html?renderer=webgl2');await page.waitForFunction(()=>window.bufferComputer);await signIn(page);
  const id=await page.evaluate(async()=>{const c=bufferComputer;await c.setSetting('motion',false);await c.setSetting('idleEnabled',false);await c.setSetting('display',{...c.settings.display,bloomMethod:'svg-glow'});for(const w of [...c.manager.windows])c.closeWindow(w,true);const w=c.openApp('terminal',{command:'echo TEST'}, {animate:false});c.render();return w.id;});
  async function select(regionId,start,end){
    const p=await page.evaluate(id=>{const c=bufferComputer;c.render();const r=c.ui.regions.find(r=>r.id===id);return c.screen.client(r.x+2,r.y+.5);},regionId);await page.mouse.click(p.x,p.y);
    await page.locator('textarea').evaluate((e,{start,end})=>{e.setSelectionRange(start,end);e.dispatchEvent(new Event('select',{bubbles:true}));},{start,end});await page.mouse.move(8,8);
  }
  async function sampled(regionId,terminal=false){return page.evaluate(({id,terminal})=>{const c=bufferComputer;c.render();const r=c.ui.regions.find(r=>r.id===id),offset=terminal?r.prompt.length:1,p=c.buffer.get(r.x,r.y);return{theme:c.ui.theme,base:[p.color,p.backgroundColor],cells:Array.from({length:3},(_,i)=>{const p=c.buffer.get(r.x+offset+i,r.y);return[p.c,p.color,p.backgroundColor];}),display:c.settings.display};},{id:regionId,terminal});}
  for(const theme of ['blue','paper']){
    await page.evaluate(async theme=>{await bufferComputer.setSetting('theme',theme);bufferComputer.render();},theme);
    await select(id+'-command',0,3);const terminal=await sampled(id+'-command',true);
    expect(terminal.base).toEqual([terminal.theme.inputForeground,terminal.theme.inputBackground]);
    for(let i=0;i<3;i++)expect(terminal.cells[i]).toEqual(['ech'[i],terminal.theme.highlightForeground,terminal.theme.highlightBackground]);
    await page.evaluate(()=>{bufferComputer.openSearch();bufferComputer.render();});await select('dialog-value',0,0);await page.locator('textarea').fill('needle');await select('dialog-value',0,3);
    const search=await sampled('dialog-value');for(let i=0;i<3;i++)expect(search.cells[i]).toEqual(['nee'[i],search.theme.highlightForeground,search.theme.highlightBackground]);
    expect(search.base).toEqual([search.theme.inputForeground,search.theme.inputBackground]);
    expect(search.display).toEqual(terminal.display);expect(search.display.bloomMethod).toBe('svg-glow');
    await page.evaluate(async()=>{bufferComputer.render();await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});await page.screenshot({path:'.impeccable/review/contrast-soft-'+theme+'.png'});
    await page.keyboard.press('Escape');
  }
  expect(errors).toEqual([]);
});
