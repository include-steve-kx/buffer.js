import test from 'node:test';
import assert from 'node:assert/strict';
import {bloomMethods,displayDefaults,displaySettings,bloomParameters} from '../src/display-model.js';
import {gaussianKernel,bloomPyramid} from '../src/bloom-kernels.js';
import {nativeBloomSupported} from '../src/native-bloom.js';
import {displayEffectItems} from '../playground/display-controls.js';

test('Bloom methods retain the SVG reference default and safely restore old profiles',()=>{
 const old=displaySettings({bloom:true,bloomStrength:.75});assert.equal(old.bloomMethod,'svg');assert.equal(old.bloomScale,.5);
 assert.equal(bloomMethods.length,7);assert.equal(displayDefaults.bloomRadius,8);
 for(const method of bloomMethods)assert.equal(displaySettings({bloomMethod:method.id}).bloomMethod,method.id);
});
test('Bloom method and resolution validation rejects invalid inputs without changing settings',()=>{
 for(const value of[{bloomMethod:'__proto__'},{bloomMethod:'gpu'},{bloomMethod:0},{bloomScale:1},{bloomScale:'0.5'},{bloomScale:NaN}])assert.throws(()=>displaySettings(value));
 assert.equal(displayDefaults.bloomMethod,'svg');assert.equal(displaySettings({bloomScale:.25}).bloomScale,.25);
});
test('paired Gaussian samples preserve normalization and the discrete kernel second moment',()=>{
 for(const sigma of[.25,.5,1,2,4,8]){
  const k=gaussianKernel(sigma);assert.ok(k.length<=16);assert.equal(k[0].offset,0);
  assert.ok(Math.abs(k[0].weight+2*k.slice(1).reduce((s,x)=>s+x.weight,0)-1)<1e-12);
  for(const s of k)assert.ok(Number.isFinite(s.offset)&&s.weight>=0);
  // Bilinear interpolation reconstructs each pair of discrete texel samples.
  const weighted=k.slice(1).reduce((sum,s)=>{const lo=Math.floor(s.offset),fraction=s.offset-lo;return sum+2*s.weight*((1-fraction)*lo*lo+fraction*(lo+1)**2);},0);
  let total=1,moment=0;for(let i=1;i<=Math.ceil(3*sigma);i++){const w=Math.exp(-i*i/(2*sigma*sigma));total+=2*w;moment+=2*w*i*i;}
  assert.ok(Math.abs(weighted-moment/total)<1e-10);
 }
});
test('Bloom pyramids use physical half and quarter dimensions with bounded levels and allocations',()=>{
 for(const scale of[.5,.25])for(const [w,h]of[[3352,1814],[1001,777],[1,1]]){
  const p=bloomPyramid(w,h,8,scale);assert.equal(p.sizes[0].width,Math.ceil(w*scale));assert.equal(p.sizes[0].height,Math.ceil(h*scale));
  assert.ok(p.sizes.length>=2&&p.sizes.length<=5);assert.ok(p.offset>0);
  p.sizes.forEach((s,i)=>{assert.ok(s.width>=1&&s.height>=1);if(i)assert.ok(s.width<=p.sizes[i-1].width&&s.height<=p.sizes[i-1].height);});
 }
});
test('native Bloom capability detection requires the actual DOM-to-GPU API',()=>{
 assert.equal(nativeBloomSupported({}),false);
 const supported={navigator:{gpu:{}},HTMLCanvasElement:{prototype:{content:''}},GPUQueue:{prototype:{drawElementImageToTexture(){}}}};
 assert.equal(nativeBloomSupported(supported),true);delete supported.GPUQueue.prototype.drawElementImageToTexture;assert.equal(nativeBloomSupported(supported),false);
});
test('Bloom menu selects methods and resolution, and soft glow clearly disables its unused threshold',()=>{
 let current=displaySettings();const items=()=>displayEffectItems(current,value=>{current=displaySettings(value,current);}).find(i=>i.label==='Bloom').children;
 items().find(i=>i.label==='Method').children.find(i=>i.label==='GPU Dual Kawase').action();assert.equal(current.bloomMethod,'gpu-dual');
 items().find(i=>i.label==='Glow resolution').children.find(i=>i.label==='Quarter').action();assert.equal(current.bloomScale,.25);
 items().find(i=>i.label==='Method').children.find(i=>i.label==='SVG soft glow').action();assert.equal(items().find(i=>i.label==='Brightness threshold').disabled,true);
 assert.equal(bloomParameters({...current,bloomThreshold:1}).active,true);
 for(const value of[{enabled:false},{bloom:false},{bloomStrength:0},{bloomRadius:0}])assert.equal(bloomParameters(displaySettings(value,current)).active,false);
});
