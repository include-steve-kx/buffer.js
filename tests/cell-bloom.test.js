import test from 'node:test';
import assert from 'node:assert/strict';
import {hexColor,overColor,colorEmission,cellEmission,coverageTiles,cellBlurKernel} from '../src/cell-emission.js';
import {displaySettings,bloomParameters} from '../src/display-model.js';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
test('cell emission thresholds each color before weighting coverage, retaining bright punctuation',()=>{
 const white=[1,1,1,1],black=[0,0,0,1];
 cellEmission(.1,white,black,.25).forEach(v=>close(v,.1));
 colorEmission([.1,.1,.1,1],.25).forEach(v=>close(v,0));
});
test('forced spaces emit their background and shadowed colors lose emission at the threshold',()=>{
 const black=hexColor('#000'),white=hexColor('#fff');
 cellEmission(0,black,white,.25).forEach(v=>close(v,1));
 cellEmission(.8,hexColor('#444'),black,.25).forEach(v=>close(v,0));
 const green=cellEmission(.5,hexColor('#0f0'),black,.25);close(green[0],0);assert.ok(green[1]>.3);close(green[2],0);close(green[1],green[3]);
});
test('cell color composition preserves alpha and supports short and long hex colors',()=>{
 assert.deepEqual(hexColor('#fff'),[1,1,1,1]);close(hexColor('#f008')[3],8/15);assert.equal(hexColor('rgb(0 0 0)'),null);
 const mixed=overColor([1,0,0,.5],[0,0,1,1]);assert.deepEqual(mixed,[.5,0,.5,1]);
 assert.deepEqual(overColor([1,1,1,0],[0,0,0,0]),[0,0,0,0]);
});
test('glyph coverage tiles preserve area, spatial placement and fractional framebuffer edges',()=>{
 const alpha=new Uint8Array(200);for(let y=7;y<10;y++)for(let x=2;x<6;x++)alpha[x+y*20]=255;
 const tiles=coverageTiles(alpha,20,10,19.2);close(tiles.reduce((a,b)=>a+b,0)/32,12/(19.2*10));assert.equal(tiles[0],0);assert.ok(tiles.slice(24).some(v=>v>0));
 const full=coverageTiles(new Uint8Array(20*32).fill(255),20,32,19.2,4,8,31.5);full.forEach(v=>close(v,1));
});
test('cell blur kernels remain normalized across anisotropic coarse and detailed fields',()=>{
 for(const sigma of[.19,.42,1.52,1.67,12.8,32]){const k=cellBlurKernel(sigma);let sum=k[1];for(let i=3;i<k.length;i+=2)sum+=2*k[i];close(sum,1);assert.ok(k.length<=128);}
 assert.throws(()=>cellBlurKernel(0));assert.throws(()=>cellBlurKernel(Infinity));
});
test('both cell-derived methods validate and preserve original bypass and defaults',()=>{
 for(const method of['cell-glow','cell-detail']){const s=displaySettings({bloomMethod:method});assert.equal(s.bloomMethod,method);assert.equal(bloomParameters(s).active,true);assert.equal(bloomParameters({...s,bloomThreshold:1}).active,false);}
 assert.equal(displaySettings().bloomMethod,'svg');
});
