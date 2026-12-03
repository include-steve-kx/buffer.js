import test from 'node:test';
import assert from 'node:assert/strict';
import {emissionBytes,emissionTile,emissionPaths} from '../src/svg-emission.js';
import {colorEmission} from '../src/cell-emission.js';
import {displaySettings,displayDefaults} from '../src/display-model.js';
test('SVG light input keeps pre-extracted white light with fractional coverage and alpha',()=>{const white=colorEmission([1,1,1,1],.25),black=colorEmission([0,0,0,1],.25);assert.deepEqual(emissionBytes(white,black,.1),[255,255,255,26]);assert.deepEqual(emissionBytes(black,black,0),[0,0,0,0]);const tile=emissionTile(white,black,new Float32Array(32).fill(.25));assert.equal(tile.length,128);assert.deepEqual([...tile.slice(0,4)],[255,255,255,64]);});
test('SVG scanline paths preserve color, alpha, separated runs and transparent gaps',()=>{const b=new Uint8ClampedArray([255,0,0,255,255,0,0,255,0,0,0,0,255,0,0,255,0,255,0,128]);const p=emissionPaths(b,5,0);assert.equal(p.size,2);assert.equal(p.get('255,0,0,255'),'M0 0h2v1H0zM3 0h1v1H3z');assert.equal(p.get('0,255,0,128'),'M4 0h1v1H4z');});
test('both SVG input methods validate without changing SVG defaults or old profiles',()=>{for(const method of['svg-bitmap','svg-cells'])assert.equal(displaySettings({bloomMethod:method}).bloomMethod,method);assert.equal(displaySettings({bloom:true}).bloomMethod,'svg');assert.equal(displayDefaults.bloomMethod,'svg');});
