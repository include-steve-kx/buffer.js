import { signIn } from "./computer-session.js";
import { test, expect } from '@playwright/test';

const app = () => window.bufferComputer ?? window.bufferDesktop;
const ready = async (page, route='/computer.html', fisheye=false) => {
  await page.goto(route); await page.waitForFunction(()=>window.bufferComputer||window.bufferDesktop); await signIn(page);
  await page.evaluate(async fisheye=>{const c=window.bufferComputer??window.bufferDesktop;if(window.bufferComputer){await c.setSetting('motion',false);await c.setSetting('idleEnabled',false);await c.setSetting('display',{fisheye});}else{c.state.paused=true;await c.setDisplayEffects({fisheye});}c.render();},fisheye);
};
const regionPoint=(page,id)=>page.evaluate(async id=>{const c=window.bufferComputer??window.bufferDesktop;await new Promise(requestAnimationFrame);await c.screen.display.ready;await new Promise(requestAnimationFrame);c.render();const r=c.ui.regions.find(r=>r.id===id);if(!r)throw Error('Missing '+id);return c.screen.client(r.x+Math.min(2,r.width/2),r.y+.5);},id);
const click=async(page,id)=>{const p=await regionPoint(page,id);await page.mouse.click(p.x,p.y);};
const hover=async(page,id)=>{const p=await regionPoint(page,id);await page.mouse.move(p.x,p.y);};
const hoverItem=async(page,label)=>{const id=await page.evaluate(label=>{const c=window.bufferComputer??window.bufferDesktop;c.render();return c.ui.regions.find(r=>r.id.startsWith('menu-0-')&&r.label.trim().replace(/^\*\s*/,'')===label)?.id;},label);if(!id)throw Error('Missing menu '+label);await hover(page,id);};
const stack=page=>page.evaluate(()=>(window.bufferComputer??window.bufferDesktop).menus.stack.map(m=>({parent:m.parent,selected:m.selected,labels:m.items.map(i=>i.label)})));
test.beforeEach(({page})=>{page.errors=[];page.on('pageerror',e=>page.errors.push(e.message));});
test.afterEach(({page})=>expect(page.errors).toEqual([]));

test('rapid top-menu switching and entering a new submenu before a frame never uses old item regions',async({page})=>{
 for(const route of ['/computer.html','/playroom.html','/'])for(const fisheye of [false,true]){
  await ready(page,route,fisheye);await click(page,route==='/'?'bar-File':'bar-Computer');
  const result=await page.evaluate(route=>{const c=window.bufferComputer??window.bufferDesktop,s=document.querySelector('#stage'),r=c.ui.regions.find(r=>r.id===(route==='/'?'bar-Experiments':'bar-View'));
   const send=(type,p)=>s.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1,pointerType:'mouse',button:0,clientX:p.x,clientY:p.y}));
   // Both events precede the next animation frame. The previous root has a
   // command at index0; View has a submenu at the same index and reused ID.
   send('pointermove',c.screen.client(r.x+1.5,.5));send('pointermove',c.screen.client(r.x+1.5,2.5));
   const m=c.menus.stack;return {depth:m.length,root:m[0]?.items[0]?.label,child:m[1]?.items[0]?.label,selected:m[0]?.selected};
  },route);
  expect(result,`${route} lens=${fisheye}`).toMatchObject({depth:2,root:route==='/'?'Dynamic effects':'Theme',selected:0});expect(result.child).toBeTruthy();
 }
});

test('hover replaces descendants, closes them on leaf/separator/disabled items, and reopens after leaving',async({page})=>{
 for(const route of ['/computer.html','/playroom.html','/']){
  await ready(page,route,true);await click(page,'bar-View');
  const branches=route==='/'?[['Character size','10 px'],['Font','IBM Plex Mono'],['Font weight','Thin (100)'],['Display effects','Display effects enabled']]:[['Theme','Blue / white'],['Font','IBM Plex Mono'],['Character size','10 px'],['Font weight','Thin (100)']];
  for(const [label,child] of branches){await hoverItem(page,label);await expect.poll(async()=>(await stack(page)).length).toBe(2);await expect.poll(async()=>(await stack(page))[1]?.labels[0]).toBe(child);}
  await hoverItem(page,branches[0][0]);await expect.poll(async()=>(await stack(page))[1]?.labels[0]).toBe(branches[0][1]);
  // Test the common menu core through an ordinary popup, including rows with
  // no actionable region. No menu actions are invoked by hovering them.
  await page.evaluate(()=>{const c=window.bufferComputer??window.bufferDesktop;c.menus.open([{label:'Branch',children:[{label:'Child'}]},{separator:true},{label:'Disabled',disabled:true,children:[{label:'Forbidden'}]},{label:'Command'}],5,5);c.render();});
  await hover(page,'menu-0-0');expect((await stack(page)).length).toBe(2);
  for(const index of [1,2,3]){const p=await page.evaluate(index=>{const c=window.bufferComputer??window.bufferDesktop,m=c.menus.stack[0];return c.screen.client(m.x+2,m.y+1+(index-m.offset)*m.pitch+.5);},index);await page.mouse.move(p.x,p.y);await expect.poll(async()=>(await stack(page)).length).toBe(1);await hover(page,'menu-0-0');await expect.poll(async()=>(await stack(page)).length).toBe(2);}
  await page.mouse.move(0,0);await hover(page,'menu-0-0');expect((await stack(page)).length).toBe(2);
 }
});

test('clicking a new branch before paint uses its live action; old callbacks cannot launch a different app',async({page})=>{
 for(const route of ['/computer.html','/playroom.html','/']){
  await ready(page,route,true);await click(page,route==='/'?'bar-File':'bar-Computer');
  const result=await page.evaluate(route=>{const c=window.bufferComputer??window.bufferDesktop,s=document.querySelector('#stage'),r=c.ui.regions.find(r=>r.id===(route==='/'?'bar-Experiments':'bar-View')),before=window.bufferComputer?.manager.windows.length;
   const send=(type,p)=>s.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1,pointerType:'mouse',button:0,clientX:p.x,clientY:p.y}));
   send('pointermove',c.screen.client(r.x+1.5,.5));const p=c.screen.client(r.x+1.5,2.5);send('pointermove',p);send('pointerdown',p);send('pointerup',p);
   return {depth:c.menus.stack.length,root:c.menus.stack[0]?.items[0]?.label,before,after:window.bufferComputer?.manager.windows.length};
  },route);
  expect(result.depth).toBe(2);expect(result.root).toBe(route==='/'?'Dynamic effects':'Theme');expect(result.after).toBe(result.before);
 }
});

test('keyboard owns selection until movement; touch opens only the tapped branch; blur and margins dismiss menus',async({page})=>{
 for(const route of ['/computer.html','/playroom.html','/']){
  await ready(page,route,true);await page.mouse.move(1200,800);await page.evaluate(()=>{const c=window.bufferComputer??window.bufferDesktop;window.menuFixtureCalls=0;c.menus.open([{label:'Branch',children:[{label:'Leaf',action:()=>window.menuFixtureCalls++}]},{label:'Other'}],8,5);c.render();});
  await hover(page,'menu-0-0');await expect.poll(async()=>(await stack(page)).length).toBe(2);await page.locator('#stage').focus();await page.keyboard.press('ArrowLeft');await page.evaluate(()=>new Promise(requestAnimationFrame));expect((await stack(page)).length).toBe(1);await page.keyboard.press('ArrowDown');await page.evaluate(()=>new Promise(requestAnimationFrame));expect((await stack(page))[0].selected).toBe(1);
  await page.evaluate(()=>{const c=window.bufferComputer??window.bufferDesktop,s=document.querySelector('#stage');const tap=index=>{const m=c.menus.stack.at(-1),p=c.screen.client(m.x+2,m.y+1+(index-m.offset)*m.pitch+.5);for(const type of ['pointerdown','pointerup'])s.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:7,pointerType:'touch',button:0,clientX:p.x,clientY:p.y}));};tap(0);c.render();});expect((await stack(page)).length).toBe(2);
  await page.evaluate(()=>{const c=window.bufferComputer??window.bufferDesktop,s=document.querySelector('#stage'),m=c.menus.stack.at(-1),p=c.screen.client(m.x+2,m.y+1.5);for(const type of ['pointerdown','pointerup'])s.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:7,pointerType:'touch',button:0,clientX:p.x,clientY:p.y}));c.render();});expect(await page.evaluate(()=>window.menuFixtureCalls)).toBe(1);expect((await stack(page)).length).toBe(0);
  await click(page,'bar-View');await page.evaluate(()=>window.dispatchEvent(new Event('blur')));expect((await stack(page)).length).toBe(0);
  await click(page,'bar-View');await page.mouse.click(0,0);expect((await stack(page)).length).toBe(0);
 }
});

test('overflow bar, left-opening cascades, parent scrolling and resizing keep menu ownership and bounds',async({page})=>{
 for(const route of ['/computer.html','/playroom.html','/']){
  await ready(page,route,true);await page.setViewportSize({width:390,height:844});await page.evaluate(async()=>{const c=window.bufferComputer??window.bufferDesktop;await(c.setCharacterSize?c.setCharacterSize(24):c.setSetting('characterSize',24));c.render();});const root=await page.evaluate(route=>{const c=window.bufferComputer??window.bufferDesktop;return c.ui.regions.some(r=>r.id===(route==='/'?'bar-File':'bar-Computer'))?(route==='/'?'bar-File':'bar-Computer'):'bar-more';},route);await click(page,root);await hover(page,'bar-more');await expect.poll(async()=>(await stack(page))[0]?.parent).toBe('bar-more');await hover(page,'menu-0-0');await expect.poll(async()=>(await stack(page)).length).toBe(1);await click(page,'menu-0-0');await expect.poll(async()=>(await stack(page)).length).toBe(2);await click(page,'menu-back-1');await expect.poll(async()=>(await stack(page)).length).toBe(1);await click(page,'menu-0-0');await expect.poll(async()=>(await stack(page)).length).toBe(2);
  await page.setViewportSize({width:574,height:807});await page.evaluate(()=>new Promise(requestAnimationFrame));const bounds=await page.evaluate(()=>{const c=window.bufferComputer??window.bufferDesktop;c.render();return c.menus.stack.map(m=>({x:m.x,y:m.y,right:m.x+m.width,bottom:m.y+m.height,cols:c.screen.cols,rows:c.screen.rows}));});for(const m of bounds){expect(m.x).toBeGreaterThanOrEqual(0);expect(m.y).toBeGreaterThanOrEqual(1);expect(m.right).toBeLessThanOrEqual(m.cols);expect(m.bottom).toBeLessThanOrEqual(m.rows);}
  await page.setViewportSize({width:1440,height:960});await page.evaluate(()=>new Promise(requestAnimationFrame));
  await page.evaluate(()=>{const c=window.bufferComputer??window.bufferDesktop;c.menus.open([{label:'Parent',children:Array.from({length:50},(_,i)=>({label:'Child '+i}))},{label:'Second'}],1,2);c.render();});await hover(page,'menu-0-0');await expect.poll(async()=>(await stack(page)).length).toBe(2);
  const p=await page.evaluate(()=>{const c=window.bufferComputer??window.bufferDesktop,m=c.menus.stack[0];return c.screen.client(m.x+2,m.y+1.5);});await page.mouse.move(p.x,p.y);await page.mouse.wheel(0,100);await expect.poll(async()=>(await stack(page)).length).toBe(1);expect((await stack(page))[0].selected).toBe(1);
  await page.setViewportSize({width:1440,height:960});
 }
});
