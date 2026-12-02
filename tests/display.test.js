import test from 'node:test';
import assert from 'node:assert/strict';
import {displayDefaults,displaySettings,buildLensMap,lensOffset,displayToSource,sourceToDisplay} from '../src/display-model.js';

test('display defaults preserve the captured user configuration and validate independently before replacement',()=>{
 assert.deepEqual(displayDefaults,{enabled:true,led:true,ledStrength:.12,ledPitch:5,scanlines:true,scanlineStrength:.08,scanlinePitch:8,vignette:true,vignetteStrength:.3,fisheye:true,fisheyeStrength:.08});
 const next=displaySettings({fisheye:true,ledPitch:8});assert.equal(next.ledPitch,8);assert.equal(displayDefaults.ledPitch,5);
 for(const bad of[{led:'yes'},{ledPitch:3.5},{scanlinePitch:0},{fisheyeStrength:.36},{vignetteStrength:NaN},{unknown:1},null,[]])assert.throws(()=>displaySettings(bad));
 assert.deepEqual(displaySettings(),displayDefaults);
});
test('lens maps encode an opaque, bounded lookup with neutral edges and a neutral zero-strength field',()=>{
 const m=buildLensMap(1001,777,.35);assert.equal(m.data.length,129*129*4);
 for(let i=0;i<m.data.length;i+=4){assert.equal(m.data[i+3],255);assert.ok(m.data[i]>=0&&m.data[i]<=255);}
 for(const[x,y]of[[0,0],[1001,0],[0,777],[1001,777],[500.5,0],[0,388.5]])assert.deepEqual(lensOffset(m,x,y),{x:0,y:0});
 const flat=buildLensMap(1920,1080,0);for(let i=0;i<flat.data.length;i+=4){assert.equal(flat.data[i],128);assert.equal(flat.data[i+1],128);}
 assert.throws(()=>buildLensMap(0,1,.2));assert.throws(()=>buildLensMap(100,100,.9));
});
test('source and display conversions round-trip the quantized map at fractional coordinates and extreme aspect ratios',()=>{
 let checks=0;
 for(const[w,h]of[[1001,777],[390,844],[3840,2160],[4000,400],[320,2160]])for(const k of[.08,.18,.35]){
  const m=buildLensMap(w,h,k);
  for(let iy=0;iy<=10;iy++)for(let ix=0;ix<=10;ix++){
   const x=w*(ix+.13)/10.3,y=h*(iy+.17)/10.4,p=sourceToDisplay(m,x,y),q=displayToSource(m,p.x,p.y);
   assert.ok(Math.hypot(q.x-x,q.y-y)<.001,`${w}x${h} ${k} ${ix},${iy}`);checks++;
  }
 }
 assert.equal(checks,1815);
 assert.deepEqual(displayToSource(null,1.25,2.5),{x:1.25,y:2.5});assert.deepEqual(sourceToDisplay(null,-7,200),{x:-7,y:200});
});
test('fisheye moves off-center cells while retaining horizontal monotonicity, viewport edges and central alignment',()=>{
 const m=buildLensMap(1920,1080,.35),p=sourceToDisplay(m,480,270);assert.ok(p.x<480&&p.y<270);assert.deepEqual(displayToSource(m,960,540),{x:960,y:540});
 for(const y of[0,100,300,540,900,1080]){let last=-Infinity;for(let x=0;x<=1920;x+=2){const q=displayToSource(m,x,y);assert.ok(q.x>last);last=q.x;}}
});
