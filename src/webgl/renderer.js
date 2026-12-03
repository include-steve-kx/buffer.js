import { CellTable, gaussianKernel } from './cells.js';
import { GlyphAtlas } from './atlas.js';
import { ColorCache } from './colors.js';
import { program, texture2d, GpuTimer } from './gl.js';
import { cellVertex, cellFragment, fullVertex, warpFragment, brightFragment, blurFragment, outputFragment } from './shaders.js';
import { bloomParameters } from '../display-model.js';

const budget=256*1024*1024;
export class WebGLCellRenderer {
  constructor(canvas,stage) {
    this.canvas=canvas;this.stage=stage;this.targets={};this.invalid=true;this.profiling=false;
    this.contextEpoch={invalid:false};
    // Blink rounds vertical text origins to CSS pixels. WebKit/Gecko retain
    // fractional baselines. Cell geometry itself stays continuous in all cases.
    this.snapTextY=/(?:HeadlessChrome|Chrome|Chromium|Edg)\//.test(stage.ownerDocument.defaultView.navigator.userAgent);
    const gl=this.gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false});
    if(!gl)throw Error('WebGL2 is unavailable.');
    this.stats={frames:0,draws:0,uploads:0,uploadBytes:0,changedCells:0,fullUploads:0,atlasBuilds:0,reallocations:0,rendererCpuMs:0,packCpuMs:0,submitCpuMs:0};
    try {
      this.maxTexture=gl.getParameter(gl.MAX_TEXTURE_SIZE);this.maxViewport=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
      this.float=!!gl.getExtension('EXT_color_buffer_float');this.timer=new GpuTimer(gl);
      this.vao=gl.createVertexArray();this.colors=new ColorCache(stage);
      this.cellsProgram=program(gl,cellVertex,cellFragment);this.warpProgram=program(gl,fullVertex,warpFragment);
      this.brightProgram=program(gl,fullVertex,brightFragment);this.blurProgram=program(gl,fullVertex,blurFragment);
      this.outputProgram=program(gl,fullVertex,outputFragment);
      this.lens=texture2d(gl,129,129);this.emptyGlow=texture2d(gl,1,1);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
    }catch(error){this.dispose();throw error;}
  }
  prepareTypography(value,dpr) {
    const key=[value.font,value.size,value.weight,dpr].join(':');
    if(this.atlas?.key===key)return null;
    let atlas;
    try {const start=performance.now();atlas=new GlyphAtlas(this.gl,this.stage.ownerDocument,value,dpr,this.contextEpoch);this.stats.atlasBuildCpuMs=performance.now()-start;this.checkMemory(atlas.bytes);return atlas;}
    catch(e){atlas?.dispose();throw e;}
  }
  commitTypography(atlas) {
    if(!atlas)return;
    if(atlas.epoch!==this.contextEpoch){const value=atlas.typography;atlas.dispose();atlas=this.prepareTypography(value,this.geometry?.dpr??atlas.dpr);if(!atlas)return;}
    this.atlas?.dispose();this.atlas=atlas;this.stats.atlasBuilds++;
    if(this.table)this.table.full=true;this.invalidate();
  }
  layout(layout) {
    const gl=this.gl,w=Math.max(1,Math.round(layout.width*layout.dpr)),h=Math.max(1,Math.round(layout.height*layout.dpr));
    if(w>this.maxTexture||h>this.maxTexture||w>this.maxViewport[0]||h>this.maxViewport[1])throw Error('Drawing buffer exceeds GPU limits.');
    if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}
    this.geometry=layout;this.width=w;this.height=h;
    if(!this.table||this.table.width!==layout.cols||this.table.height!==layout.rows){
      gl.deleteTexture(this.cellTexture);this.table=new CellTable(layout.cols,layout.rows);
      this.cellTexture=texture2d(gl,Math.max(1,layout.cols),Math.max(1,layout.rows),gl.RGBA32UI,gl.NEAREST);this.stats.reallocations++;
    }
    if(this.atlas&&this.atlas.dpr!==layout.dpr)this.commitTypography(this.prepareTypography(this.atlas.typography,layout.dpr));
    this.colors.refresh();this.invalidate();
  }
  invalidate(){this.invalid=true;}
  refreshColors(){this.colors.refresh();if(this.table)this.table.full=true;this.invalidate();}
  get memoryBytes(){return (this.atlas?.bytes??0)+(this.table?.data.byteLength??0)+Object.values(this.targets).reduce((n,t)=>n+t.bytes,0);}
  checkMemory(extra=0){if(this.memoryBytes+extra>budget)throw Error('Renderer exceeds its 256 MiB GPU allocation budget.');}
  target(name,w,h,floating=false){
    const gl=this.gl,format=floating&&this.float?gl.RGBA16F:gl.RGBA8,old=this.targets[name];
    if(old&&old.w===w&&old.h===h&&old.format===format)return old;
    this.releaseTarget(name);const bytes=w*h*(format===gl.RGBA16F?8:4);this.checkMemory(bytes);
    const t={w,h,format,bytes,texture:texture2d(gl,w,h,format),fbo:gl.createFramebuffer()};this.targets[name]=t;
    gl.bindFramebuffer(gl.FRAMEBUFFER,t.fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t.texture,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
      this.releaseTarget(name);
      if(floating&&this.float){this.float=false;return this.target(name,w,h,false);}
      throw Error('Unsupported framebuffer format.');
    }
    this.stats.reallocations++;return t;
  }
  releaseTarget(name){const t=this.targets[name];if(t){this.gl.deleteTexture(t.texture);this.gl.deleteFramebuffer(t.fbo);delete this.targets[name];}}
  bindTexture(unit,texture,target=this.gl.TEXTURE_2D){const gl=this.gl;gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(target,texture);}
  destination(target){const gl=this.gl;gl.bindFramebuffer(gl.FRAMEBUFFER,target?.fbo??null);gl.viewport(0,0,target?.w??this.width,target?.h??this.height);}
  pass(p,target,setup,label){
    const gl=this.gl;this.destination(target);gl.disable(gl.BLEND);gl.useProgram(p.p);setup(p.u);
    if(this.profiling)this.timer.begin(label);gl.drawArrays(gl.TRIANGLES,0,3);if(this.profiling)this.timer.end();
  }
  drawCells(target){
    const gl=this.gl,{u}=this.cellsProgram,l=this.geometry,a=this.atlas;
    this.destination(target);gl.clearColor(...this.baseColor);gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(this.cellsProgram.p);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    this.bindTexture(0,this.cellTexture);this.bindTexture(1,a.metadata);this.bindTexture(2,a.texture,gl.TEXTURE_2D_ARRAY);this.bindTexture(3,a.colorTexture??a.texture,gl.TEXTURE_2D_ARRAY);
    gl.uniform1i(u.uCells,0);gl.uniform1i(u.uMeta,1);gl.uniform1i(u.uAtlas,2);gl.uniform1i(u.uColorAtlas,3);gl.uniform1i(u.uColumns,l.cols);
    gl.uniform2f(u.uCssSize,l.width,l.height);gl.uniform2f(u.uGap,l.gapX,l.gapY);gl.uniform4f(u.uLayout,l.cellWidth,l.cellHeight,l.menuInset,l.menuRowHeight);
    gl.uniform1f(u.uDpr,a.dpr);gl.uniform1f(u.uAtlasSize,a.size);gl.uniform1f(u.uBaseline,l.baseline??((l.cellHeight-a.ascent-a.descent)/2+a.ascent));
    gl.uniform1i(u.uSnapTextY,this.snapTextY?1:0);
    if(this.profiling)this.timer.begin('glyphs');gl.drawArraysInstanced(gl.TRIANGLES,0,6,l.cols*l.rows*2);if(this.profiling)this.timer.end();
  }
  present(buffer,dirtyRows,settings,map){
    const start=performance.now(),gl=this.gl,l=this.geometry;
    buffer.stats.changedLines=0;buffer.stats.frames++;this.stats.frames++;
    if(!l||!(l.width>0&&l.height>0)||!this.atlas||gl.isContextLost())return;
    if(this.table.full)buffer.invalidate();
    const packStart=performance.now(),update=this.table.update(buffer,dirtyRows,c=>this.atlas.get(c),(v,b)=>this.colors.resolve(v,b));
    this.stats.packCpuMs=performance.now()-packStart;this.stats.changedCells=update.changed;buffer.stats.changedLines=update.changedRows;
    if(update.changed){
      this.bindTexture(0,this.cellTexture);gl.pixelStorei(gl.UNPACK_ALIGNMENT,4);
      if(update.full){gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,l.cols,l.rows,gl.RGBA_INTEGER,gl.UNSIGNED_INT,this.table.data);this.stats.uploadBytes+=this.table.data.byteLength;this.stats.uploads++;this.stats.fullUploads++;}
      else for(const s of update.spans){const offset=(s.x+s.y*l.cols)*4;gl.texSubImage2D(gl.TEXTURE_2D,0,s.x,s.y,s.length,1,gl.RGBA_INTEGER,gl.UNSIGNED_INT,this.table.data.subarray(offset,offset+s.length*4));this.stats.uploadBytes+=s.length*16;this.stats.uploads++;}
    }
    dirtyRows.clear();
    if(!update.changed&&!this.invalid){this.stats.rendererCpuMs=performance.now()-start;this.stats.submitCpuMs=0;return;}
    const submit=performance.now();gl.bindVertexArray(this.vao);
    const packed=this.colors.base(),alpha=(packed>>>24)/255;this.baseColor=[(packed&255)/255*alpha,((packed>>>8)&255)/255*alpha,((packed>>>16)&255)/255*alpha,alpha];
    const bloom=bloomParameters(settings,l.dpr),lens=settings.enabled&&map;
    const masks=settings.enabled&&(settings.led&&settings.ledStrength||settings.scanlines&&settings.scanlineStrength||settings.vignette&&settings.vignetteStrength);
    if(!bloom.active){this.releaseTarget('glowA');this.releaseTarget('glowB');}
    if(!lens)this.releaseTarget('warped');
    if(!bloom.active&&!lens&&!masks){this.releaseTarget('source');this.drawCells(null);}
    else{
      let source=this.target('source',this.width,this.height);this.drawCells(source);
      if(lens){
        if(this.uploadedMap!==map){this.bindTexture(1,this.lens);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,map.size,map.size,gl.RGBA,gl.UNSIGNED_BYTE,map.data);this.uploadedMap=map;}
        const warped=this.target('warped',this.width,this.height);
        this.pass(this.warpProgram,warped,u=>{this.bindTexture(0,source.texture);this.bindTexture(1,this.lens);gl.uniform1i(u.uSource,0);gl.uniform1i(u.uLens,1);gl.uniform2f(u.uCssSize,l.width,l.height);gl.uniform1f(u.uScale,map.scale);},'fisheye');source=warped;
      }
      let glow=null;
      if(bloom.active){
        const scale=settings.bloomRadius>4?2:1,w=Math.ceil(this.width/scale),h=Math.ceil(this.height/scale),a=this.target('glowA',w,h,true),b=this.target('glowB',w,h,true);
        this.pass(this.brightProgram,a,u=>{this.bindTexture(0,source.texture);gl.uniform1i(u.uSource,0);gl.uniform2f(u.uResolution,this.width,this.height);gl.uniform1f(u.uThreshold,settings.bloomThreshold);gl.uniform1i(u.uSoft,settings.bloomMethod==='svg-glow'?1:0);gl.uniform1i(u.uDownsample,scale===2?1:0);},'bright');
        if(this.kernelKey!==settings.bloomRadius/scale){this.kernelKey=settings.bloomRadius/scale;this.kernel=gaussianKernel(this.kernelKey);}
        for(const [input,output,dx,dy,label] of [[a,b,1/w,0,'blurX'],[b,a,0,1/h,'blurY']])this.pass(this.blurProgram,output,u=>{this.bindTexture(0,input.texture);gl.uniform1i(u.uSource,0);gl.uniform2f(u.uDirection,dx,dy);gl.uniform1fv(u.uWeights,this.kernel.weights);gl.uniform1fv(u.uOffsets,this.kernel.offsets);gl.uniform1i(u.uCount,this.kernel.count);},label);
        glow=a;
      }
      this.pass(this.outputProgram,null,u=>{
        this.bindTexture(0,source.texture);this.bindTexture(1,glow?.texture??this.emptyGlow);gl.uniform1i(u.uSource,0);gl.uniform1i(u.uGlow,1);gl.uniform1f(u.uBloom,bloom.active?bloom.strength:0);
        gl.uniform2f(u.uResolution,this.width,this.height);gl.uniform1f(u.uLed,settings.enabled&&settings.led?settings.ledStrength:0);gl.uniform1f(u.uLedPitch,settings.ledPitch);
        gl.uniform1f(u.uScan,settings.enabled&&settings.scanlines?settings.scanlineStrength:0);gl.uniform1f(u.uScanPitch,settings.scanlinePitch);gl.uniform1f(u.uVignette,settings.enabled&&settings.vignette?settings.vignetteStrength:0);
      },'output');
    }
    this.invalid=false;this.stats.draws++;this.stats.submitCpuMs=performance.now()-submit;this.stats.rendererCpuMs=performance.now()-start;
    if(this.profiling)this.timer.poll();
  }
  abandon(){
    // Context loss already freed the GPU objects. Deleting their stale handles
    // after restoration would itself produce INVALID_OPERATION.
    this.disposed=true;this.contextEpoch.invalid=true;if(this.timer){this.timer.pending=[];this.timer.active=null;}this.atlas?.glyphs.clear();this.atlas=null;this.table=null;this.targets={};this.gl=null;
  }
  dispose(){
    const gl=this.gl;if(this.disposed||!gl)return;if(gl.isContextLost()){this.abandon();return;}this.disposed=true;this.timer?.clear();this.atlas?.dispose();
    for(const name of Object.keys(this.targets))this.releaseTarget(name);
    for(const p of [this.cellsProgram,this.warpProgram,this.brightProgram,this.blurProgram,this.outputProgram])if(p)gl.deleteProgram(p.p);
    for(const t of [this.cellTexture,this.lens,this.emptyGlow])if(t)gl.deleteTexture(t);
    gl.deleteVertexArray(this.vao);
    this.contextEpoch.invalid=true;this.atlas=this.table=this.cellTexture=this.lens=this.emptyGlow=this.vao=null;
  }
}
