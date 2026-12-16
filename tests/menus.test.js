import test from 'node:test';
import assert from 'node:assert/strict';
import {Buffer} from '../src/index.js';
import {TextUI} from '../playground/text-ui.js';
import {GridMenus} from '../playground/menus.js';
import {themes} from '../src/themes.js';
const fixture=(width=100,height=40)=>{const ui=new TextUI(new Buffer(width,height)),menus=new GridMenus();ui.begin(themes.blue,null);return {ui,menus};};
const paint=(ui,menus,pointer=null)=>{ui.begin(themes.blue,pointer);menus.render(ui);};
const at=(m,index)=>({x:m.x+2,y:m.y+1+(index-m.offset)*m.pitch+.5});

test('overlapping cascades require explicit opening and Back returns to a usable parent without reopening',()=>{
 const {ui,menus}=fixture(27,30),chosen=[];
 menus.open([{label:'First',children:[{label:'First leaf',action:()=>chosen.push('first')}]},{label:'Second',children:[{label:'Second leaf',action:()=>chosen.push('second')}]}],0,1);
 paint(ui,menus);const point=at(menus.stack[0],0);
 menus.hover(point,ui);assert.equal(menus.stack.length,1);
 menus.hit(point.x,point.y,ui).action();paint(ui,menus,point);
 assert.equal(menus.stack.length,2);const child=menus.stack[1];assert.equal(child.back,true);
 const back=menus.hit(child.x+2,child.y+.5,ui);assert.equal(back.label,'Back');back.action();paint(ui,menus,point);
 assert.equal(menus.stack.length,1);assert.equal(menus.input,'keyboard');
 menus.key('ArrowDown',ui);menus.key('ArrowRight',ui);menus.key('Enter',ui);
 assert.deepEqual(chosen,['second']);assert.equal(menus.opened,false);
});

test('valid root openings cancel the host gesture once; invalid input and child openings do not',()=>{
 let cancelled=0;const menus=new GridMenus(()=>{}, {beforeOpen:()=>cancelled++});
 assert.throws(()=>menus.open(null,0,1));assert.equal(cancelled,0);
 menus.open([{label:'Root'}],0,1);assert.equal(cancelled,1);
 menus.open([{label:'Child'}],1,2,1);assert.equal(cancelled,1);
 menus.open([{label:'Replacement'}],0,1);assert.equal(cancelled,2);
});

test('live menu picking and hover replace reused item IDs before another paint',()=>{
 const {ui,menus}=fixture();const branch=[{label:'New branch',children:[{label:'New child'}]}];
 const bar={id:'bar-new',open:()=>menus.open(branch,20,1,0,'bar-new')};
 ui.region('bar-new','New',20,0,10,1,bar.open,{menuRoot:bar});menus.open([{label:'Old command'}],0,1);menus.render(ui);
 menus.hover({x:22,y:.5},ui);assert.equal(menus.stack[0].items[0].label,'New branch');
 menus.hover({x:22,y:2.5},ui);assert.equal(menus.stack[1].items[0].label,'New child');
 assert.equal(menus.hit(22,2.5,ui).menuOwner,menus.stack[0]);
});
test('stale painted callbacks cannot activate a replacement menu generation',()=>{
 const {ui,menus}=fixture();let oldCalls=0,newCalls=0;
 menus.open([{label:'Old',action:()=>oldCalls++}],2,2);paint(ui,menus);const old=ui.regions.find(r=>r.id==='menu-0-0');
 menus.open([{label:'New',action:()=>newCalls++}],2,2);old.action();assert.equal(oldCalls,0);assert.equal(menus.opened,true);
 menus.hit(4,3.5,ui).action();assert.equal(newCalls,1);assert.equal(menus.opened,false);
});
test('leaf, disabled, separator and border hover remove descendants and never invoke actions',()=>{
 const {ui,menus}=fixture();let calls=0;menus.open([{label:'Branch',children:[{label:'Nested'}]},{separator:true},{label:'Disabled',disabled:true,children:[{label:'No'}]},{label:'Command',action:()=>calls++}],3,3);paint(ui,menus);
 for(const i of [1,2,3]){menus.hover(at(menus.stack[0],0),ui);assert.equal(menus.stack.length,2);menus.hover(at(menus.stack[0],i),ui);assert.equal(menus.stack.length,1);}
 menus.hover(at(menus.stack[0],0),ui);menus.hover({x:menus.stack[0].x,y:menus.stack[0].y},ui);assert.equal(menus.stack.length,1);assert.equal(calls,0);
});
test('a selected child stays stable while crossing into adjacent left-opening menus',()=>{
 const {ui,menus}=fixture(70,30);menus.open([{label:'Parent',children:[{label:'Child',children:[{label:'Grandchild'}]}]}],68,2);paint(ui,menus);
 menus.hover(at(menus.stack[0],0),ui);assert.equal(menus.stack.length,2);assert.ok(menus.stack[1].x<menus.stack[0].x);
 menus.hover(at(menus.stack[1],0),ui);assert.equal(menus.stack.length,3);
 const top=menus.stack[2],p=at(top,0);assert.equal(menus.hit(p.x,p.y,ui).menuOwner,top);
 const count=menus.revision;for(let i=0;i<20;i++)menus.hover(p,ui);assert.equal(menus.revision,count);
});
test('keyboard selection and closing a child survive a stationary pointer and repaint',()=>{
 const {ui,menus}=fixture();menus.open([{label:'A',children:[{label:'Child'}]},{label:'B'}],3,3);paint(ui,menus);
 const p=at(menus.stack[0],0);menus.hover(p,ui);assert.equal(menus.stack.length,2);
 menus.key('ArrowLeft',ui);paint(ui,menus,p);assert.equal(menus.stack.length,1);
 ui.focus='menu-0-0';menus.key('ArrowDown',ui);paint(ui,menus,p);assert.equal(menus.stack[0].selected,1);assert.equal(ui.focus,'menu-0-1');
 const m=menus.stack[0];assert.equal(ui.buffer.get(m.x+2,m.y+1).backgroundColor,themes.blue.panel);
 menus.hover(p,ui);assert.equal(menus.stack.length,2);
});
test('scrolling, resizing and empty/all-disabled menus remain bounded and actionable',()=>{
 const {ui,menus}=fixture(32,14);let selected=-1;menus.open(Array.from({length:50},(_,i)=>({label:'Item '+i,action:()=>selected=i})),28,30);paint(ui,menus);
 for(let i=0;i<27;i++)menus.scroll(1);paint(ui,menus);const m=menus.stack[0];assert.equal(m.selected,27);assert.ok(m.offset>0);
 assert.ok(m.x>=0&&m.x+m.width<=ui.buffer.width);assert.ok(m.y+m.height<=ui.buffer.height);
 menus.hit(at(m,27).x,at(m,27).y,ui).action();assert.equal(selected,27);
 for(const items of [[],[{separator:true},{label:'No',disabled:true}]]){menus.open(items,1,1);paint(ui,menus);for(const key of ['ArrowRight','ArrowDown','ArrowUp','Enter',' '])assert.doesNotThrow(()=>menus.key(key,ui));assert.equal(menus.stack[0].selected,-1);assert.equal(menus.stack[0].offset,0);}
});
test('menus close safely when a resize cannot fit a legible surface',()=>{
 const {ui,menus}=fixture();menus.open([{label:'A',children:[{label:'Child'}]}],0,1);paint(ui,menus);menus.hover(at(menus.stack[0],0),ui);ui.buffer.resize(2,3);assert.doesNotThrow(()=>paint(ui,menus));assert.equal(menus.opened,false);
});
