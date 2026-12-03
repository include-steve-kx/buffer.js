import {coverageTiles,hexColor} from './cell-emission.js';

const profiles=new WeakMap();
export const invalidateGlyphProfiles=document=>profiles.delete(document);
export function glyphProfile(document,source,revision=0) {
  let cache=profiles.get(document);if(!cache){cache=new Map();profiles.set(document,cache);}
  const key=[source.fontFamily,source.fontSize,source.fontWeight,source.cellWidth,source.cellHeight,source.dpr,revision].join('|');
  if(cache.has(key)){const p=cache.get(key);cache.delete(key);cache.set(key,p);return p;}
  const profile=new GlyphProfile(document,source);cache.set(key,profile);if(cache.size>6)cache.delete(cache.keys().next().value);return profile;
}
class GlyphProfile {
  constructor(document,source) {
    this.source=source;this.entries=new Map();this.rasterizations=0;
    const probe=document.createElement('div'),marker=document.createElement('span');
    probe.style.cssText=`position:fixed;left:-10000px;top:0;visibility:hidden;white-space:pre;font-family:${source.fontFamily};font-size:${source.fontSize}px;font-weight:${source.fontWeight};line-height:${source.cellHeight}px;font-synthesis:none;font-kerning:none;`;
    probe.append(document.createTextNode('M'));marker.style.cssText='display:inline-block;width:0;height:0';probe.append(marker);document.body.append(probe);
    this.baseline=(marker.getBoundingClientRect().top-probe.getBoundingClientRect().top)*source.dpr;probe.remove();
    this.width=source.cellWidth*source.dpr;this.extentHeight=source.cellHeight*source.dpr;this.height=Math.max(1,Math.ceil(this.extentHeight));
    this.canvas=document.createElement('canvas');this.canvas.width=Math.ceil(this.width);this.canvas.height=this.height;
    this.context=this.canvas.getContext('2d',{willReadFrequently:true});if(!this.context)throw Error('Glyph coverage analysis is unavailable.');
    this.context.font=`${source.fontWeight} ${source.fontSize*source.dpr}px ${source.fontFamily}`;this.context.fontKerning='none';this.context.textBaseline='alphabetic';this.context.fillStyle='#fff';
  }
  get(character) {
    if(this.entries.has(character))return this.entries.get(character);
    if(this.entries.size>=4096)throw Error('Cell glow glyph cache is full.');
    let mask=new Float32Array(32);
    if(character!==' '&&character!=='\u00a0'){
      const c=this.context;c.clearRect(0,0,this.canvas.width,this.height);c.fillText(character,0,this.baseline);
      const pixels=c.getImageData(0,0,this.canvas.width,this.height).data,alpha=new Uint8Array(pixels.length/4);
      for(let i=0;i<alpha.length;i++)alpha[i]=pixels[i*4+3];
      mask=coverageTiles(alpha,this.canvas.width,this.height,this.width,4,8,this.extentHeight);this.rasterizations++;
    }
    const entry={index:this.entries.size,mask,mean:mask.reduce((a,b)=>a+b,0)/32};this.entries.set(character,entry);return entry;
  }
}

// Hex colors take the hot path. CSS expressions are resolved once per distinct
// value/theme, using a single tiny analysis surface rather than page readback.
export class CellColors {
  constructor(stage) {
    this.stage=stage;this.values=new Map();this.probe=stage.ownerDocument.createElement('span');
    this.probe.style.cssText='position:absolute;visibility:hidden;pointer-events:none';stage.append(this.probe);
    const canvas=stage.ownerDocument.createElement('canvas');canvas.width=canvas.height=1;this.context=canvas.getContext('2d',{willReadFrequently:true});this.slowReads=0;
    if(!this.context){this.probe.remove();throw Error('Color analysis is unavailable.');}
  }
  resolve(value,kind='color') {
    const key=kind+':'+value;if(this.values.has(key))return this.values.get(key);
    let result=hexColor(value??'');
    if(!result){
      this.probe.style.setProperty(kind,'');if(value)this.probe.style.setProperty(kind,value);
      const color=getComputedStyle(this.probe).getPropertyValue(kind),c=this.context;
      c.clearRect(0,0,1,1);c.fillStyle=color;c.fillRect(0,0,1,1);result=[...c.getImageData(0,0,1,1).data].map(v=>v/255);this.slowReads++;
    }
    if(this.values.size>=4096)this.values.clear();this.values.set(key,result);return result;
  }
  clear(){this.values.clear();}
  dispose(){this.probe.remove();this.values.clear();}
}
