import test from 'node:test';
import assert from 'node:assert/strict';
import {creativeApps, allCreativeApps} from '../computer/creative/catalog.js';
import {createCreative, projectDocument, parseProject, lifeStep, computeNotebook, compileSketch, parsePuzzle, key, clone} from '../computer/creative/models.js';
import {stepCreative, creativePointer, movePuzzle, moveAdventure, stepWires, stepLogic, evaluateGate, scrubStep, sandStep, feedbackStep, padTap} from '../computer/creative/simulation.js';
import {compileExpression} from '../computer/utility-models.js';
import {asciiPhoto, demoCameraFrame, PhotoCamera, photoEffects} from '../computer/photo-booth.js';

test('24 distinct apps and three bonus pieces create, mutate, step and round-trip editable projects',()=>{
  assert.equal(creativeApps.length,24);assert.equal(allCreativeApps.length,27);assert.equal(new Set(allCreativeApps.map(a=>a.id)).size,27);
  for(const app of allCreativeApps){const d=createCreative(app.id);creativePointer(app.id,d,'down',{x:.4,y:.4});creativePointer(app.id,d,'move',{x:.5,y:.5});creativePointer(app.id,d,'up',null);d.paused=false;for(let i=0;i<20;i++)stepCreative(app.id,d,.05);const doc=projectDocument(app.id,d);const restored=parseProject(doc);assert.equal(restored.app,app.id);assert.equal(restored.data.version,1);assert.ok(doc.length<128000);}
});
test('reactive notes use prior named values, flag unknown names and keep independent results',()=>{
  const d=computeNotebook('coffee = 4\npeople = 3\ntotal = coffee * people\ntip = total * 0.2\nbill = total + tip\nbad = unknown + 1');
  assert.equal(d.values.total,12);assert.ok(Math.abs(d.values.bill-14.4)<1e-9);assert.match(d.results[5],/^!/);assert.equal(Object.getPrototypeOf(d.values),null);
  assert.match(computeNotebook('constructor = 1').results[0],/^!/);
});
test('bounded cell expressions permit x/y/t arithmetic and reject host evaluation',()=>{
  const f=compileExpression('sin(x)+y*t',{variables:['x','y','t']});assert.equal(f({x:0,y:2,t:3}),6);
  assert.throws(()=>compileExpression('window.alert(1)',{variables:['x','y','t']}));assert.throws(()=>compileExpression('x=4'));assert.throws(()=>compileExpression('sin('.repeat(40)+'x'+')'.repeat(40)));
  assert.deepEqual(compileSketch('ink accent\ntext 4 3 HELLO\nline 0 0 12 4 #').map(c=>c.op),['ink','text','line']);assert.throws(()=>compileSketch('fetch https://example.com'));assert.throws(()=>compileSketch('ink red'));
});
test('Life matches a blinker fixture and editing history branches while retaining the chosen past',()=>{
  const horizontal={'10,5':'O','11,5':'O','12,5':'O'},vertical={'11,4':'O','11,5':'O','11,6':'O'};
  assert.deepEqual(lifeStep(horizontal),vertical);assert.deepEqual(lifeStep(vertical),horizontal);
  const d=createCreative('scrubber');d.frames=[horizontal];scrubStep(d);scrubStep(d);assert.equal(d.frames.length,3);d.cursor=0;creativePointer('scrubber',d,'down',{x:0,y:0});creativePointer('scrubber',d,'up',null);assert.equal(d.frames.length,1);assert.equal(d.branch,1);assert.equal(d.frames[0]['0,0'],'O');scrubStep(d);assert.equal(d.frames.length,2);
  for(let i=0;i<130;i++)scrubStep(d);assert.equal(d.frames.length,120);assert.equal(d.cursor,119);
});
test('letter sand falls, punctuation floats and a wall prevents direct passage',()=>{
  const d=createCreative('sand');d.cells={'4,4':'A','10,5':':','4,5':'#'};sandStep(d);assert.equal(d.cells['10,4'],':');assert.equal(d.cells['4,5'],'#');assert.equal(d.cells['4,4'],undefined);assert.ok(d.cells['3,5']==='A'||d.cells['5,5']==='A');
});
test('feedback applies its offset/decay to the previous field without in-place contamination',()=>{
  const d=createCreative('feedback');d.mirror=false;d.decay=.8;d.threshold=0;d.values[5*48+5]=1;feedbackStep(d);assert.equal(d.values[5*48+6],.8);assert.equal(d.values[5*48+7],0);assert.equal(d.values[5*48+5],0);
});
test('gate outputs match complete truth tables and wires propagate with one tick of latency',()=>{
  for(const [gate,table] of Object.entries({AND:[0,0,0,1],OR:[0,1,1,1],XOR:[0,1,1,0],NOT:[1,1,0,0]}))for(let i=0;i<4;i++)assert.equal(evaluateGate(gate,i>>1,i%2),table[i]);
  const logic=createCreative('logic');logic.a=logic.b=1;stepLogic(logic);assert.equal(logic.output,1);assert.match(logic.reason,/Output changed/);
  const d=createCreative('wires');d.nodes=[{id:1,type:'switch',x:.1,y:.1,value:1,count:0},{id:2,type:'counter',x:.5,y:.5,value:0,count:0}];d.edges=[[1,2]];stepWires(d);assert.equal(d.nodes[1].value,1);assert.equal(d.nodes[1].count,1);stepWires(d);assert.equal(d.nodes[1].count,1);d.nodes[0].value=0;stepWires(d);assert.equal(d.nodes[1].value,0);
});
test('puzzle pushes onto a goal, can undo and obeys disabled pushing',()=>{
  const d={...createCreative('puzzle'),...parsePuzzle('######\n#@$. #\n######')};assert.equal(movePuzzle(d,1,0),true);assert.match(d.status,/Solved/);const previous=d.undo.pop();Object.assign(d,previous);assert.deepEqual(d.player,{x:1,y:1});assert.equal(d.boxes['2,1'],'$');d.push=false;assert.equal(movePuzzle(d,1,0),false);
  assert.throws(()=>parsePuzzle('#@@$ .#'));assert.throws(()=>parsePuzzle('#@#'));
});
test('adventure keys actually unlock doors and exits lead to another retained room',()=>{
  const d=createCreative('adventure');d.player={x:5,y:4};moveAdventure(d,1,0);assert.equal(d.keys,1);d.player={x:12,y:6};moveAdventure(d,1,0);assert.equal(d.keys,0);assert.equal(d.rooms[0]['13,6'],undefined);d.player={x:19,y:5};moveAdventure(d,1,0);assert.equal(d.room,1);
});
test('strokes retain originals, oscillator phrases retain timing and springs settle after release',()=>{
  const ink=createCreative('wobble');creativePointer('wobble',ink,'down',{x:.1,y:.1});creativePointer('wobble',ink,'move',{x:.6,y:.4});creativePointer('wobble',ink,'up',null);assert.ok(Object.keys(ink.cells).length>10);const saved=clone(ink.cells);for(let i=0;i<100;i++)stepCreative('wobble',ink,.05);assert.deepEqual(ink.cells,saved);assert.deepEqual(ink.undo[0],{});
  const pads=createCreative('pads'),notes=[];pads.recording=true;padTap(pads,0,n=>notes.push(n));stepCreative('pads',pads,.1);padTap(pads,4,n=>notes.push(n));assert.deepEqual(notes,[48,57]);assert.equal(pads.phrase[1].at,.1);
  const spring=createCreative('elastic');creativePointer('elastic',spring,'down',{x:.1,y:.5});creativePointer('elastic',spring,'move',{x:.3,y:.2});creativePointer('elastic',spring,'up',null);for(let i=0;i<300;i++)stepCreative('elastic',spring,.02);assert.ok(Math.abs(spring.points[0].y-.5)<.001);
});
test('all nine photo effects output bounded printable ASCII with deliberate orientation and variation',()=>{
  const fixture={width:4,height:2,values:Float32Array.from([0,.25,.75,1,0,.25,.75,1])};
  assert.deepEqual(asciiPhoto(fixture,'normal',4,2,{mirrored:false,aspect:1,ramp:' .#@'}),[' .@@',' .@@']);
  assert.deepEqual(asciiPhoto(fixture,'invert',4,2,{mirrored:false,aspect:1,ramp:' .#@'}),['@@. ','@@. ']);
  const source=demoCameraFrame(1);const frames=photoEffects.map(e=>asciiPhoto(source,e.id,64,24,{previous:demoCameraFrame(2)}).join('\n'));assert.equal(new Set(frames).size,9);for(const text of frames){assert.match(text,/^[\x20-\x7e\n]+$/);assert.equal(text.split('\n').length,24);assert.equal(text.split('\n')[0].length,64);}
});
test('camera cancellation releases a stream that arrives after its window closes',async()=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'navigator');let resolve,stops=0;
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:()=>new Promise(r=>resolve=r)}}});
  try{const camera=new PhotoCamera();const pending=camera.start();assert.equal(camera.mode,'pending');camera.dispose();resolve({getTracks:()=>[{stop(){stops++;}}]});await pending;assert.equal(stops,1);assert.equal(camera.mode,'off');assert.equal(camera.stream,null);}finally{if(old)Object.defineProperty(globalThis,'navigator',old);else delete globalThis.navigator;}
});
test('project imports reject invalid dimensions, code, malformed cells and resource excess before mutation',()=>{
  const d=createCreative('wobble');const doc=JSON.parse(projectDocument('wobble',d));doc.state.cells={'9999,0':'X'};assert.throws(()=>parseProject(JSON.stringify(doc)),/cell/);
  doc.state.cells={'0,0':'XX'};assert.throws(()=>parseProject(JSON.stringify(doc)),/cell/);assert.throws(()=>parseProject('x'.repeat(128001)),/128 KB/);
  const gallery=JSON.parse(projectDocument('gallery',createCreative('gallery')));gallery.state.applied='document.cookie';assert.throws(()=>parseProject(JSON.stringify(gallery)));
});
