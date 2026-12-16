import { packRgba } from './cells.js';

export class ColorCache {
  constructor(stage) {
    this.stage=stage;this.cache=new Map();this.epoch='';
    this.canvas=stage.ownerDocument.createElement('canvas');this.canvas.width=this.canvas.height=1;
    this.c=this.canvas.getContext('2d',{willReadFrequently:true});
    this.probe=stage.ownerDocument.createElement('span');this.probe.style.cssText='position:absolute;visibility:hidden;pointer-events:none';
    this.refresh();
  }
  refresh() {
    // Called on layout/theme changes, never for each cell or ordinary frame.
    const s=getComputedStyle(this.stage);this.foreground=s.color;this.background=s.backgroundColor;
    this.cache.clear();this.epoch=this.stage.getAttribute('style')+'|'+this.stage.dataset.theme;
  }
  resolve(value, background=false) {
    const key=(background?'b:':'f:')+value;
    if(this.cache.has(key))return this.cache.get(key);
    let css=value || (background?'transparent':this.foreground);
    if(/^#[0-9a-f]{6}$/i.test(css)) {
      const n=parseInt(css.slice(1),16),packed=packRgba(n>>>16,(n>>>8)&255,n&255);this.cache.set(key,packed);return packed;
    }
    if(/var\(|currentcolor|inherit|initial|unset/i.test(css)) {
      this.probe.style.color='';this.probe.style.backgroundColor='';
      this.probe.style[background?'backgroundColor':'color']=css;this.stage.append(this.probe);
      css=getComputedStyle(this.probe)[background?'backgroundColor':'color'];this.probe.remove();
    }
    const c=this.c;c.clearRect(0,0,1,1);c.fillStyle=background?'transparent':this.foreground;c.fillStyle=css;c.fillRect(0,0,1,1);
    const rgba=c.getImageData(0,0,1,1).data, packed=packRgba(...rgba);this.cache.set(key,packed);
    if(this.cache.size>8192)this.cache.clear();return packed;
  }
  base(){return this.resolve(this.background,true);}
}
