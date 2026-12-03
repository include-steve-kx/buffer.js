import test from 'node:test';
import assert from 'node:assert/strict';
import { VirtualFileSystem, MemoryFiles, validateName, uniqueName, diskLimits } from '../computer/filesystem.js';
const disk = async (adapter = new MemoryFiles()) => { const fs = new VirtualFileSystem({ adapter }); await fs.ready; return fs; };
const rejects = (p, code) => assert.rejects(p, e => e.code === code);
test('legacy migration preserves files and reserves a separate protected Trash', async () => {
  const fs = await disk(new MemoryFiles([['/',{type:'dir'}],['/.Trash',{type:'file',content:'mine'}],['/Old',{type:'dir'}],['/Old/a',{type:'file',content:'你好',modified:12}]]));
  assert.equal(fs.trashPath,'/.Trash 2'); assert.equal(fs.read('/.Trash'),'mine');
  const e = fs.stat('/Old/a'); assert.equal(e.size,6); assert.equal(e.created,12); assert.ok(e.id);
  assert.ok(Object.isFrozen(e)); const snap=fs.snapshot(); snap.find(([p])=>p==='/Old/a')[1].content='bad'; assert.equal(fs.read('/Old/a'),'你好');
  await rejects(fs.trash('/'), 'PROTECTED'); await rejects(fs.remove(fs.trashPath,true),'PROTECTED');
});
test('names are exact, validated, and preserve compound extensions when duplicated', async () => {
  for(const name of ['','..','.',' a','a ','a/b','a\\b','a\n', 'é'.repeat(128)]) assert.throws(()=>validateName(name));
  assert.equal(validateName('.config'),'.config'); assert.equal(uniqueName('drawing.ascii.json',()=>false,true),'drawing copy.ascii.json');
  const fs=await disk(); await fs.write('/Home/a','one'); await fs.write('/Home/A','two'); assert.equal(fs.read('/Home/A'),'two');
  await fs.write('/Home/drawing.ascii.json','{}'); const [p]=await fs.duplicate('/Home/drawing.ascii.json'); assert.equal(p,'/Home/drawing copy.ascii.json');
});
test('transactions preserve committed state after storage, quota and batch failures', async () => {
  const fs=await disk(), before=fs.snapshot(), save=fs.adapter.save;
  fs.adapter.save=async()=>{throw new DOMException('full','QuotaExceededError');};
  await rejects(fs.write('/Home/a','x'),'STORAGE_FULL'); assert.deepEqual(fs.snapshot(),before); fs.adapter.save=save;
  await assert.rejects(fs.writeBatch([{path:'/Home/a',text:'x'},{path:'/missing/b',text:'b'}])); assert.equal(fs.stat('/Home/a'),undefined);
  await rejects(fs.write('/Home/large','x'.repeat(diskLimits.bytes)), 'QUOTA'); assert.deepEqual(fs.snapshot(),before);
  fs.onChange=()=>{throw Error('observer');}; await fs.write('/Home/a','committed'); assert.equal(fs.read('/Home/a'),'committed'); assert.equal(fs.lastObserverError.message,'observer');
});
test('two clients transact against the latest disk and reject stale document saves', async () => {
  const adapter=new MemoryFiles(), a=await disk(adapter), b=await disk(adapter);
  await Promise.all([a.write('/Home/one','1'),b.write('/Home/two','2')]); await a.refresh(); assert.equal(a.read('/Home/two'),'2');
  const ref=a.stat('/Home/one'); await b.write('/Home/one','new'); await rejects(a.write('/Home/one','stale',{expectedId:ref.id,expectedVersion:ref.version}),'CONFLICT');
  await Promise.all([a.write('/Home/log','A',{append:true}),b.write('/Home/log','B',{append:true}),a.write('/Home/log','C',{append:true})]); await b.refresh(); assert.equal([...b.read('/Home/log')].sort().join(''),'ABC');
  await a.write('/Home/owned','mine'); await b.write('/Home/remote','remote'); await a.undo(); assert.equal(a.stat('/Home/owned'),undefined); assert.equal(a.read('/Home/remote'),'remote');
});
test('batch clipboard operations are atomic and keep both names safely', async () => {
  const fs=await disk(); await fs.mkdir('/Home/box'); await fs.write('/Home/box/a','A');
  const ref={id:fs.stat('/Home/box').id}; await fs.copy('/Home/box','/Home/renamed',true);
  await rejects(fs.transfer([ref],'/Home'),'EXISTS'); const [p]=await fs.transfer([ref],'/Home',{collision:'keep-both'}); assert.equal(p,'/Home/renamed 2'); assert.equal(fs.read(p+'/a'),'A');
  assert.deepEqual(await fs.transfer([ref],'/Home',{move:true}),[]);
  await rejects(fs.transfer([ref],'/Home/renamed',{move:true}),'INVALID_DESTINATION');
  await fs.mkdir('/Projects/box'); await fs.write('/Projects/box/a','B');
  await rejects(fs.transfer(['/Home/renamed/a','/Projects/box/a'],'/Home'),'EXISTS'); assert.equal(fs.stat('/Home/a'),undefined);
  const paths=await fs.transfer(['/Home/renamed/a','/Projects/box/a'],'/Home',{collision:'keep-both'}); assert.deepEqual(paths,['/Home/a','/Home/a 2']);
});
test('replacement requires matching reviewed versions and keeps the replaced file in Trash', async () => {
  const fs=await disk(); await fs.write('/Home/a','old'); await fs.write('/Projects/a','new');
  let conflict; try { await fs.transfer(['/Projects/a'],'/Home'); } catch(e) { conflict=e; }
  await fs.write('/Home/a','changed'); await rejects(fs.transfer(['/Projects/a'],'/Home',{collision:'replace',expectedTargets:conflict.targets}),'EXISTS'); assert.equal(fs.read('/Home/a'),'changed');
  const target=fs.stat('/Home/a'); await fs.transfer(['/Projects/a'],'/Home',{collision:'replace',expectedTargets:{'/Home/a':target}});
  assert.equal(fs.read('/Home/a'),'new'); assert.equal(fs.read(fs.list(fs.trashPath)[0].path),'changed');
  await fs.mkdir('/Projects/folder'); await fs.mkdir('/Home/folder'); await rejects(fs.transfer(['/Projects/folder'],'/Home',{collision:'replace'}),'EXISTS');
});
test('Trash keeps identities and original names, permits restoration and protects its contents', async () => {
  const fs=await disk(); await fs.mkdir('/Home/folder'); await fs.write('/Home/folder/a','A'); const id=fs.stat('/Home/folder/a').id;
  const [trash]=await fs.trash('/Home/folder'); assert.equal(fs.info(trash+'/a').originalPath,'/Home/folder/a'); assert.equal(fs.findById(id).path,trash+'/a');
  await rejects(fs.write(trash+'/a','bad'),'READ_ONLY'); await rejects(fs.copy(trash+'/a','/Home/a'),'READ_ONLY');
  await fs.restoreTrash(trash); assert.equal(fs.stat('/Home/folder/a').id,id);
  await fs.trash('/Home/folder/a'); await fs.write('/Home/folder/a','B'); await fs.trash('/Home/folder/a'); assert.equal(fs.list(fs.trashPath).length,2);
  await fs.remove('/Home/folder',true); await rejects(fs.restoreTrash(fs.list(fs.trashPath)[0].path),'NO_PARENT');
  const [restored]=await fs.restoreTrash(fs.list(fs.trashPath)[0].path,{folder:'/Projects'}); assert.equal(restored,'/Projects/a');
  await fs.emptyTrash(); assert.equal(fs.list(fs.trashPath).length,0); assert.equal(fs.canUndo,false);
});
test('history restores trees, survives repeated undo/redo and refuses conflicting changes', async () => {
  const adapter=new MemoryFiles(), fs=await disk(adapter); await fs.mkdir('/Home/box'); await fs.write('/Home/box/a','A');
  await fs.copy('/Home/box','/Projects/box',true); await fs.undo(); assert.equal(fs.read('/Home/box/a'),'A'); await fs.redo(); assert.equal(fs.read('/Projects/box/a'),'A');
  await fs.undo(); await fs.undo(); assert.equal(fs.stat('/Home/box/a'),undefined); await fs.redo(); assert.equal(fs.read('/Home/box/a'),'A');
  const other=await disk(adapter); await other.write('/Home/box/a','changed'); await rejects(fs.undo(),'CONFLICT'); assert.equal(fs.read('/Home/box/a'),'A'); await fs.refresh(); assert.equal(fs.read('/Home/box/a'),'changed');
});
test('backup imports keep identities, Trash metadata and cached listings coherent', async () => {
  const fs=await disk(); await fs.write('/Home/a','A'); const first=fs.list('/Home'); assert.equal(first,fs.list('/Home'));
  const [trash]=await fs.trash('/Home/a'), backup=fs.snapshot(); await fs.emptyTrash(); await fs.restore(backup); assert.equal(fs.info(trash).originalPath,'/Home/a'); assert.equal(fs.canUndo,false);
  assert.equal(fs.snapshot({activeOnly:true}).some(([p])=>p.startsWith(fs.trashPath)),false);
  await fs.restoreTrash(trash); assert.equal(fs.read('/Home/a'),'A'); assert.notEqual(first,fs.list('/Home'));
});
test('imports keep both names, commit atomically, and update ancestor metadata', async () => {
 const fs=await disk();const v=fs.stat('/Home').version;
 await fs.write('/Home/a.txt','old');const paths=await fs.importFiles([{name:'a.txt',content:'new'},{name:'a.txt',content:'more'}],'/Home');
 assert.deepEqual(paths,['/Home/a 2.txt','/Home/a 3.txt']);assert.equal(fs.read('/Home/a.txt'),'old');assert.ok(fs.stat('/Home').version>v);
 await assert.rejects(fs.importFiles([{name:'ok',content:'a'},{name:'../bad',content:'b'}],'/Home'));assert.equal(fs.stat('/Home/ok'),undefined);
 await fs.undo();assert.equal(fs.stat('/Home/a 2.txt'),undefined);assert.equal(fs.stat('/Home/a 3.txt'),undefined);
});
test('shell offers recoverable Trash, metadata, hidden files and recursive folders', async () => {
 const {Shell}=await import('../computer/terminal/shell.js'),fs=await disk(),sh=new Shell(fs);
 await sh.execute('mkdir -p /Home/deep/folder');await sh.execute('echo text > /Home/deep/folder/a.txt');await sh.execute('stat /Home/deep/folder/a.txt');assert.match(sh.output.join('\n'),/5 bytes/);
 await sh.execute('trash /Home/deep/folder/a.txt');const item=fs.list(fs.trashPath)[0];assert.ok(item);await sh.execute('restore "'+item.path+'"');assert.equal(fs.read('/Home/deep/folder/a.txt'),'text\n');
 await sh.execute('ls /');assert.equal(sh.output.at(-1).includes('.Trash'),false);await sh.execute('ls -a /');assert.ok(sh.output.includes('.Trash/'));
 await sh.execute('trash /Home/deep');await sh.execute('emptytrash');assert.ok(fs.list(fs.trashPath).length);await sh.execute('emptytrash --yes');assert.equal(fs.list(fs.trashPath).length,0);
});
test('destination identities and identity-based rename prevent stale-path operations', async () => {
 const adapter=new MemoryFiles(),a=await disk(adapter),b=await disk(adapter);await a.mkdir('/Home/Destination');await a.write('/Home/source','S');
 const dest=a.stat('/Home/Destination').id,source=a.stat('/Home/source').id;
 await b.remove('/Home/Destination',true);await b.mkdir('/Home/Destination');
 await rejects(a.write('/Home/Destination/new','N',{expectedParentId:dest}),'CONFLICT');
 await rejects(a.transfer([{id:source}],'/Home/Destination',{expectedParentId:dest}),'CONFLICT');
 await rejects(a.importFiles([{name:'imported',content:'I'}],'/Home/Destination',{expectedParentId:dest}),'CONFLICT');
 await b.rename({id:source},'moved-source');await a.rename({id:source},'renamed');assert.equal(a.read('/Home/renamed'),'S');assert.equal(a.stat('/Home/source'),undefined);
});
