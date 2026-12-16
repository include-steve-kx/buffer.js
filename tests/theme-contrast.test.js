import test from 'node:test';
import assert from 'node:assert/strict';
import {themes} from '../src/themes.js';
import {Buffer} from '../src/index.js';
import {ComputerUI} from '../computer/text-ui.js';

// Independent WCAG 2 relative-luminance calculation over the authored sRGB pair.
function luminance(color) {
  const rgb=color.slice(1).match(/../g).map(c=>parseInt(c,16)/255);
  return rgb.map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4).reduce((sum,c,i)=>sum+c*[0.2126,0.7152,0.0722][i],0);
}
const ratio=(a,b)=>(Math.max(luminance(a),luminance(b))+0.05)/(Math.min(luminance(a),luminance(b))+0.05);

test('overlay controls retain contrast helpers and readable text over light and dark cells',()=>{
  for(const t of Object.values(themes))for(const background of [t.panel,t.inputBackground]){
    const b=new Buffer(12,3),ui=new ComputerUI(b);b.setClearArgs(' ',t.inputForeground,background);b.clearAll();ui.begin(t,null);
    ui.button('overlay','Help',1,1,8,()=>{}, {overlay:true});
    const c=b.get(3,1);assert.equal(c.backgroundColor,background);assert.ok(ratio(c.color,c.backgroundColor)>=4.5);b.dispose();
  }
});

test('input, selection, callout and active-control pairs exceed 7:1 in every theme',()=>{
  assert.equal(ratio('#ffffff','#000000'),21);
  for(const[id,t]of Object.entries(themes))for(const[label,a,b]of [
    ['input',t.inputForeground,t.inputBackground],['highlight',t.highlightForeground,t.highlightBackground],
    ['active controls',t.panel,t.selected],['input boundary',t.inputBackground,t.panel],
    ['selection boundary',t.highlightBackground,t.inputBackground],
  ])assert.ok(ratio(a,b)>=7,`${id} ${label}: ${ratio(a,b)}`);
});

test('highlight fills emit less light than panels and bright accents never fill editors',()=>{
  for(const[id,t]of Object.entries(themes)){
    assert.ok(luminance(t.highlightBackground)<luminance(t.panel),id);
    assert.ok(luminance(t.inputBackground)<0.05,id);
    assert.notEqual(t.inputBackground,t.accent,id);
  }
});

test('single-line and multiline fields share readable normal, focused, selection and caret colors',()=>{
  for(const[id,t]of Object.entries(themes))for(const multiline of [false,true]){
    const b=new Buffer(36,12),ui=new ComputerUI(b),value=multiline?'HELLO\nWORLD':'HELLO';
    const paint=(focused,start=0,end=0)=>{ui.begin(t,null);ui.focus=focused?'field':null;ui.edit=focused?{id:'field',start,end,active:end}:null;ui.input('field','Field',value,2,2,26,()=>{}, {multiline,height:6});};
    for(const focused of [false,true]){
      paint(focused,4,4);const c=b.get(3,2);assert.deepEqual([c.c,c.color,c.backgroundColor],['H',t.inputForeground,t.inputBackground],id);
    }
    paint(true,0,3);
    for(let x=0;x<3;x++){const c=b.get(3+x,2);assert.deepEqual([c.c,c.color,c.backgroundColor],['HEL'[x],t.highlightForeground,t.highlightBackground],id);}
    assert.equal(b.get(6,2).backgroundColor,t.inputBackground,id);
    paint(true,3,3);const caret=b.get(6,2);assert.deepEqual([caret.c,caret.color,caret.backgroundColor],['L',t.inputBackground,t.inputForeground],id);
    assert.equal(b.get(3,2).backgroundColor,t.inputBackground,id);
    b.dispose();
  }
});
