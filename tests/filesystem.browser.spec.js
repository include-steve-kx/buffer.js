import {test,expect} from '@playwright/test';
import {signIn} from './computer-session.js';
const ready=async page=>{page.errors=[];page.on('pageerror',e=>page.errors.push(e.message));await page.goto('/computer.html');await page.waitForFunction(()=>window.bufferComputer);await signIn(page);await page.evaluate(async()=>{const c=bufferComputer;await c.setSetting('motion',false);await c.setSetting('idleEnabled',false);await c.setSetting('display',{...c.settings.display,enabled:false});});};
const click=async(page,id)=>{await expect.poll(()=>page.evaluate(id=>{bufferComputer.render();const r=bufferComputer.ui.regions.find(r=>r.id===id);return !!r&&!r.disabled;},id),{message:'Control should be ready: '+id}).toBe(true);const p=await page.evaluate(id=>{const c=bufferComputer;c.render();const r=c.ui.regions.find(r=>r.id===id);return c.screen.client(r.x+Math.min(1.5,r.width/2),r.y+.5);},id);await page.mouse.click(p.x,p.y);};
const fill=async(page,id,value)=>{await click(page,id);await page.locator('textarea').fill(value);};
const open=async(page,app,data={})=>page.evaluate(({app,data})=>{const w=bufferComputer.openApp(app,data,{animate:false});bufferComputer.render();return w.id;},{app,data});
const action=async(page,win,label)=>{await click(page,win+'-actions');const id=await page.evaluate(label=>{const c=bufferComputer;c.render();return [...c.ui.regions].reverse().find(r=>r.id.startsWith('menu-')&&r.label.trim()===label)?.id;},label);expect(id).toBeTruthy();await click(page,id);};
const select=async(page,win,name)=>{const id=await page.evaluate(({win,name})=>{bufferComputer.render();return bufferComputer.ui.regions.find(r=>r.fileWin?.id===win&&r.fileEntry?.name===name)?.id;},{win,name});expect(id).toBeTruthy();await click(page,id);};
const text=page=>page.evaluate(()=>{bufferComputer.render();return bufferComputer.buffer.text();});
test.afterEach(async({page})=>{expect(page.errors??[]).toEqual([]);expect(await page.evaluate(()=>bufferComputer.fs.lastObserverError?.message)).toBeUndefined();});

test('save anywhere, create a folder, name a file and retain it after reload',async({page})=>{
 await ready(page);const id=await open(page,'notebook',{path:'/Home/Untitled.txt',text:'A named document',dirty:true});
 await click(page,id+'-save');await expect.poll(()=>page.evaluate(()=>bufferComputer.dialog?.kind)).toBe('file-picker');
 await fill(page,'dialog-location','/Projects');await page.keyboard.press('Enter');
 await click(page,'dialog-new-folder');await fill(page,'dialog-folder-name','Reports');await page.keyboard.press('Enter');
 await expect.poll(()=>page.evaluate(()=>bufferComputer.dialog?.folder)).toBe('/Projects/Reports');
 await fill(page,'dialog-filename','First report');await click(page,'dialog-accept');
 await expect.poll(()=>page.evaluate(()=>bufferComputer.fs.stat('/Projects/Reports/First report.txt')?.content)).toBe('A named document');
 expect(await page.evaluate(()=>({dialog:bufferComputer.dialog,path:bufferComputer.manager.active.data.path,dirty:bufferComputer.manager.active.data.dirty}))).toEqual({dialog:null,path:'/Projects/Reports/First report.txt',dirty:false});
 await page.evaluate(()=>bufferComputer.saveSession());await page.reload();await page.waitForFunction(()=>window.bufferComputer);await signIn(page);
 expect(await page.evaluate(()=>bufferComputer.fs.read('/Projects/Reports/First report.txt'))).toBe('A named document');
});
test('save conflicts keep both or replace with a recoverable backup',async({page})=>{
 await ready(page);await page.evaluate(async()=>{await bufferComputer.fs.write('/Home/existing.txt','original');});
 const id=await open(page,'notebook',{path:'/Home/new.txt',text:'replacement',dirty:true});
 await click(page,id+'-save');await fill(page,'dialog-filename','existing.txt');await click(page,'dialog-accept');
 expect(await text(page)).toContain('Keep both');await click(page,'dialog-keep-both');
 await expect.poll(()=>page.evaluate(()=>bufferComputer.manager.active.data.path)).toBe('/Home/existing 2.txt');
 await click(page,id+'-save-as');await fill(page,'dialog-filename','existing.txt');await click(page,'dialog-accept');await click(page,'dialog-replace');
 await expect.poll(()=>page.evaluate(()=>bufferComputer.fs.read('/Home/existing.txt'))).toBe('replacement');
 expect(await page.evaluate(()=>{const f=bufferComputer.fs;return f.list(f.trashPath).map(e=>({name:e.name,text:f.read(e.path)}));})).toEqual([{name:'existing.txt',text:'original'}]);
});
test('cancel while saving a closing document preserves its window and edits',async({page})=>{
 await ready(page);const id=await open(page,'notebook',{path:'/Home/unsaved.txt',text:'Keep my work',dirty:true});
 await click(page,id+'-close');await click(page,'dialog-save');await click(page,'dialog-cancel');
 await expect.poll(()=>page.evaluate(()=>bufferComputer.dialog?.title)).toBe('Save changes?');await click(page,'dialog-cancel');
 expect(await page.evaluate(id=>{const w=bufferComputer.manager.windows.find(w=>w.id===id);return {text:w.data.text,dirty:w.data.dirty,file:bufferComputer.fs.stat(w.data.path)};},id)).toEqual({text:'Keep my work',dirty:true,file:undefined});
});
test('file clipboard, duplicate, information, Trash, restore and undo use the shared grid',async({page})=>{
 await ready(page);await page.evaluate(async()=>{const f=bufferComputer.fs;await f.mkdir('/Home/Box');await f.write('/Home/a.txt','A');await f.write('/Home/b.txt','B');});
 const id=await open(page,'files',{path:'/Home'});await select(page,id,'a.txt');await page.keyboard.press('Control+c');
 await action(page,id,'Paste');await click(page,'dialog-keep-both');await expect.poll(()=>page.evaluate(()=>bufferComputer.fs.stat('/Home/a 2.txt')?.content)).toBe('A');
 await select(page,id,'a.txt');await action(page,id,'Cut');await page.evaluate(id=>bufferComputer.files.navigate(bufferComputer.manager.windows.find(w=>w.id===id),'/Home/Box'),id);
 await page.keyboard.press('Control+v');await expect.poll(()=>page.evaluate(()=>bufferComputer.fs.stat('/Home/Box/a.txt')?.content)).toBe('A');
 await page.keyboard.press('Control+z');await expect.poll(()=>page.evaluate(()=>bufferComputer.fs.stat('/Home/a.txt')?.content)).toBe('A');
 await page.evaluate(id=>bufferComputer.files.navigate(bufferComputer.manager.windows.find(w=>w.id===id),'/Home'),id);await select(page,id,'b.txt');await page.keyboard.press('Control+d');
 await expect.poll(()=>page.evaluate(()=>bufferComputer.fs.stat('/Home/b copy.txt')?.content)).toBe('B');await page.keyboard.press('Control+i');expect(await text(page)).toContain('File information');expect(await text(page)).toContain('1 B');await page.keyboard.press('Escape');
 await page.keyboard.press('Delete');await expect.poll(()=>page.evaluate(()=>bufferComputer.fs.stat('/Home/b copy.txt'))).toBeUndefined();
 await click(page,id+'-trash');const name='b copy.txt';await select(page,id,name);await click(page,id+'-new');await expect.poll(()=>page.evaluate(()=>bufferComputer.fs.stat('/Home/b copy.txt')?.content)).toBe('B');
 const presentation=await page.evaluate(()=>({canvas:document.querySelectorAll('#stage canvas').length,rows:document.querySelectorAll('#stage [data-buffer-y]').length,backend:bufferComputer.screen.rendererInfo.effective}));expect(presentation).toEqual({canvas:1,rows:0,backend:'webgl2'});
});
test('multi-selection, invalid destinations and duplicate folder names never lose files',async({page})=>{
 await ready(page);await page.evaluate(async()=>{const f=bufferComputer.fs;await f.write('/Home/a','A');await f.write('/Home/b','B');await f.mkdir('/Home/Folder');});const id=await open(page,'files',{path:'/Home'});
 await select(page,id,'a');await page.keyboard.down('Meta');await select(page,id,'b');await page.keyboard.up('Meta');
 expect(await page.evaluate(id=>bufferComputer.files.selected(bufferComputer.manager.windows.find(w=>w.id===id)).length,id)).toBe(2);
 await page.keyboard.press('Control+c');await action(page,id,'Paste');await click(page,'dialog-keep-both');await expect.poll(()=>page.evaluate(()=>bufferComputer.fs.stat('/Home/b 2')?.content)).toBe('B');
 await select(page,id,'Folder');await action(page,id,'Copy');await action(page,id,'Paste');await expect.poll(()=>page.evaluate(()=>{bufferComputer.render();return bufferComputer.ui.regions.find(r=>r.id==='dialog-replace')?.disabled;})).toBe(true);await click(page,'dialog-cancel');
 expect(await page.evaluate(()=>bufferComputer.fs.stat('/Home/Folder')?.type)).toBe('dir');
});
test('two tabs preserve concurrent files and protect a dirty editor from a stale save',async({page,context})=>{
 await ready(page);await page.evaluate(()=>bufferComputer.fs.write('/Home/shared.txt','base'));const id=await page.evaluate(()=>bufferComputer.openPath('/Home/shared.txt').id);
 await fill(page,id+'-source','my unsaved text');const other=await context.newPage();await ready(other);
 await Promise.all([page.evaluate(()=>bufferComputer.fs.write('/Home/one','1')),other.evaluate(()=>bufferComputer.fs.write('/Home/two','2'))]);
 await other.evaluate(()=>bufferComputer.fs.write('/Home/shared.txt','other tab'));await expect.poll(()=>page.evaluate(()=>bufferComputer.fs.stat('/Home/two')?.content)).toBe('2');
 await page.bringToFront();await click(page,id+'-save');await expect.poll(()=>page.evaluate(()=>bufferComputer.dialog?.kind)).toBe('file-picker');await click(page,'dialog-accept');
 await other.evaluate(()=>bufferComputer.fs.write('/Home/shared.txt','newer again'));await page.bringToFront();await click(page,'dialog-replace');
 await expect.poll(()=>page.evaluate(()=>bufferComputer.dialog?.error)).toContain('changed');expect(await page.evaluate(()=>bufferComputer.fs.read('/Home/shared.txt'))).toBe('newer again');await click(page,'dialog-cancel');
 expect(await page.evaluate(()=>bufferComputer.manager.active.data.text)).toBe('my unsaved text');expect(other.errors).toEqual([]);await other.close();
});
test('drawing and creative projects share save locations; Open dialog and HTML backend work',async({page})=>{
 await ready(page);const id=await open(page,'draw');await page.evaluate(id=>{const d=bufferComputer.manager.windows.find(w=>w.id===id).data;d.cells.set('0,0',{c:'@',color:'#ffffff'});d.dirty=true;},id);
 await page.keyboard.press('Control+s');await fill(page,'dialog-location','/Home');await page.keyboard.press('Enter');await fill(page,'dialog-filename','Sketch');await click(page,'dialog-accept');await expect.poll(()=>page.evaluate(()=>bufferComputer.fs.stat('/Home/Sketch.ascii.json')?.type)).toBe('file');expect(await page.evaluate(()=>bufferComputer.manager.active.data.dirty)).toBe(false);
 const piece=await open(page,'sand');await page.keyboard.press('Control+s');await fill(page,'dialog-filename','Sand garden');await click(page,'dialog-accept');await expect.poll(()=>page.evaluate(()=>bufferComputer.fs.stat('/Home/Sand garden.piece.json')?.type)).toBe('file');
 await page.evaluate(async()=>{await bufferComputer.screen.setRenderer('html');bufferComputer.openFileDialog({folder:'/Home',extension:'.piece.json'});bufferComputer.render();});
 const row=await page.evaluate(()=>bufferComputer.ui.regions.find(r=>r.fileEntry?.name==='Sand garden.piece.json')?.id);await click(page,row);await click(page,'dialog-accept');await expect.poll(()=>page.evaluate(()=>bufferComputer.dialog)).toBeNull();expect(await page.evaluate(()=>bufferComputer.manager.active.data.fileId)).toBeTruthy();
 expect(await page.locator('#stage canvas').count()).toBe(0);expect(await page.locator('#stage [data-buffer-y]').count()).toBeGreaterThan(0);
});
test('compact save dialog remains usable and tiny stages can always cancel',async({page})=>{
 await page.setViewportSize({width:420,height:720});await ready(page);await page.evaluate(()=>{bufferComputer.pickFile({mode:'save',path:'/Home/small.txt',content:'small'});});
 await fill(page,'dialog-filename','Compact');await click(page,'dialog-accept');await expect.poll(()=>page.evaluate(()=>bufferComputer.fs.stat('/Home/Compact.txt')?.content)).toBe('small');
 await page.setViewportSize({width:300,height:250});await expect.poll(()=>page.evaluate(()=>bufferComputer.screen.rows)).toBeLessThan(17);await page.evaluate(()=>{bufferComputer.pickFile({mode:'save',path:'/Home/tiny.txt',content:'tiny'});});expect(await text(page)).toContain('Enlarge');await page.keyboard.press('Escape');expect(await page.evaluate(()=>bufferComputer.dialog)).toBeNull();
});
test('IndexedDB v1 files migrate in place and retain their identities on reload',async({page})=>{
 await page.route('**/filesystem-migration-fixture',route=>route.fulfill({contentType:'text/html',body:'<html></html>'}));await page.goto('/filesystem-migration-fixture');
 await page.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('buffer-computer-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,t=db.transaction('state','readwrite');t.objectStore('state').put([['/',{type:'dir'}],['/Home',{type:'dir'}],['/Home/old.txt',{type:'file',content:'legacy work',modified:123}]],'files');t.oncomplete=()=>{db.close();resolve();};};}));
 await ready(page);const before=await page.evaluate(()=>bufferComputer.fs.stat('/Home/old.txt'));expect(before.content).toBe('legacy work');expect(before.created).toBe(123);expect(before.id).toBeTruthy();
 await page.reload();await page.waitForFunction(()=>window.bufferComputer);await signIn(page);expect(await page.evaluate(()=>bufferComputer.fs.stat('/Home/old.txt').id)).toBe(before.id);
});
test('Open dialog keyboard navigation, scrollbars, bad names and permanent deletion',async({page})=>{
 await ready(page);await page.evaluate(async()=>{const f=bufferComputer.fs;for(let i=0;i<22;i++)await f.write('/Home/Item '+String(i).padStart(2,'0')+'.txt',String(i));bufferComputer.openFileDialog({folder:'/Home'});});
 const first=await page.evaluate(()=>{bufferComputer.render();return bufferComputer.ui.regions.find(r=>r.fileEntry?.name==='Item 00.txt').id;});await click(page,first);await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await expect.poll(()=>page.evaluate(()=>bufferComputer.manager.active.data.path)).toBe('/Home/Item 01.txt');
 await page.keyboard.press('Control+Shift+s');await fill(page,'dialog-filename','bad/name');await click(page,'dialog-accept');await expect.poll(()=>page.evaluate(()=>bufferComputer.dialog?.error)).toContain('slashes');await click(page,'dialog-cancel');
 const id=await open(page,'files',{path:'/Home'});await select(page,id,'Item 00.txt');await page.keyboard.press('Delete');await expect.poll(()=>page.evaluate(()=>bufferComputer.fs.stat('/Home/Item 00.txt'))).toBeUndefined();await click(page,id+'-trash');await select(page,id,'Item 00.txt');await action(page,id,'Delete permanently…');expect(await text(page)).toContain('cannot be recovered');await click(page,'dialog-ok');await expect.poll(()=>page.evaluate(()=>bufferComputer.fs.list(bufferComputer.fs.trashPath).length)).toBe(0);
 expect(await page.evaluate(()=>bufferComputer.fs.canUndo)).toBe(false);
});
test('Move chooses the selected folder and Restore can recover into a new location',async({page})=>{
 await ready(page);await page.evaluate(async()=>{const f=bufferComputer.fs;await f.mkdir('/Home/Box');await f.mkdir('/Projects/Recovered');await f.write('/Home/travel.txt','travelling');});
 const id=await open(page,'files',{path:'/Home'});await select(page,id,'travel.txt');await action(page,id,'Move to…');
 const box=await page.evaluate(()=>{bufferComputer.render();return bufferComputer.ui.regions.find(r=>r.fileEntry?.name==='Box').id;});await click(page,box);await click(page,'dialog-accept');await expect.poll(()=>page.evaluate(()=>bufferComputer.fs.stat('/Home/Box/travel.txt')?.content)).toBe('travelling');
 await page.evaluate(async id=>{const c=bufferComputer;await c.fs.trash('/Home/Box/travel.txt');await c.fs.remove('/Home/Box',true);c.files.navigate(c.manager.windows.find(w=>w.id===id),c.fs.trashPath);},id);await select(page,id,'travel.txt');await click(page,id+'-new');
 await expect.poll(()=>page.evaluate(()=>bufferComputer.dialog?.mode)).toBe('folder');await fill(page,'dialog-location','/Projects');await page.keyboard.press('Enter');
 const dest=await page.evaluate(()=>{bufferComputer.render();return bufferComputer.ui.regions.find(r=>r.fileEntry?.name==='Recovered').id;});await click(page,dest);await click(page,'dialog-accept');
 await expect.poll(()=>page.evaluate(()=>bufferComputer.fs.stat('/Projects/Recovered/travel.txt')?.content)).toBe('travelling');
});
