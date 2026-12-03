import test from 'node:test';
import assert from 'node:assert/strict';
import {bloomMethods,displayDefaults,displaySettings,bloomParameters} from '../src/display-model.js';
import {displayEffectItems} from '../playground/display-controls.js';
const retired=['gpu-gaussian','gpu-dual','gpu-mipmap','cell-glow','cell-detail','svg-bitmap','svg-cells'];
test('Bloom exposes only Original SVG and SVG soft glow with the original defaults',()=>{
 assert.deepEqual(bloomMethods.map(m=>[m.id,m.name]),[['svg','Original SVG'],['svg-glow','SVG soft glow']]);assert.equal(displayDefaults.bloomMethod,'svg');assert.equal(displayDefaults.bloomRadius,8);assert.equal(Object.hasOwn(displayDefaults,'bloomScale'),false);
 for(const m of bloomMethods)assert.equal(displaySettings({bloomMethod:m.id}).bloomMethod,m.id);
});
test('retired Bloom selections restore to Original SVG without resetting other saved preferences',()=>{
 for(const method of retired){const saved={bloomMethod:method,bloomScale:.25,bloomStrength:.75,bloomThreshold:.65,ledPitch:6,fisheye:false},copy=structuredClone(saved);for(const s of[displaySettings(saved),displaySettings({},saved)]){assert.equal(s.bloomMethod,'svg');assert.equal(s.bloomStrength,.75);assert.equal(s.bloomThreshold,.65);assert.equal(s.ledPitch,6);assert.equal(s.fisheye,false);assert.equal(Object.hasOwn(s,'bloomScale'),false);}assert.deepEqual(saved,copy);}
 for(const scale of[.25,.5])assert.equal(Object.hasOwn(displaySettings({bloomScale:scale,bloomMethod:'svg-glow'}),'bloomScale'),false);
});
test('Bloom still rejects unknown methods and malformed legacy values',()=>{
 for(const v of[{bloomMethod:'__proto__'},{bloomMethod:'gpu'},{bloomMethod:0},{bloomMethod:null},{bloomScale:1},{bloomScale:'0.5'},{bloomScale:NaN}])assert.throws(()=>displaySettings(v));assert.equal(displayDefaults.bloomMethod,'svg');
});
test('Bloom menu has two methods, no experimental controls, and preserves soft-glow bypass behavior',()=>{
 let current=displaySettings();const items=()=>displayEffectItems(current,value=>{current=displaySettings(value,current);}).find(i=>i.label==='Bloom').children;
 assert.deepEqual(items().find(i=>i.label==='Method').children.map(i=>i.label),['Original SVG','SVG soft glow']);assert.equal(items().some(i=>['Glow resolution','SVG fallback active'].includes(i.label)),false);
 items().find(i=>i.label==='Method').children.find(i=>i.label==='SVG soft glow').action();assert.equal(current.bloomMethod,'svg-glow');assert.equal(items().find(i=>i.label==='Brightness threshold').disabled,true);assert.equal(bloomParameters({...current,bloomThreshold:1}).active,true);
 for(const v of[{enabled:false},{bloom:false},{bloomStrength:0},{bloomRadius:0}])assert.equal(bloomParameters(displaySettings(v,current)).active,false);
 items().find(i=>i.label==='Method').children.find(i=>i.label==='Original SVG').action();assert.equal(items().find(i=>i.label==='Brightness threshold').disabled,false);assert.equal(bloomParameters({...current,bloomThreshold:1}).active,false);
});
