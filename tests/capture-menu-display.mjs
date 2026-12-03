import { signIn } from "./computer-session.js";
import {chromium} from '@playwright/test';
import {mkdir,writeFile,copyFile} from 'node:fs/promises';
import {displayDefaults} from '../src/display-model.js';
const folder='.impeccable/review',browser=await chromium.launch({channel:'chrome'}),records=[],errors=[];
let page;
await mkdir(folder,{recursive:true});
async function load(route='/computer.html',width=1440,height=960,size=16,dpr=1){
 await page?.close();page=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr});page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:5180'+route);await page.waitForFunction(()=>window.bufferComputer||window.bufferDesktop); await signIn(page);
 await page.evaluate(async({size,defaults})=>{const c=window.bufferComputer??window.bufferDesktop;if(window.bufferComputer){await c.setSetting('motion',false);await c.setSetting('idleEnabled',false);await c.setSetting('characterSize',size);for(const w of [...c.manager.windows])c.closeWindow(w,true);c.openApp('effects',{effect:'axes3d',paused:true,frozen:2},{animate:false});await c.setSetting('display',defaults);}else{c.state.paused=true;await c.setCharacterSize(size);c.setEffect('axes3d');c.state.paused=true;await c.setDisplayEffects(defaults);}await c.screen.display.ready;c.render();},{size,defaults:displayDefaults});
}
async function point(id){return page.evaluate(id=>{const c=window.bufferComputer??window.bufferDesktop;c.render();const r=c.ui.regions.find(r=>r.id===id);if(!r)throw Error('Missing '+id);return c.screen.client(r.x+Math.min(2,r.width/2),r.y+.5);},id);}
async function click(id){const p=await point(id);await page.mouse.click(p.x,p.y);}
async function hover(id){const p=await point(id);await page.mouse.move(p.x,p.y);}
async function label(value){const id=await page.evaluate(value=>{const c=window.bufferComputer??window.bufferDesktop;c.render();return c.ui.controls().find(r=>r.label.trim().replace(/^\* /,'')===value)?.id;},value);if(!id)throw Error('Missing '+value);await hover(id);}
async function effect(value){await page.evaluate(async value=>{const c=window.bufferComputer??window.bufferDesktop;await(c.setDisplayEffects?c.setDisplayEffects(value):c.setSetting('display',value));await c.screen.display.ready;c.render();},value);}
async function shot(name){await page.waitForTimeout(80);const path=folder+'/'+name+'.png';await page.screenshot({path,fullPage:true});records.push({name,path,...await page.evaluate(()=>{const c=window.bufferComputer??window.bufferDesktop;return{width:innerWidth,height:innerHeight,dpr:devicePixelRatio,settings:c.screen.display.settings,menus:c.menus.stack.map(m=>({parent:m.parent,selected:m.selected,labels:m.items.map(i=>i.label)})),text:c.buffer.text()};})});}
try{
 await load();await shot('menu-display-default');await click('bar-View');await label('Display effects');await label('LED texture');await label('Strength');await shot('menu-display-strength');
 // Switch root and enter a different submenu with real mouse input.
 await hover('bar-Computer');await label('Applications');await shot('menu-display-switched');
 await page.keyboard.press('Escape');await effect({ledStrength:.65,ledPitch:12,scanlines:false,vignette:false,fisheye:false});await page.mouse.move(1300,850);await shot('menu-rgb-strong');
 await effect({...displayDefaults});await page.mouse.click(1200,500,{button:'right'});await shot('menu-context');await page.keyboard.press('Escape');
 await click('bar-View');await label('Theme');await page.locator('#stage').focus();await page.keyboard.press('ArrowLeft');await page.keyboard.press('ArrowDown');await shot('menu-keyboard');await page.keyboard.press('Escape');
 await load('/',1440,960);await shot('menu-playground');await click('bar-View');await label('Display effects');await label('Scan lines');await label('Pitch (framebuffer px)');await shot('menu-playground-pitch');
 await load('/playroom.html',1440,960);await page.evaluate(()=>{const c=bufferComputer;for(const w of [...c.manager.windows])c.closeWindow(w,true);c.openApp('playroom',{}, {animate:false});c.render();});await shot('menu-playroom');
 await load('/computer.html',390,844,24);await click('bar-Computer');await hover('bar-more');await hover('menu-0-0');await shot('menu-mobile-24');
 await load('/computer.html',574,807);await click('bar-View');await label('Display effects');await shot('menu-user-574');
 await load('/computer.html',1024,768);await click('bar-View');await label('Character size');await shot('menu-tablet');
 await load('/playroom.html',1676,963,16,2);await shot('menu-user-1676');await click('bar-View');await label('Display effects');await label('Fisheye');await label('Strength');await shot('menu-user-1676-lens');
 await load('/playroom.html',576,808,16,2.4);await click('bar-View');await label('Display effects');await shot('menu-user-576');
 await copyFile(folder+'/menu-display-default.png',folder+'/desktop.png');await copyFile(folder+'/menu-mobile-24.png',folder+'/mobile.png');await copyFile(folder+'/menu-user-1676.png',folder+'/user-1676.png');
 await writeFile(folder+'/menu-display-captures.json',JSON.stringify({errors,records},null,2));console.log(JSON.stringify({captures:records.length,errors}));
}finally{await browser.close();}
