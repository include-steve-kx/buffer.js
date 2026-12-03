import { fontById, terminalGlyphs } from '../fonts.js';
import { fontStack } from '../typography.js';
import { texture2d } from './gl.js';

// Coverage is independent of foreground/background colors. Color-font glyphs
// use a separate, lazily allocated RGBA atlas with the same shelf coordinates.
export class GlyphAtlas {
  constructor(gl, document, typography, dpr, epoch) {
    this.gl = gl; this.typography = {...typography}; this.dpr = dpr;
    this.epoch=epoch;
    this.key = [typography.font, typography.size, typography.weight, dpr].join(':');
    this.size = Math.min(1024, gl.getParameter(gl.MAX_TEXTURE_SIZE)); this.layers = 4; this.capacity = Math.min(2048, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    this.glyphs = new Map(); this.x = 0; this.y = 0; this.shelf = 0; this.page = 0; this.builds = 0;
    this.scratch = document.createElement('canvas'); this.scratch.width = this.scratch.height = Math.max(256, Math.ceil(typography.size*dpr*8));
    const c = this.context = this.scratch.getContext('2d', { willReadFrequently: true }); if (!c) throw Error('Glyph rasterization unavailable.');
    c.font = `${typography.weight} ${typography.size*dpr}px ${fontStack(fontById(typography.font))}`;
    c.textBaseline = 'alphabetic'; c.fontKerning = 'none'; c.fillStyle = 'white';
    const m = c.measureText('Mg'); this.ascent = (m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent)/dpr;
    this.descent = (m.fontBoundingBoxDescent ?? m.actualBoundingBoxDescent)/dpr;
    this.texture = this.allocate(gl.R8); this.metadata = texture2d(gl, 4, this.capacity, gl.RGBA32F, gl.NEAREST);
    try {for (const char of terminalGlyphs) this.get(char);}catch(error){this.dispose();throw error;}
  }
  allocate(format) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, format, this.size, this.size, this.layers); return t;
  }
  get(char) {
    if (this.glyphs.has(char)) return this.glyphs.get(char);
    if (this.glyphs.size >= this.capacity) throw Error('The active glyph repertoire exceeds the atlas budget.');
    const gl = this.gl, c = this.context, m = c.measureText(char), pad = 2;
    const left = Math.floor(-m.actualBoundingBoxLeft)-pad, top = Math.floor(-m.actualBoundingBoxAscent)-pad;
    const w = Math.max(1, Math.ceil(m.actualBoundingBoxRight)-left+pad), h = Math.max(1, Math.ceil(m.actualBoundingBoxDescent)-top+pad);
    if (w > this.size || h > this.size || w > this.scratch.width || h > this.scratch.height) throw Error('Glyph exceeds the atlas dimensions.');
    if (this.x+w > this.size) { this.x = 0; this.y += this.shelf; this.shelf = 0; }
    if (this.y+h > this.size) { this.page++; this.x = this.y = this.shelf = 0; }
    if (this.page >= this.layers) throw Error('Glyph atlas is full. Use HTML for this repertoire.');
    c.clearRect(0,0,w,h); c.fillText(char,-left,-top);
    const data = c.getImageData(0,0,w,h).data, mask = new Uint8Array(w*h); let colored = false;
    for (let i = 0; i < mask.length; i++) { mask[i] = data[i*4+3]; if (mask[i] && (data[i*4] < 250 || data[i*4+1] < 250 || data[i*4+2] < 250)) colored = true; }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texture); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,this.x,this.y,this.page,w,h,1,gl.RED,gl.UNSIGNED_BYTE,mask);
    if (colored) {
      // Filter color-font edges in premultiplied form, just like the stage.
      for(let i=0;i<data.length;i+=4){const a=data[i+3]/255;data[i]=Math.round(data[i]*a);data[i+1]=Math.round(data[i+1]*a);data[i+2]=Math.round(data[i+2]*a);}
      this.colorTexture ??= this.allocate(gl.RGBA8); gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.colorTexture);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,this.x,this.y,this.page,w,h,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
    }
    const id = this.glyphs.size, meta = new Float32Array([left,top,w,h,this.x,this.y,this.page,colored?1:0,0,0,0,0,0,0,0,0]);
    gl.bindTexture(gl.TEXTURE_2D,this.metadata); gl.texSubImage2D(gl.TEXTURE_2D,0,0,id,4,1,gl.RGBA,gl.FLOAT,meta);
    this.glyphs.set(char,id); this.x += w; this.shelf = Math.max(this.shelf,h); this.builds++;
    return id;
  }
  get bytes() { return this.size*this.size*this.layers*(this.colorTexture?5:1)+4*this.capacity*16; }
  dispose() { if(this.disposed)return;this.disposed=true;this.glyphs.clear();if(this.epoch?.invalid)return;const g=this.gl;g.deleteTexture(this.texture);g.deleteTexture(this.colorTexture);g.deleteTexture(this.metadata); }
}
