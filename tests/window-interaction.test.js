import test from "node:test";
import assert from "node:assert/strict";
import { resizeDirections, resizeCursor, resizeWindowBounds, windowResizeDirection, topWindowAt, windowPointerRegion } from "../src/window-interaction.js";
import { cursorForInteraction, cursorIcons } from "../playground/cursor.js";

const area = { x: 0, y: 2, width: 120, height: 50 }, bounds = { x: 20, y: 10, width: 60, height: 25 };
test("all eight resize directions keep the opposite edges anchored", () => {
  const expected = { n: [20,12,60,23], ne: [20,12,63,23], e: [20,10,63,25], se: [20,10,63,27], s: [20,10,60,27], sw: [23,10,57,27], w: [23,10,57,25], nw: [23,12,57,23] };
  for (const direction of resizeDirections) assert.deepEqual(Object.values(resizeWindowBounds(bounds,direction,3,2,area)),expected[direction]);
  assert.deepEqual(bounds,{ x:20,y:10,width:60,height:25 });
});
test("minimum sizes and desktop limits clamp the moving edge rather than move the opposite edge", () => {
  assert.deepEqual(resizeWindowBounds(bounds,"nw",1000,1000,area),{x:55,y:25,width:25,height:10});
  assert.deepEqual(resizeWindowBounds(bounds,"nw",-1000,-1000,area),{x:0,y:2,width:80,height:33});
  assert.deepEqual(resizeWindowBounds(bounds,"se",1000,1000,area),{x:20,y:10,width:100,height:42});
  assert.deepEqual(resizeWindowBounds(bounds,"se",-1000,-1000,area),{x:20,y:10,width:25,height:10});
  const tiny={x:0,y:2,width:12,height:6}; assert.deepEqual(resizeWindowBounds(tiny,"nw",20,20,tiny),tiny);
  for (const [direction,x,y] of [["bad",3,2],["se",NaN,2],["nw",2,Infinity]]) assert.deepEqual(resizeWindowBounds(bounds,direction,x,y,area),bounds);
});
test("frame picking distinguishes all corners and pixel strips from title and footer buttons", () => {
  const at=(x,y,h=20)=>windowResizeDirection(bounds,{fx:x,fy:y},h);
  assert.equal(at(20.5,10.5),"nw"); assert.equal(at(79.5,10.5),"ne");
  assert.equal(at(20.5,34.5),"sw"); assert.equal(at(79.5,34.5),"se");
  assert.equal(at(20.5,20),"w"); assert.equal(at(79.5,20),"e");
  assert.equal(at(50,10.1),"n"); assert.equal(at(50,34.9),"s");
  assert.equal(at(50,10.5),null); assert.equal(at(50,34.5),null);
  assert.equal(at(50,10.15,30),null); assert.equal(at(50,10.1,30),"n");
  for (const p of [[19.99,20],[80,20],[50,9.99],[50,35]]) assert.equal(at(...p),null);
});
test("only the foremost containing window owns a pointer and geometry changes are immediate", () => {
  const back={bounds}, front={bounds:{x:40,y:10,width:60,height:20}}, windows=[back,front];
  assert.equal(topWindowAt(windows,{x:50,y:15}),front); assert.equal(topWindowAt(windows,{x:22,y:15}),back);
  front.bounds.x=90; assert.equal(topWindowAt(windows,{x:50,y:15}),back);
  assert.equal(topWindowAt(windows,null),null); assert.equal(topWindowAt(windows,{x:0,y:0}),null);
});
test("resize cursors use four matching icons and stay fixed during captured drags", () => {
  const win={id:"w1",title:"Test"}, region={dragWindow:win,action:()=>{}};
  for (const direction of resizeDirections) {
    const cursor=resizeCursor(direction); assert.ok(cursorIcons[cursor]);
    assert.equal(cursorForInteraction({gesture:{kind:"resize",cursor},point:null,region:{cursor:"link"}}),cursor);
  }
  const r=windowPointerRegion(region,bounds,win,{x:20,y:10,fx:20.5,fy:10.5},20);
  assert.equal(r.resizeDirection,"nw"); assert.equal(r.cursor,"resize-nwse"); assert.equal(r.action,undefined); assert.equal(r.dragWindow,undefined);
  assert.equal(windowPointerRegion(region,bounds,win,{x:50,y:10,fx:50.5,fy:10.5},20),region);
});
