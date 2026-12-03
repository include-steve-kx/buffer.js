import { signIn } from "./computer-session.js";
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
const output = '.impeccable/review';await mkdir(output,{recursive:true});
const browser=await chromium.launch({channel:'chrome'}),page=await browser.newPage({viewport:{width:1440,height:960}}),errors=[],records=[];page.on('pageerror',e=>errors.push(e.message));
const ready=async(route='/computer.html',size=16)=>{await page.goto('http://127.0.0.1:5180'+route);await page.waitForFunction(()=>window.bufferComputer); await signIn(page);await page.evaluate(async size=>{const c=bufferComputer;await c.setSetting('motion',false);await c.setSetting('idleEnabled',false);await c.setSetting('characterSize',size);for(const w of [...c.manager.windows])c.closeWindow(w,true);},size);};
const open=async(app,fixture=true)=>page.evaluate(async({app,fixture})=>{const c=bufferComputer,w=c.openApp(app,{}, {animate:false,bounds:{x:14,y:4,width:Math.min(c.screen.cols-16,100),height:Math.min(c.screen.rows-9,34)}});if(!fixture){c.render();return w.id;}
 const {writeCells,createCreative}=await import('/computer/creative/models.js'),{stepCreative,stepWires,stepLogic,scrubStep}=await import('/computer/creative/simulation.js'),d=w.data;
 if(app==='wobble'){writeCells(d.cells,8,6,' /\\      /\\\n/  \\____/  \\\n|  o    o  |\n \\   --   /\n  \\______/');writeCells(d.cells,16,15,'HELLO, CAT');}
 if(app==='feedback'){for(let i=0;i<4;i++)c.creative.pointer(w,'down',{x:.15+i*.16,y:.2+i*.1});for(let i=0;i<10;i++)stepCreative(app,d,.1);}
 if(app==='sand'){writeCells(d.walls,8,13,'LETTERS MAKE A SOLID FLOOR');for(let x=6;x<40;x++)d.cells[x+','+(2+x%5)]='CHARACTERS'[x%10];for(let i=0;i<8;i++)stepCreative(app,d,.1);}
 if(app==='postcards'){writeCells(d.cells,14,5,' .*.\n* @ *\n \'*\'');d.caption='A SIGNAL FROM THE LITTLE COMPUTER';d.step=4;}
 if(app==='logic'){d.b=1;stepLogic(d);}
 if(app==='wires'){for(let i=0;i<3;i++)stepWires(d);}
 if(app==='scrubber'){for(let i=0;i<5;i++)scrubStep(d);d.cursor=3;}
 if(app==='tape'){d.points=Array.from({length:160},(_,i)=>({x:.1+i/200,y:.5+Math.sin(i*.09)*.25,at:i/40,break:i===0}));d.duration=4;d.playhead=2.5;d.clock=2.5;}
 if(app==='pads'){d.phrase=[{pad:0,at:0},{pad:2,at:.3},{pad:5,at:.6},{pad:8,at:1}];d.lastPad=5;d.flash=2;}
 if(app==='gravity')d.objects.push({x:.65,y:.6,vx:-.2,vy:.2,art:'BOX'},{x:.5,y:.3,vx:.1,vy:.2,art:'(*)'});
 if(app==='photobooth'){c.photoCamera(w).demo();c.photoCamera(w).update(performance.now(),1);d.grid=true;}
 if(app==='terrarium'){for(let x=6;x<40;x+=3)writeCells(d.cells,x,10+x%5,'v+');}
 if(app==='orchestra'){d.notes['2,6']='A';d.notes['6,5']='G';d.notes['10,1']='D';d.step=4;}
 if(app==='treasure'){await c.fs.write('/Home/hello-treasure.txt','You found a small piece of the computer.\n');}
 d.clock??=0; if(app!=='photobooth'&&app!=='playroom') {if(!['tape','pads'].includes(app))d.clock=1.5;d.paused=true;}
 c.render();return w.id;},{app,fixture});
const capture=async(name)=>{await page.mouse.move(3,page.viewportSize().height-5);await page.waitForTimeout(45);await page.evaluate(()=>bufferComputer.render());const path=`${output}/${name}.png`;await page.screenshot({path,fullPage:true});const record=await page.evaluate(()=>({width:innerWidth,height:innerHeight,cols:bufferComputer.screen.cols,rows:bufferComputer.screen.rows,app:bufferComputer.manager.active?.app,text:bufferComputer.manager.active?.surface?.text(),native:document.querySelectorAll('canvas,video,svg,iframe,button,select').length}));records.push({name,path,...record});};
await ready();const apps=await page.evaluate(()=>bufferComputer.applications.filter(a=>a.creative).map(a=>a.id));
for(const app of apps){const id=await open(app);await capture('creative-'+app);await page.evaluate(id=>bufferComputer.closeWindow(bufferComputer.manager.windows.find(w=>w.id===id),true),id);}
for(const app of ['playroom','photobooth','launcher']){const id=await open(app);await capture('creative-'+app);if(app==='photobooth'){await page.evaluate(id=>{const c=bufferComputer,w=c.manager.windows.find(w=>w.id===id);w.data.grid=false;w.data.effect='twirl';c.render();},id);await capture('creative-photo-single');}await page.evaluate(id=>bufferComputer.closeWindow(bufferComputer.manager.windows.find(w=>w.id===id),true),id);}
const empty=await open('wobble',false);await page.evaluate(id=>{const c=bufferComputer,w=c.manager.windows.find(w=>w.id===id);c.creative.clear(w);c.render();},empty);await capture('creative-empty');await page.evaluate(id=>bufferComputer.closeWindow(bufferComputer.manager.windows.find(w=>w.id===id),true),empty);
const example=await open('living-notebook');await page.evaluate(id=>{const c=bufferComputer,w=c.manager.windows.find(w=>w.id===id);w.data.text='coffee = 4\npeople = 3\ntotal = coffee * people\nbad = missing + 1';c.render();},example);await capture('creative-notebook-error');await page.evaluate(id=>bufferComputer.closeWindow(bufferComputer.manager.windows.find(w=>w.id===id),true),example);
await ready();const cameraOff=await open('photobooth',false);await capture('creative-camera-off');
await page.evaluate(async id=>{const c=bufferComputer,original=navigator.mediaDevices.getUserMedia;navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError');};try{await c.photoCamera(c.manager.windows.find(w=>w.id===id)).start();}finally{navigator.mediaDevices.getUserMedia=original;}c.render();},cameraOff);await capture('creative-camera-denied');await page.evaluate(id=>bufferComputer.closeWindow(bufferComputer.manager.windows.find(w=>w.id===id),true),cameraOff);
const helpWin=await open('orchestra');const clickControl=async id=>{const p=await page.evaluate(id=>{const c=bufferComputer;c.render();const r=c.ui.regions.find(r=>r.id===id);return c.screen.client(r.x+1,r.y+.5);},id);await page.mouse.click(p.x,p.y);await page.waitForTimeout(30);};await clickControl(helpWin+'-more');await capture('creative-menu');const helpId=await page.evaluate(()=>bufferComputer.ui.controls().find(r=>r.label.trim()==='Help').id);await clickControl(helpId);await capture('creative-help');await page.keyboard.press('Escape');
await page.setViewportSize({width:574,height:807});await ready();await open('photobooth');await capture('creative-user-574');await ready();await open('playroom');await capture('creative-playroom-574');
for(const size of [16,24]){await page.setViewportSize({width:390,height:844});for(const app of ['playroom','photobooth','orchestra','adventure','cards','prompt-sketch']){await ready('/computer.html',size);await open(app);await capture(`creative-${app}-mobile-${size}`);}}
await page.setViewportSize({width:1024,height:768});await ready();await open('photobooth');await capture('creative-tablet');
await writeFile(output+'/creative-captures.json',JSON.stringify({errors,records},null,2));await browser.close();console.log(JSON.stringify({captures:records.length,errors,native:records.filter(r=>r.native)}));
