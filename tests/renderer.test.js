import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from '../src/index.js';
import { CellTable, packRgba, gaussianKernel } from '../src/webgl/cells.js';
import { TypographyController } from '../src/typography.js';

test('renderer adapters retain declarative drawing and direct Pixel invalidation', () => {
  const b = new Buffer(4, 3), frames = [];
  const adapter = { invalidate() { this.invalidated = true; }, present(buffer, dirty) {
    frames.push({ text: buffer.text(), dirty: [...dirty] }); dirty.clear();
  } };
  b.setRenderer(adapter); assert.equal(adapter.invalidated, true);
  b.writeText(0, 0, 'AB\nCD'); b.draw();
  assert.equal(frames[0].text, 'AB  \nCD  \n    ');
  b.b[2][1].c = 'X'; b.draw();
  assert.deepEqual(frames[1].dirty, [2]);
  b.draw(); assert.deepEqual(frames[2].dirty, []);
  b.setRenderer(null); assert.equal(b.renderer, null);
  assert.throws(() => b.setRenderer({}), /present/);
});

test('packed cells preserve run ordering, sparse spans and final-value equality', () => {
  const b=new Buffer(6,2), t=new CellTable(6,2), glyph=c=>c.codePointAt(0), color=v=>v==='red'?7:9;
  let u=t.update(b,b._dirty,glyph,color);b._dirty.clear();assert.equal(u.full,true);assert.equal(u.changed,12);
  assert.deepEqual([...t.data.slice(0,8)],[32,9,9,6,32,9,9,0]);
  b.b[1][2].c='@';u=t.update(b,b._dirty,glyph,color);b._dirty.clear();
  assert.deepEqual(u.spans,[{x:2,y:1,length:1}]);assert.equal(u.full,false);
  b.b[1][2].c='A';b.b[1][2].c='@';u=t.update(b,b._dirty,glyph,color);assert.equal(u.changed,0);
  b.b[0][2].color='red';u=t.update(b,b._dirty,glyph,color);
  assert.equal(t.data[3],2);assert.equal(t.data[2*4+3],1);assert.equal(t.data[3*4+3],3);
  assert.equal(packRgba(1,2,3,4),0x04030201);
});

test('fragmented or extensive updates fall back to one full upload', () => {
  const b=new Buffer(160,1),t=new CellTable(160,1),g=c=>c.codePointAt(0),color=()=>0;
  t.update(b,b._dirty,g,color);b._dirty.clear();
  for(let x=0;x<68;x+=2)b.b[0][x].c='X';
  const u=t.update(b,b._dirty,g,color);assert.equal(u.changed,34);assert.equal(u.spans.length,34);assert.equal(u.full,true);
});

test('paired Gaussian kernels retain normalized energy and requested variance',()=>{
  for(const sigma of [0,.2,1,4,8,16]){
    const k=gaussianKernel(sigma);let sum=k.weights[0];for(let i=1;i<k.count;i++)sum+=2*k.weights[i];
    assert.ok(Math.abs(sum-1)<1e-6);assert.ok(k.count<=25);
    for(let i=1;i<k.count;i++)assert.ok(k.offsets[i]>=i*2-1&&k.offsets[i]<=i*2);
  }
});

test('superseded and disposed typography preparations release GPU resources',async()=>{
  const pending=[],released=[],commits=[];
  const c=new TypographyController({prepare:value=>new Promise(resolve=>pending.push(()=>resolve({dispose:()=>released.push(value.weight)}))),commit:value=>commits.push(value.weight)});
  const a=c.set({weight:200}),b=c.set({weight:400});pending[0]();await a;pending[1]();await b;
  assert.deepEqual(released,[200]);assert.deepEqual(commits,[400]);
  const d=c.set({weight:500});c.dispose();pending[2]();await d;assert.deepEqual(released,[200,500]);
});

test('superseding or disposing a font request releases resources before composition ends',async()=>{
  const gates=[],released=[],commits=[];
  const c=new TypographyController({prepare:async value=>({dispose:()=>released.push(value.weight)}),beforeCommit:()=>new Promise(resolve=>gates.push(resolve)),commit:value=>commits.push(value.weight)});
  const a=c.set({weight:200});await new Promise(setImmediate);assert.equal(gates.length,1);
  const b=c.set({weight:400});assert.deepEqual(released,[200]);
  await new Promise(setImmediate);assert.equal(gates.length,2);
  c.dispose();assert.deepEqual(released,[200,400]);
  for(const resolve of gates)resolve();await Promise.all([a,b]);
  assert.deepEqual(released,[200,400]);assert.deepEqual(commits,[]);
});
