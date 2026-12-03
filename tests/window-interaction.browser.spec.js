import { test, expect } from "@playwright/test";
import { signIn } from "./computer-session.js";

async function ready(page,route) {
  await page.goto(route); await page.waitForFunction(()=>window.bufferComputer||window.bufferDesktop); await signIn(page);
  await page.evaluate(async()=>{
    const c=window.bufferComputer??window.bufferDesktop;
    if(window.bufferComputer){await c.setSetting("motion",false);await c.setSetting("idleEnabled",false);for(const w of [...c.manager.windows])c.closeWindow(w,true);await c.setSetting("display",{enabled:false});}
    else{c.state.paused=true;c.state.inspector=false;c.windows.clear();await c.setDisplayEffects({enabled:false});}
    c.render();
  });
}
async function move(page,x,y) {
  const p=await page.evaluate(({x,y})=>(window.bufferComputer??window.bufferDesktop).screen.client(x,y),{x,y});
  await page.mouse.move(p.x,p.y); await page.evaluate(()=>new Promise(requestAnimationFrame));
  return p;
}
async function createWindow(page) {
  return page.evaluate(()=>{
    const c=window.bufferComputer??window.bufferDesktop;
    const w=window.bufferComputer?c.openApp("notebook",{text:"keep this document",dirty:true},{animate:false,bounds:{x:20,y:7,width:60,height:24}}):c.openWindow("display");
    if(!window.bufferComputer)Object.assign(w,{x:20,y:7,w:60,h:24});
    c.render();return w.id;
  });
}
async function reset(page,id,bounds={x:20,y:7,width:60,height:24}) {
  await page.evaluate(({id,bounds})=>{
    const c=window.bufferComputer??window.bufferDesktop,w=window.bufferComputer?c.manager.windows.find(w=>w.id===id):c.windows.get(id);
    if(window.bufferComputer){w.bounds={...bounds};w.maximized=false;w.transition=null;}
    else Object.assign(w,{x:bounds.x,y:bounds.y,w:bounds.width,h:bounds.height,resized:true});
    c.render();
  },{id,bounds});
}
async function boundsOf(page,id) {
  return page.evaluate(id=>{const c=window.bufferComputer??window.bufferDesktop,w=window.bufferComputer?c.manager.windows.find(w=>w.id===id):c.windows.get(id);return window.bufferComputer?w.bounds:{x:w.x,y:w.y,width:w.w,height:w.h};},id);
}
test.beforeEach(({page})=>{page.errors=[];page.on("pageerror",e=>page.errors.push(e.message));});
test.afterEach(({page})=>expect(page.errors).toEqual([]));

test("covered and inactive windows never acquire hover highlights while foreground controls still work",async({page})=>{
  for(const route of ["/computer.html","/"]){
    await ready(page,route);
    const f=await page.evaluate(()=>{
      const c=window.bufferComputer??window.bufferDesktop;
      const back=window.bufferComputer?c.openApp("files",{path:"/Examples"},{animate:false,bounds:{x:10,y:5,width:65,height:27}}):c.openWindow("display");
      if(!window.bufferComputer)Object.assign(back,{x:10,y:5,w:65,h:27});
      c.render();const r=c.ui.regions.find(r=>window.bufferComputer?r.id.startsWith(back.id+"-file-"):r.id==="font-family");if(!r)throw Error("Missing background control");
      const front=window.bufferComputer?c.openApp("notebook",{text:"front"},{animate:false,bounds:{x:r.x+20,y:5,width:60,height:27}}):c.openWindow("layers");
      if(!window.bufferComputer)Object.assign(front,{x:r.x+20,y:5,w:60,h:27});
      c.render();return {back:back.id,front:front.id,x:r.x,y:r.y};
    });
    const color=()=>page.evaluate(f=>{const c=window.bufferComputer??window.bufferDesktop,w=window.bufferComputer&&c.manager.windows.find(w=>w.id===f.back);return {bg:w?w.surface.get(f.x-w.bounds.x,f.y-w.bounds.y).backgroundColor:c.buffer.get(f.x,f.y).backgroundColor,panel:c.ui.theme.panel};},f);
    await move(page,f.x+23.5,f.y+.5);expect((await color()).bg).toBe((await color()).panel);
    await move(page,f.x+2.5,f.y+.5);expect((await color()).bg).toBe((await color()).panel);
    const title=await page.evaluate(f=>{const c=window.bufferComputer??window.bufferDesktop,r=c.ui.regions.find(r=>r.id===(window.bufferComputer?f.back+"-title":"window-"+f.back));return c.screen.client(r.x+14.5,r.y+.5);},f);
    await page.mouse.click(title.x,title.y); await move(page,f.x+2.5,f.y+.5);
    await expect.poll(async()=> (await color()).bg).toBe(await page.evaluate(()=>(window.bufferComputer??window.bufferDesktop).ui.theme.selected));
  }
});

test("all window edges and corners resize on both pages with the matching captured cursor",async({page})=>{
  const cases=[
    ["n",50,7.05,"resize-y",[20,9,60,22]],["ne",79.5,7.5,"resize-nesw",[20,9,63,22]],
    ["e",79.5,19,"resize-x",[20,7,63,24]],["se",79.5,30.5,"resize-nwse",[20,7,63,26]],
    ["s",50,30.95,"resize-y",[20,7,60,26]],["sw",20.5,30.5,"resize-nesw",[23,7,57,26]],
    ["w",20.5,19,"resize-x",[23,7,57,24]],["nw",20.5,7.5,"resize-nwse",[23,9,57,22]],
  ];
  for(const route of ["/computer.html","/"]){
    await ready(page,route);const id=await createWindow(page);
    for(const [direction,x,y,cursor,expected] of cases){
      await reset(page,id);const start=await move(page,x,y);
      await expect.poll(()=>page.evaluate(()=>(window.bufferComputer??window.bufferDesktop).cursor.state),{message:route+" "+direction}).toBe(cursor);
      expect(await page.locator(".desktop-cursor").evaluate(e=>e.naturalWidth)).toBe(16);
      await page.mouse.down();await page.mouse.move(start.x+3*9.6,start.y+2*21,{steps:3});
      await expect.poll(async()=>Object.values(await boundsOf(page,id))).toEqual(expected);
      expect(await page.evaluate(()=>(window.bufferComputer??window.bufferDesktop).cursor.state)).toBe(cursor);
      await page.mouse.up();
    }
    if(route==="/computer.html")expect(await page.evaluate(id=>bufferComputer.manager.windows.find(w=>w.id===id).data.text,id)).toBe("keep this document");
    await page.screenshot({path:`.impeccable/review/window-resize-${route==="/"?"playground":"computer"}.png`});
  }
});

test("resize limits preserve opposite edges, cancelled captures stop and title buttons retain their targets",async({page})=>{
  for(const route of ["/computer.html","/"]){
    await ready(page,route);const id=await createWindow(page);const start=await move(page,20.5,7.5);
    await page.mouse.down();await page.mouse.move(start.x+900,start.y+600);await page.mouse.up();
    expect(await boundsOf(page,id)).toEqual({x:55,y:21,width:25,height:10});
    await reset(page,id);const edge=await move(page,79.5,19);await page.mouse.down();
    // Flush pending capture before testing an actual lostpointercapture event.
    await page.mouse.move(edge.x+1,edge.y);
    await page.locator("#stage").evaluate(stage=>{for(let id=1;id<10;id++)if(stage.hasPointerCapture(id))stage.releasePointerCapture(id);});
    const cancelled=await boundsOf(page,id);await page.mouse.move(1200,700);await page.mouse.up();expect(await boundsOf(page,id)).toEqual(cancelled);
    const title=await page.evaluate(id=>{const c=window.bufferComputer??window.bufferDesktop,r=c.ui.regions.find(r=>r.id===(window.bufferComputer?id+"-title":"window-"+id));return c.screen.client(r.x+r.width/2,r.y+.5);},id);
    await page.mouse.move(title.x,title.y);await expect.poll(()=>page.evaluate(()=>(window.bufferComputer??window.bufferDesktop).cursor.state)).toBe("grab");
    await page.mouse.down();await page.mouse.move(title.x+3*9.6,title.y+2*21);await page.mouse.up();
    expect(await page.evaluate(id=>{const c=window.bufferComputer??window.bufferDesktop;c.render();const r=c.ui.regions.find(r=>r.id===(window.bufferComputer?id+"-surface":"surface-"+id));return {x:r.x,y:r.y};},id)).toEqual({x:23,y:9});
    const close=await page.evaluate(id=>{const c=window.bufferComputer??window.bufferDesktop,r=c.ui.regions.find(r=>r.id===(window.bufferComputer?id+"-close":"close-"+id));return c.screen.client(r.x+r.width/2,r.y+.5);},id);
    await page.mouse.move(close.x,close.y);await expect.poll(()=>page.evaluate(()=>(window.bufferComputer??window.bufferDesktop).cursor.state)).toBe("link");
    await page.mouse.click(close.x,close.y);
    if(route==="/computer.html")expect(await page.evaluate(()=>bufferComputer.dialog?.saveClose?.id)).toBe(id);
    else expect(await page.evaluate(id=>bufferDesktop.windows.has(id),id)).toBe(false);
  }
});

test("subcell resize strips update immediately and remain aligned through the lens",async({page})=>{
  await ready(page,"/computer.html");const id=await createWindow(page);
  await move(page,50,7.5);await expect.poll(()=>page.evaluate(()=>bufferComputer.cursor.state)).toBe("grab");
  await move(page,50,7.05);await expect.poll(()=>page.evaluate(()=>bufferComputer.cursor.state)).toBe("resize-y");
  await move(page,50,7.5);await expect.poll(()=>page.evaluate(()=>bufferComputer.cursor.state)).toBe("grab");
  await page.evaluate(async()=>{const c=bufferComputer;await c.setSetting("display",{enabled:true,fisheye:true,bloom:true});await c.screen.display.ready;c.render();});
  await move(page,79.5,19);await expect.poll(()=>page.evaluate(()=>bufferComputer.cursor.state)).toBe("resize-x");
  await page.mouse.down();const target=await page.evaluate(()=>bufferComputer.screen.client(84.5,19));await page.mouse.move(target.x,target.y);await page.mouse.up();
  expect(await boundsOf(page,id)).toEqual({x:20,y:7,width:65,height:24});
});

test("additional pointers cannot steal resize and blur or font reflow cancels it cleanly",async({page})=>{
  for(const route of ["/computer.html","/"]){
    await ready(page,route);const id=await createWindow(page);const start=await move(page,79.5,19);
    await page.mouse.down();
    await page.locator("#stage").evaluate(stage=>stage.dispatchEvent(new PointerEvent("pointerdown",{pointerId:99,pointerType:"touch",clientX:300,clientY:300,button:0,buttons:1,bubbles:true})));
    await page.mouse.move(start.x+2*9.6,start.y);await expect.poll(async()=>(await boundsOf(page,id)).width).toBe(62);
    await page.evaluate(()=>window.dispatchEvent(new Event("blur")));
    const before=await boundsOf(page,id);await page.mouse.move(1100,700);await page.mouse.up();expect(await boundsOf(page,id)).toEqual(before);
    await reset(page,id);const edge=await move(page,79.5,19);await page.mouse.down();await page.mouse.move(edge.x+1,edge.y);
    await page.evaluate(async()=>{const c=window.bufferComputer??window.bufferDesktop;if(window.bufferComputer)await c.setSetting("characterSize",20);else await c.setCharacterSize(20);c.render();});
    const reflow=await boundsOf(page,id);await page.mouse.move(1100,700);await page.mouse.up();expect(await boundsOf(page,id)).toEqual(reflow);
  }
});

test("keyboard navigation activates a visible background window before highlighting its control",async({page})=>{
  for(const route of ["/computer.html","/"]){
    await ready(page,route);
    const target=await page.evaluate(()=>{
      const c=window.bufferComputer??window.bufferDesktop;
      const back=window.bufferComputer?c.openApp("files",{path:"/Examples"},{animate:false,bounds:{x:10,y:5,width:65,height:27}}):c.openWindow("display");
      if(!window.bufferComputer)Object.assign(back,{x:10,y:5,w:65,h:27});
      const front=window.bufferComputer?c.openApp("notebook",{text:"front"},{animate:false,bounds:{x:40,y:7,width:60,height:27}}):c.openWindow("layers");
      if(!window.bufferComputer)Object.assign(front,{x:40,y:7,w:60,h:27});
      c.render();const controls=c.ui.controls(),index=controls.findIndex(r=>window.bufferComputer?r.id.startsWith(back.id+"-file-"):r.id==="font-family");
      if(index<0)throw Error("Missing keyboard target");c.ui.focus=controls[(index+controls.length-1)%controls.length].id;
      return {win:back.id,id:controls[index].id};
    });
    await page.locator("#stage").focus();await page.keyboard.press("Tab");
    expect(await page.evaluate(()=>{const c=window.bufferComputer??window.bufferDesktop;c.render();return {focus:c.ui.focus,win:window.bufferComputer?c.manager.active.id:[...c.windows.values()].sort((a,b)=>a.z-b.z).at(-1).id};})).toEqual({focus:target.id,win:target.win});
  }
});
