import { signIn } from "./computer-session.js";
import { test, expect, chromium } from '@playwright/test';
const ready = async (page, route='/computer.html') => { await page.goto(route); await page.waitForFunction(()=>window.bufferComputer); await signIn(page); await page.evaluate(async()=>{await bufferComputer.setSetting('motion',false);await bufferComputer.setSetting('idleEnabled',false);}); };
const open = (page,app,data={}) => page.evaluate(({app,data})=>{const c=bufferComputer,w=c.openApp(app,data,{animate:false});c.render();return w.id;},{app,data});
const model=(page,id)=>page.evaluate(id=>bufferComputer.manager.windows.find(w=>w.id===id).data,id);
const point=(page,id,fx=.5,fy=.5)=>page.evaluate(async({id,fx,fy})=>{const c=bufferComputer;await new Promise(requestAnimationFrame);await c.screen.display.ready;await new Promise(requestAnimationFrame);c.render();const r=c.ui.regions.find(r=>r.id===id);if(!r)throw Error('Missing control '+id);return c.screen.client(r.x+r.width*fx,r.y+r.height*fy);},{id,fx,fy});
const click=async(page,id,fx=.5,fy=.5)=>{const p=await point(page,id,fx,fy);await page.mouse.click(p.x,p.y);await page.waitForTimeout(35);};
const label=async(page,value)=>{const id=await page.evaluate(value=>{const c=bufferComputer;c.render();return c.ui.controls().find(r=>r.label.trim().replace(/^\* /, "")===value)?.id;},value);if(!id)throw Error('Missing label '+value);await click(page,id);};
const edit=async(page,id,text)=>{await click(page,id);await page.locator('textarea').fill(text);};
const close=(page,id)=>page.evaluate(id=>{const c=bufferComputer;c.closeWindow(c.manager.windows.find(w=>w.id===id),true);c.render();},id);
const drag=async(page,id,a,b)=>{const p=await point(page,id,...a),q=await point(page,id,...b);await page.mouse.move(p.x,p.y);await page.mouse.down();await page.mouse.move(q.x,q.y,{steps:10});await page.mouse.up();};
test.beforeEach(({page})=>{page.errors=[];page.on('pageerror',e=>page.errors.push(e.message));});
test.afterEach(({page})=>expect(page.errors).toEqual([]));

test('Launcher contains Trash, Photo Booth and all 24 apps; Playroom inside Computer launches its bonus pieces by prompt',async({page})=>{
  await ready(page);expect(await page.evaluate(()=>bufferComputer.applications.filter(a=>a.launcher!==false).length)).toBe(39);
  const id=await open(page,'launcher');await edit(page,id+'-search','photo booth');await page.keyboard.press('Escape');await click(page,id+'-launch-photobooth');expect(await page.evaluate(()=>bufferComputer.manager.active.app)).toBe('photobooth');
  expect(await page.evaluate(()=>bufferComputer.photoCameras.values().next().value.mode)).toBe('off');
  await ready(page);await open(page,'playroom');expect(await page.evaluate(()=>bufferComputer.manager.active.app)).toBe('playroom');const room=await page.evaluate(()=>bufferComputer.manager.active.id);await edit(page,room+'-prompt','glyph pads');await page.keyboard.press('Enter');expect(await page.evaluate(()=>bufferComputer.manager.active.app)).toBe('pads');
});
test('ASCII Photo Booth has nine live preview effects, adjustments and real captures on the shared disk',async({page})=>{
  await ready(page);const id=await open(page,'photobooth');await click(page,id+'-demo');await expect.poll(()=>page.evaluate(id=>!!bufferComputer.photoCameras.get(id).sample,id)).toBe(true);
  await click(page,id+'-effects');for(const effect of ['normal','invert','mirror','stretch','pinch','twirl','edges','poster','trail'])expect(await page.evaluate(({id,effect})=>bufferComputer.ui.regions.some(r=>r.id===id+'-effect-'+effect),{id,effect})).toBe(true);
  await click(page,id+'-effect-twirl');expect((await model(page,id)).effect).toBe('twirl');await click(page,id+'-adjust');await label(page,'Mirror camera');expect((await model(page,id)).mirrored).toBe(false);
  await click(page,id+'-capture');await click(page,'dialog-accept');await expect.poll(async()=>(await model(page,id)).captures.length).toBe(1);const capture=(await model(page,id)).captures[0];const text=await page.evaluate(path=>bufferComputer.fs.read(path),capture.path);expect(text).toMatch(/^[\x20-\x7e\n]+$/);expect(new Set(text).size).toBeGreaterThan(5);
  await click(page,id+'-latest');expect(await page.evaluate(()=>bufferComputer.manager.active.app)).toBe('notebook');expect(await page.locator('canvas:not(.terminal-webgl),video,svg:not(.terminal-filter-definitions),iframe,button,select').count()).toBe(0);
});
test('camera denied, pending cancellation and page disposal release media without leaving visible native UI',async({page})=>{
  await page.addInitScript(()=>{Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{throw new DOMException('Denied','NotAllowedError');}}});});await ready(page);const id=await open(page,'photobooth');await click(page,id+'-camera');await expect.poll(()=>page.evaluate(id=>bufferComputer.photoCameras.get(id).status,id)).toContain('denied');
  await page.evaluate(()=>{window.testStops=0;Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:()=>new Promise(resolve=>window.finishCamera=()=>resolve({getTracks:()=>[{stop(){window.testStops++;}}]}))}});});
  await click(page,id+'-camera');expect(await page.evaluate(id=>bufferComputer.photoCameras.get(id).mode,id)).toBe('pending');await click(page,id+'-camera');await page.evaluate(()=>window.finishCamera());await expect.poll(()=>page.evaluate(()=>window.testStops)).toBe(1);await close(page,id);expect(await page.evaluate(()=>bufferComputer.photoCameras.size)).toBe(0);
});
test('real decoded fake camera frames pass through the offscreen sampler and stop their actual track',async({browserName},testInfo)=>{
  test.skip(testInfo.project.name!=='chrome','Chromium fake camera device; permission/error coverage runs on all engines.');
  const browser=await chromium.launch({channel:'chrome',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});const context=await browser.newContext({permissions:['camera']});const page=await context.newPage();try{await ready(page);const id=await open(page,'photobooth');await click(page,id+'-camera');await expect.poll(()=>page.evaluate(id=>bufferComputer.photoCameras.get(id).mode,id)).toBe('camera');await expect.poll(()=>page.evaluate(id=>!!bufferComputer.photoCameras.get(id).sample,id)).toBe(true);await page.evaluate(id=>window.testTrack=bufferComputer.photoCameras.get(id).stream.getVideoTracks()[0],id);await close(page,id);expect(await page.evaluate(()=>window.testTrack.readyState)).toBe('ended');}finally{await browser.close();}
});
test('reactive notebook, editable cell expressions and native sketch commands actually recompute',async({page})=>{
  await ready(page);const note=await open(page,'living-notebook');await edit(page,note+'-text','coffee = 4\npeople = 3\ntotal = coffee * people\nbad = missing + 1');await page.keyboard.press('Escape');expect(await page.evaluate(id=>bufferComputer.manager.windows.find(w=>w.id===id).surface.text(),note)).toContain('total = 12');
  const gallery=await open(page,'gallery');await edit(page,gallery+'-expression','x+y+t');await page.keyboard.press('Enter');expect((await model(page,gallery)).applied).toBe('x+y+t');await click(page,gallery+'-variant');expect((await model(page,gallery)).variants).toContain('x+y+t');
  const sketch=await open(page,'prompt-sketch');await edit(page,sketch+'-source','ink accent\ntext 2 3 A SMALL TEST\nline 1 1 30 1 #');await click(page,sketch+'-apply');expect(await page.evaluate(id=>bufferComputer.manager.windows.find(w=>w.id===id).surface.text(),sketch)).toContain('A SMALL TEST');
});
test('drawing strokes undo; feedback inherits previous cells; letter sand moves and loom changes its notation',async({page})=>{
  await ready(page);const ink=await open(page,'wobble');await drag(page,ink+'-field',[.15,.2],[.7,.7]);expect(Object.keys((await model(page,ink)).cells).length).toBeGreaterThan(10);await click(page,ink+'-undo');expect(Object.keys((await model(page,ink)).cells)).toHaveLength(0);
  const feedback=await open(page,'feedback');await click(page,feedback+'-field',.5,.5);await page.waitForTimeout(250);expect((await model(page,feedback)).values.filter(n=>n>0).length).toBeGreaterThan(9);await click(page,feedback+'-play');expect((await model(page,feedback)).paused).toBe(true);
  const sand=await open(page,'sand');await click(page,sand+'-field',.4,.2);await page.waitForTimeout(250);expect(Object.keys((await model(page,sand)).cells)[0].split(',').map(Number)[1]).toBeGreaterThan(4);
  const loom=await open(page,'loom');await click(page,loom+'-notation');await edit(page,'dialog-value','XY..');await click(page,'dialog-ok');expect((await model(page,loom)).notation).toBe('XY..');expect(await page.evaluate(id=>bufferComputer.manager.windows.find(w=>w.id===id).surface.text(),loom)).toMatch(/[XY]/);
});
test('sequencer edits notes, explicitly unlocks sound and releases its voices on pause and minimize',async({page})=>{
  await ready(page);const id=await open(page,'orchestra');expect(await page.evaluate(()=>bufferComputer.creative.audio.context)).toBeNull();await click(page,id+'-field',.2,.2);expect(Object.keys((await model(page,id)).notes)).toHaveLength(5);await click(page,id+'-play');await expect.poll(()=>page.evaluate(()=>bufferComputer.creative.audio.context?.state)).toBe('running');await expect.poll(()=>page.evaluate(()=>bufferComputer.creative.audio.voices.size)).toBeGreaterThan(0);await click(page,id+'-play');expect(await page.evaluate(()=>bufferComputer.creative.audio.voices.size)).toBe(0);
  const star=await open(page,'constellation');await click(page,star+'-field',.4,.4);expect((await model(page,star)).stars).toHaveLength(4);const card=await open(page,'postcards');await drag(page,card+'-field',[.2,.2],[.6,.5]);expect(Object.keys((await model(page,card)).cells).length).toBeGreaterThan(3);
});
test('circuits propagate real signals and logic shows evaluated inputs; rewind edits branch the stored future',async({page})=>{
  await ready(page);const wire=await open(page,'wires');for(let i=0;i<3;i++)await click(page,wire+'-step');expect((await model(page,wire)).nodes.find(n=>n.type==='counter').count).toBe(1);
  const logic=await open(page,'logic');await click(page,logic+'-b');await click(page,logic+'-step');expect((await model(page,logic)).output).toBe(1);expect((await model(page,logic)).reason).toContain('A=1 B=1');
  const scrub=await open(page,'scrubber');await click(page,scrub+'-step');await click(page,scrub+'-step');await click(page,scrub+'-back');await click(page,scrub+'-field',.1,.1);expect((await model(page,scrub)).branch).toBe(1);expect((await model(page,scrub)).frames).toHaveLength(2);
});
test('puzzle and adventure controls change their worlds and preserve undo, keys and room data',async({page})=>{
  await ready(page);const data={width:6,height:3,walls:{'0,1':'#','5,1':'#'},boxes:{'2,1':'$'},goals:{'3,1':'.'},player:{x:1,y:1}};const puzzle=await open(page,'puzzle',data);await page.locator('#stage').focus();await page.keyboard.press('ArrowRight');expect((await model(page,puzzle)).status).toContain('Solved');await click(page,puzzle+'-undo');expect((await model(page,puzzle)).player.x).toBe(1);
  const adventure=await open(page,'adventure',{player:{x:5,y:4}});await click(page,adventure+'-right');expect((await model(page,adventure)).keys).toBe(1);
  const terrain=await open(page,'terrarium');await click(page,terrain+'-brush');await label(page,'Creature');await click(page,terrain+'-field',.5,.5);expect((await model(page,terrain)).creatures.length).toBeGreaterThanOrEqual(3);
});
test('word forces, springs, magnets, flocks and thrown objects respond to actual pointer input',async({page})=>{
  await ready(page);const elastic=await open(page,'elastic');await drag(page,elastic+'-field',[.1,.5],[.3,.2]);expect((await model(page,elastic)).points[0].y).toBeLessThan(.4);await page.waitForTimeout(1100);expect((await model(page,elastic)).points[0].y).toBeGreaterThan(.45);
  const magnets=await open(page,'magnets');await drag(page,magnets+'-field',[.25,.3],[.55,.6]);expect((await model(page,magnets)).magnets[0].x).toBeGreaterThan(.5);
  const weather=await open(page,'weather');const before=(await model(page,weather)).particles[0].x;const p=await point(page,weather+'-field',.5,.5);await page.mouse.move(p.x,p.y);await page.waitForTimeout(300);expect((await model(page,weather)).particles[0].x).not.toBe(before);
  const flock=await open(page,'flock');await click(page,flock+'-add');expect((await model(page,flock)).birds).toHaveLength(15);const gravity=await open(page,'gravity');await click(page,gravity+'-field',.6,.2);expect((await model(page,gravity)).objects).toHaveLength(2);
});
test('cards link and run bounded scripts, treasure folders use real files and recursive windows use a live source',async({page})=>{
  await ready(page);const cards=await open(page,'cards');await click(page,cards+'-card');await label(page,'Add card');expect((await model(page,cards)).cards).toHaveLength(3);await click(page,cards+'-back');expect((await model(page,cards)).selected).toBe(1);await click(page,cards+'-card');await label(page,'Run script');await expect.poll(()=>page.evaluate(()=>bufferComputer.jobs.jobs.some(j=>j.path.includes('Card-')))).toBe(true);
  const treasure=await open(page,'treasure');await click(page,treasure+'-new');await edit(page,'dialog-value','new-treasure.txt');await click(page,'dialog-ok');await expect.poll(()=>page.evaluate(()=>bufferComputer.fs.stat('/Home/new-treasure.txt')?.content)).toContain('Make it yours');
  await open(page,'living-notebook');const recursive=await open(page,'recursive');await drag(page,recursive+'-field',[.3,.2],[.5,.4]);expect((await model(page,recursive)).anchor.x).toBeGreaterThan(.45);await click(page,recursive+'-source');await label(page,'Living Notebook');
});
test('bonus pads record and loop a phrase; gesture tape preserves a recorded path and reverses playback',async({page})=>{
  await ready(page);const pads=await open(page,'pads');await click(page,pads+'-record');await page.locator('#stage').focus();await page.keyboard.press('a');await expect.poll(async()=>(await model(page,pads)).phrase.length).toBe(1);await page.keyboard.press('s');await expect.poll(async()=>(await model(page,pads)).phrase.length).toBe(2);await click(page,pads+'-record');expect((await model(page,pads)).phrase).toHaveLength(2);await click(page,pads+'-loop');expect((await model(page,pads)).loop).toBe(true);
  const tape=await open(page,'tape');await click(page,tape+'-record');await drag(page,tape+'-field',[.1,.2],[.8,.7]);await click(page,tape+'-record');expect((await model(page,tape)).points.length).toBeGreaterThan(5);await click(page,tape+'-reverse');expect((await model(page,tape)).reverse).toBe(true);
});
test('creative projects save, open, close and reload without losing editable state or autoplaying sound',async({page})=>{
  await ready(page);const id=await open(page,'wobble');await drag(page,id+'-field',[.15,.2],[.7,.7]);const cells=(await model(page,id)).cells;await page.locator('#stage').focus();await page.keyboard.press('Control+s');await edit(page,'dialog-filename','ink-test.piece.json');await click(page,'dialog-accept');await expect.poll(()=>page.evaluate(()=>bufferComputer.fs.stat('/Home/ink-test.piece.json')?.type)).toBe('file');await close(page,id);await page.evaluate(()=>bufferComputer.saveSession());await page.reload();await page.waitForFunction(()=>bufferComputer); await signIn(page);await page.evaluate(()=>bufferComputer.openPath('/Home/ink-test.piece.json'));expect(await page.evaluate(()=>bufferComputer.manager.active.data.cells)).toEqual(cells);expect(await page.evaluate(()=>bufferComputer.creative.audio.context)).toBeNull();
});
test('all 27 creative apps, Photo Booth and Playroom keep controls and painting consistent on a coarse narrow grid',async({page})=>{
  await ready(page);await page.setViewportSize({width:390,height:844});await page.evaluate(()=>bufferComputer.setSetting('characterSize',24));
  const apps=await page.evaluate(()=>bufferComputer.applications.filter(a=>a.creative||['playroom','photobooth'].includes(a.id)).map(a=>a.id));
  for(const app of apps){const id=await open(page,app);const result=await page.evaluate(id=>{const c=bufferComputer,w=c.manager.windows.find(w=>w.id===id);return{hasControls:c.ui.controls().some(r=>r.win===w),more:c.ui.regions.some(r=>r.id===id+'-more'),width:w.bounds.width,cols:c.screen.cols,body:w.data.canvas?.height};},id);expect(result.hasControls,app).toBe(true);expect(result.width,app).toBeLessThanOrEqual(result.cols);if(!['playroom','photobooth'].includes(app)){expect(result.more,app).toBe(true);expect(result.body,app).toBeGreaterThanOrEqual(1);}await close(page,id);}
  expect(await page.locator('canvas:not(.terminal-webgl),video,svg:not(.terminal-filter-definitions),iframe,button,select').count()).toBe(0);
});
