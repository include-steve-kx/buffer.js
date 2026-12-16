// Reproduce the README media from real, isolated app sessions.
// Requires the local development server, installed Chrome and ffmpeg on PATH.
import {chromium} from '@playwright/test';
import {mkdir,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {signIn} from '../tests/computer-session.js';

const base=new URL(process.env.BUFFER_MEDIA_URL??'http://127.0.0.1:5184/');
const output=resolve('public/media'),temporary=await mkdtemp(join(tmpdir(),'buffer-tour-'));
await mkdir(output,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[];
try {
  const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,recordVideo:{dir:temporary,size:{width:1440,height:900}}});
  const created=Date.now(),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('computer.html?renderer=webgl2',base).href);await page.waitForFunction(()=>window.bufferComputer);await signIn(page);
  await page.evaluate(async()=>{
    const c=bufferComputer;await c.setSetting('idleEnabled',false);await c.setSetting('motion',false);
    for(const w of [...c.manager.windows])c.closeWindow(w,true);
    await c.fs.write('/Projects/Hello.txt','Hello, character world.\n\nOpen a window. Make a sketch.\nRun a program. Save what you make.');
    c.openApp('files',{path:'/Projects'}, {animate:false,bounds:{x:3,y:5,width:49,height:25}});
    c.openApp('effects',{effect:'axes3d',paused:true,frozen:2.5}, {animate:false,bounds:{x:55,y:4,width:86,height:27}});
    c.openApp('notebook',{path:'/Projects/Hello.txt'}, {animate:false,bounds:{x:25,y:24,width:88,height:13}});
    c.render();await c.screen.rendererReady;
  });
  await page.waitForTimeout(300);await page.screenshot({path:join(output,'desktop.png')});
  const clipStart=(Date.now()-created)/1000;
  await page.evaluate(async()=>{const c=bufferComputer;await c.setSetting('motion',true);const w=c.manager.windows.find(w=>w.app==='effects');w.data.paused=false;delete w.data.frozen;c.render();});
  await page.waitForTimeout(3000);
  // Drag a real window using the same lens-aware pointer coordinates as users.
  const title=await page.evaluate(()=>{const c=bufferComputer,r=c.ui.regions.find(r=>r.win?.app==='notebook'&&r.dragWindow);return c.screen.client(r.x+r.width/2,r.y+.5);});
  await page.mouse.move(title.x,title.y);await page.mouse.down();await page.mouse.move(title.x+100,title.y-105,{steps:24});await page.mouse.up();
  await page.waitForTimeout(1800);
  await page.evaluate(()=>bufferComputer.activateApp('calculator'));await page.waitForTimeout(1800);
  await page.goto(base.href);await page.waitForFunction(()=>window.bufferDesktop);
  await page.evaluate(async()=>{const c=bufferDesktop;await c.screen.rendererReady;const globe=c.effects.find(e=>/globe/i.test(e.name));if(!globe)throw Error('Globe effect unavailable.');c.setEffect(globe.id);c.state.paused=false;c.render();});
  await page.waitForTimeout(3000);await page.screenshot({path:join(output,'globe.png')});
  await page.evaluate(()=>{
    const c=bufferDesktop;c.setMode('automata');c.setRule('life');c.automaton.clear();
    const gun=c.patterns.find(p=>p.id==='gun'),pulsar=c.patterns.find(p=>p.id==='pulsar');
    c.automaton.stamp(gun.cells,-35,-12);c.automaton.stamp(pulsar.cells,12,-7);
    for(let i=0;i<12;i++)c.automaton.stamp(c.patterns.find(p=>p.id==='glider').cells,-45+i*8,13);
    c.viewport.setZoom(1.4);c.state.paused=false;c.render();
  });
  await page.waitForTimeout(3000);await page.screenshot({path:join(output,'automata.png')});
  await page.waitForTimeout(2000);
  if(errors.length)throw Error(errors.join('\n'));
  const video=page.video();await context.close();
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-ss',clipStart.toFixed(3),'-i',await video.path(),'-an','-vf','fps=25','-c:v','libx264','-preset','medium','-crf','24','-pix_fmt','yuv420p','-movflags','+faststart',join(output,'tour.mp4')],{stdio:'inherit'});
  const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  const workingTreeModified=!!execFileSync('git',['status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim();
  await writeFile(join(output,'capture.json'),JSON.stringify({revision:head,workingTreeModified,viewport:{width:1440,height:900},dpr:1,renderer:'webgl2',font:'IBM Plex Mono Light',characterSize:16,display:'Unmodified defaults',fixtures:'Fresh browser storage; synthetic note and built-in effects/patterns',files:['desktop.png','globe.png','automata.png','tour.mp4']},null,2)+'\n');
  console.log('Wrote the README screenshots and tour to '+output);
} finally {await browser.close();await rm(temporary,{recursive:true,force:true});}
