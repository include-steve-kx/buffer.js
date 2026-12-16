import {chromium} from '@playwright/test';
const browser=await chromium.launch({channel:'chrome'});
const page=await browser.newPage({viewport:{width:1440,height:960}});
const shot=async(name,fn)=>{await page.evaluate(fn);await page.waitForTimeout(60);await page.evaluate(()=>bufferDesktop.render());await page.screenshot({path:'.impeccable/review/expanded-'+name+'.png'});};
try {
 await page.goto('http://127.0.0.1:5180/');await page.waitForFunction(()=>bufferDesktop);await page.mouse.move(550,420);
 await shot('desktop',()=>{bufferDesktop.state.paused=true;});
 await shot('3d',()=>{bufferDesktop.setEffect('torus3d');bufferDesktop.state.paused=true;});
 await shot('4d',()=>{bufferDesktop.setEffect('tesseract3d');bufferDesktop.state.paused=true;});
 await shot('display',()=>{bufferDesktop.openWindow('display');});
 await shot('machines',()=>{bufferDesktop.windows.clear();bufferDesktop.openWindow('machines');});
 await shot('assets',()=>{const d=bufferDesktop;d.setTheme('orchid');d.setMode('effects');d.state.paused=true;d.openWindow('sprites');});
 await page.setViewportSize({width:390,height:844});
 await shot('mobile',()=>{const d=bufferDesktop;d.windows.clear();d.setTheme('blue');d.setEffect('cube3d');d.state.paused=true;d.viewport.home();d.viewport.setZoom(1);d.setCharacterSize(16);});
 await shot('coarse-mobile',()=>{const d=bufferDesktop;d.state.inspector=false;d.setCharacterSize(24);});
 await page.setViewportSize({width:1440,height:960});
 await shot('clock',()=>{const d=bufferDesktop;d.windows.clear();d.setTheme('phosphor');d.loadMachine('wire-clock');d.state.paused=true;});
}finally{await browser.close();}
