import {chromium, webkit} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
await mkdir('.impeccable/review',{recursive:true});
const url=process.env.LAB_URL??'http://127.0.0.1:5180';
const click=async(p,id)=>{
  const r=await p.evaluate(id=>{const d=window.bufferDesktop;d.render();const r=d.ui.regions.find(r=>r.id===id);if(!r)throw Error('Missing '+id);return d.screen.client(r.x+Math.min(r.width/2,3),r.y+.5);},id);
  await p.mouse.click(r.x,r.y);await p.waitForTimeout(60);
};
const menu=async(p,label,hover=false)=>{
 const r=await p.evaluate(label=>{const d=bufferDesktop;d.render();const r=[...d.ui.regions].reverse().find(r=>r.id.startsWith('menu-')&&r.label.replace(/^[*\s]+/g,'')===label);if(!r)throw Error('Missing '+label);return d.screen.client(r.x+3,r.y+.5);},label);
 if(hover)await p.mouse.move(r.x,r.y);else await p.mouse.click(r.x,r.y);
 await p.waitForTimeout(60);
};
const shot=async(p,name)=>{await p.evaluate(()=>bufferDesktop.render());await p.screenshot({path:'.impeccable/review/shared-'+name+'.png'});};
const browser=await chromium.launch({channel:'chrome'});
try {
 const p=await browser.newPage({viewport:{width:1440,height:960}});
 p.on('pageerror',e=>{throw e;});
 await p.goto(url);await p.waitForFunction(()=>window.bufferDesktop);
 await p.evaluate(()=>{bufferDesktop.state.paused=true;});
 await p.mouse.move(550,400);await shot(p,'desktop');
 await p.evaluate(()=>{bufferDesktop.ui.focus='effect-speed';bufferDesktop.render();});await shot(p,'focus-effects');
 await p.evaluate(()=>{bufferDesktop.ui.focus=null;});
 await p.mouse.click(500,400,{button:'right'});await menu(p,'Experiments',true);await menu(p,'Dynamic effects',true);await shot(p,'menus');await p.keyboard.press('Escape');
 await p.evaluate(()=>{const d=bufferDesktop;d.setMode('automata');d.state.paused=true;d.setTheme('phosphor');d.viewport.setZoom(1.3);d.render();});
 await p.mouse.move(820,640);await shot(p,'automata');
 await p.evaluate(()=>{bufferDesktop.ui.focus='step-rate';bufferDesktop.render();});await shot(p,'focus-automata');
 await p.evaluate(()=>{bufferDesktop.ui.focus=null;});
 await p.evaluate(()=>{const d=bufferDesktop;d.setMode('effects');d.setTheme('orchid');d.openWindow('sprites');d.render();});await p.mouse.move(740,540);await shot(p,'sprites');
 await p.evaluate(()=>{bufferDesktop.windows.delete('sprites');bufferDesktop.openWindow('layers');});await p.mouse.move(740,540);await shot(p,'layers');
 await p.setViewportSize({width:1024,height:768});await p.evaluate(()=>{bufferDesktop.windows.clear();bufferDesktop.viewport.measure();bufferDesktop.render();});await shot(p,'tablet');
 await p.setViewportSize({width:390,height:844});await p.evaluate(()=>{const d=bufferDesktop;d.setTheme('blue');d.viewport.measure();d.render();});await p.mouse.move(60,700);await shot(p,'mobile');await click(p,'panel-toggle');await shot(p,'mobile-grid');
}finally{await browser.close();}
const engine=await webkit.launch();
try {
 const p=await engine.newPage({viewport:{width:1440,height:960}});await p.goto(url);await p.waitForFunction(()=>window.bufferDesktop);await p.evaluate(()=>{bufferDesktop.state.paused=true;});await p.mouse.move(550,400);await shot(p,'webkit');
}finally{await engine.close();}
