import {cellVertex,cellSourceShader,cellBlurShader,cellOutputShader} from './cell-bloom-shaders.js';
import {colorEmission,overColor,cellBlurKernel} from './cell-emission.js';
import {glyphProfile,CellColors,invalidateGlyphProfiles} from './cell-glyphs.js';

// Only light is rendered here. Sharp text stays in its original HTML tree.
// The inputs are final visible cells, never a screenshot or DOM image texture.
export class CellBloom {
  constructor(stage,presentation,textureLayer,source,onFailure) {
    this.stage=stage;this.presentation=presentation;this.source=source;this.onFailure=onFailure;
    this.textures=[];this.targets=[];this.programs=[];this.uploadedGlyphs=new Set();this.pairs=new Map();this.revision=0;
    this.stats={frames:0,changedCells:0,inspectedCells:0,uploadedBytes:0,uploads:0,glyphRasterizations:0,modelCpuMs:0,submitCpuMs:0,targetBuilds:0,screenPixelReads:0};
    this.canvas=stage.ownerDocument.createElement('canvas');this.canvas.className='terminal-cell-glow';this.canvas.setAttribute('aria-hidden','true');
    this.originalIsolation=stage.style.isolation;
    try {
      if(!CSS.supports('mix-blend-mode','plus-lighter'))throw Error('Additive display compositing is unavailable.');
      const gl=this.gl=this.canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false});
      if(!gl||!gl.getExtension('EXT_color_buffer_float'))throw Error('WebGL2 floating-point glow buffers are unavailable.');
      this.textureLimit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
      this.colors=new CellColors(stage);
      this.emit=this.program(cellSourceShader,['foreground','background','glyphs','coverage','lens','geometry','screen','grid','tile','lensScale','underlay']);
      this.blur=this.program(cellBlurShader,['image','stepSize','kernel[0]','count']);
      this.output=this.program(cellOutputShader,['image','strength']);
      this.lensTexture=this.texture(1,1,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([128,128,0,255]),true);
      this.lost=event=>{event.preventDefault();this.fail('The glow graphics context was lost.');};this.canvas.addEventListener('webglcontextlost',this.lost);
      this.fontLoaded=()=>{invalidateGlyphProfiles(stage.ownerDocument);this.revision++;if(this.config)this.syncCells();};stage.ownerDocument.fonts.addEventListener('loadingdone',this.fontLoaded);
      stage.style.isolation='isolate';stage.insertBefore(this.canvas,textureLayer);
    } catch(error) {this.dispose();throw error;}
  }
  program(fragment,names) {
    const gl=this.gl,shaders=[];
    for(const[type,code]of[[gl.VERTEX_SHADER,cellVertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);gl.shaderSource(shader,code);gl.compileShader(shader);shaders.push(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){const reason=gl.getShaderInfoLog(shader);shaders.forEach(s=>gl.deleteShader(s));throw Error(reason);}
    }
    const program=gl.createProgram();shaders.forEach(s=>gl.attachShader(program,s));gl.linkProgram(program);shaders.forEach(s=>gl.deleteShader(s));
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)){const reason=gl.getProgramInfoLog(program);gl.deleteProgram(program);throw Error(reason);}
    this.programs.push(program);return{program,uniforms:Object.fromEntries(names.map(name=>[name,gl.getUniformLocation(program,name)]))};
  }
  texture(width,height,internal,format,type,data=null,linear=false) {
    const gl=this.gl,texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,linear?gl.LINEAR:gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,linear?gl.LINEAR:gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,internal,width,height,0,format,type,data);this.textures.push(texture);return texture;
  }
  removeTexture(texture){if(!texture)return;this.gl.deleteTexture(texture);this.textures=this.textures.filter(t=>t!==texture);}
  target(width,height) {
    const gl=this.gl,texture=this.texture(width,height,gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT,null,true),framebuffer=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){gl.deleteFramebuffer(framebuffer);throw Error('A floating-point glow target could not be created.');}
    const result={texture,framebuffer};this.targets.push(result);return result;
  }
  releaseTargets(){for(const t of this.targets){this.gl.deleteFramebuffer(t.framebuffer);this.removeTexture(t.texture);}this.targets=[];}
  configure(config){this.config=config;return this.syncCells();}
  syncCells(changedRows=null) {
    if(this.destroyed||!this.config)return false;
    const begin=performance.now();
    try {
      const s=this.source();if(!s||s.buffer.width!==s.cols||s.buffer.height!==s.rows)return true;
      const gl=this.gl,c=this.config,settings=c.settings,detail=settings.bloomMethod==='cell-detail',dx=detail?4:1,dy=detail?8:1;
      const fieldWidth=Math.max(1,Math.ceil(c.width/s.cellWidth*dx)),fieldHeight=Math.max(1,Math.ceil(c.height/s.cellHeight*dy)),limit=this.textureLimit;
      if(Math.max(fieldWidth,fieldHeight,s.cols,s.rows)>limit)throw Error('The glow map exceeds this graphics device’s texture limit.');
      const profileKey=[s.fontFamily,s.fontSize,s.fontWeight,s.cellWidth,s.cellHeight,s.dpr,this.revision].join('|');
      let force=false,redraw=false;
      if(profileKey!==this.profileKey){this.profileKey=profileKey;this.profile=glyphProfile(this.stage.ownerDocument,s,this.revision);this.uploadedGlyphs.clear();force=true;}
      const atlasKey=dx+':'+dy;
      if(this.atlasKey!==atlasKey){this.atlasKey=atlasKey;this.removeTexture(this.atlas);this.atlas=this.texture(64*dx,64*dy,gl.R32F,gl.RED,gl.FLOAT);this.uploadedGlyphs.clear();force=true;}
      const gridKey=[s.cols,s.rows].join(':');
      if(gridKey!==this.gridKey){
        this.gridKey=gridKey;for(const t of[this.frontTexture,this.backTexture,this.idTexture])this.removeTexture(t);
        const n=s.cols*s.rows;this.front=new Float32Array(n*4);this.back=new Float32Array(n*4);this.ids=new Uint16Array(n);this.characters=new Array(n);this.frontColors=new Array(n);this.backColors=new Array(n);
        this.frontTexture=this.texture(s.cols,s.rows,gl.RGBA32F,gl.RGBA,gl.FLOAT);this.backTexture=this.texture(s.cols,s.rows,gl.RGBA32F,gl.RGBA,gl.FLOAT);this.idTexture=this.texture(s.cols,s.rows,gl.R16UI,gl.RED_INTEGER,gl.UNSIGNED_SHORT);force=true;
      }
      const fieldKey=fieldWidth+':'+fieldHeight;
      if(fieldKey!==this.fieldKey){this.fieldKey=fieldKey;this.releaseTargets();this.canvas.width=fieldWidth;this.canvas.height=fieldHeight;this.light=this.target(fieldWidth,fieldHeight);this.temp=this.target(fieldWidth,fieldHeight);this.stats.targetBuilds++;redraw=true;}
      const colorEpoch=this.stage.getAttribute('style')+'|'+this.stage.dataset.theme+'|'+this.presentation.style.backgroundColor;
      if(colorEpoch!==this.colorEpoch){
        this.colorEpoch=colorEpoch;this.colors.clear();this.pairs.clear();
        const style=getComputedStyle(this.presentation);this.underColor=this.colors.resolve(style.backgroundColor,'background-color');this.defaultForeground=getComputedStyle(this.stage).color;force=true;
      }
      if(settings.bloomThreshold!==this.threshold){this.threshold=settings.bloomThreshold;this.pairs.clear();force=true;}
      if(c.map!==this.map){this.map=c.map;gl.bindTexture(gl.TEXTURE_2D,this.lensTexture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,c.map?.size??1,c.map?.size??1,0,gl.RGBA,gl.UNSIGNED_BYTE,c.map?.data??new Uint8Array([128,128,0,255]));redraw=true;}
      const uniformKey=[fieldKey,profileKey,s.gapX,s.gapY,s.menuInset,s.menuRowHeight,settings.bloomRadius,settings.bloomStrength,c.width,c.height,c.dpr,atlasKey].join(':');
      if(uniformKey!==this.uniformKey){this.uniformKey=uniformKey;this.kernelX=cellBlurKernel(Math.max(.01,settings.bloomRadius*fieldWidth/(c.width*c.dpr)));this.kernelY=cellBlurKernel(Math.max(.01,settings.bloomRadius*fieldHeight/(c.height*c.dpr)));redraw=true;}
      const rows=force?Array.from({length:s.rows},(_,y)=>y):changedRows??[],colorSpans=[],idSpans=[];
      for(const y of rows){
        if(y<0||y>=s.rows)continue;let colorMin=s.cols,colorMax=-1,idMin=s.cols,idMax=-1;
        for(let x=0;x<s.cols;x++){
          const index=x+y*s.cols,p=s.buffer.b[y][x],fg=p.color||this.defaultForeground,bg=p.backgroundColor||'transparent';this.stats.inspectedCells++;
          const glyphChanged=force||this.characters[index]!==p.c,colorChanged=force||this.frontColors[index]!==fg||this.backColors[index]!==bg;
          if(!glyphChanged&&!colorChanged)continue;this.stats.changedCells++;
          if(glyphChanged){
            const before=this.profile.rasterizations,entry=this.profile.get(p.c);this.stats.glyphRasterizations+=this.profile.rasterizations-before;
            if(!this.uploadedGlyphs.has(entry.index)){
              gl.bindTexture(gl.TEXTURE_2D,this.atlas);gl.texSubImage2D(gl.TEXTURE_2D,0,(entry.index%64)*dx,Math.floor(entry.index/64)*dy,dx,dy,gl.RED,gl.FLOAT,detail?entry.mask:new Float32Array([entry.mean]));this.uploadedGlyphs.add(entry.index);
              this.stats.uploads++;this.stats.uploadedBytes+=dx*dy*4;
            }
            this.ids[index]=entry.index;this.characters[index]=p.c;idMin=Math.min(idMin,x);idMax=x;
          }
          if(colorChanged){
            const key=fg+'|'+bg;let pair=this.pairs.get(key);
            if(!pair){const background=overColor(this.colors.resolve(bg,'background-color'),this.underColor),foreground=overColor(this.colors.resolve(fg),background);pair={front:new Float32Array(colorEmission(foreground,this.threshold)),back:new Float32Array(colorEmission(background,this.threshold))};if(this.pairs.size>=4096)this.pairs.clear();this.pairs.set(key,pair);}
            this.front.set(pair.front,index*4);this.back.set(pair.back,index*4);this.frontColors[index]=fg;this.backColors[index]=bg;colorMin=Math.min(colorMin,x);colorMax=x;
          }
        }
        if(colorMax>=colorMin)colorSpans.push({y,min:colorMin,max:colorMax});if(idMax>=idMin)idSpans.push({y,min:idMin,max:idMax});
      }
      this.upload(this.frontTexture,this.front,gl.RGBA,gl.FLOAT,4,colorSpans,s);this.upload(this.backTexture,this.back,gl.RGBA,gl.FLOAT,4,colorSpans,s);this.upload(this.idTexture,this.ids,gl.RED_INTEGER,gl.UNSIGNED_SHORT,1,idSpans,s);
      this.current=s;this.stats.modelCpuMs+=performance.now()-begin;
      if(redraw||force||colorSpans.length||idSpans.length)this.draw();
      return true;
    }catch(error){this.fail(error.message);return false;}
  }
  upload(texture,data,format,type,components,spans,source) {
    if(!spans.length)return;const gl=this.gl;gl.bindTexture(gl.TEXTURE_2D,texture);
    const full=spans.length>source.rows/2;
    if(full){gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,source.cols,source.rows,format,type,data);this.stats.uploadedBytes+=data.byteLength;this.stats.uploads++;}
    else{
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH,source.cols);
      for(const span of spans){gl.pixelStorei(gl.UNPACK_SKIP_PIXELS,span.min);gl.pixelStorei(gl.UNPACK_SKIP_ROWS,span.y);gl.texSubImage2D(gl.TEXTURE_2D,0,span.min,span.y,span.max-span.min+1,1,format,type,data);this.stats.uploads++;this.stats.uploadedBytes+=(span.max-span.min+1)*components*data.BYTES_PER_ELEMENT;}
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH,0);gl.pixelStorei(gl.UNPACK_SKIP_PIXELS,0);gl.pixelStorei(gl.UNPACK_SKIP_ROWS,0);
    }
  }
  bind(texture,unit,uniform){const gl=this.gl;gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(uniform,unit);}
  draw() {
    const begin=performance.now(),gl=this.gl,s=this.current,c=this.config,w=this.canvas.width,h=this.canvas.height;
    gl.viewport(0,0,w,h);gl.disable(gl.BLEND);gl.bindFramebuffer(gl.FRAMEBUFFER,this.light.framebuffer);gl.useProgram(this.emit.program);
    const u=this.emit.uniforms;
    [[this.frontTexture,'foreground'],[this.backTexture,'background'],[this.idTexture,'glyphs'],[this.atlas,'coverage'],[this.lensTexture,'lens']].forEach(([texture,name],i)=>this.bind(texture,i,u[name]));
    gl.uniform4f(u.geometry,s.cellWidth,s.cellHeight,s.gapX,s.gapY);gl.uniform4f(u.screen,c.width,c.height,s.menuRowHeight,s.menuInset);gl.uniform2i(u.grid,s.cols,s.rows);gl.uniform2i(u.tile,c.settings.bloomMethod==='cell-detail'?4:1,c.settings.bloomMethod==='cell-detail'?8:1);gl.uniform1f(u.lensScale,c.map?.scale??0);gl.uniform4fv(u.underlay,colorEmission(this.underColor,this.threshold));gl.drawArrays(gl.TRIANGLES,0,3);
    gl.useProgram(this.blur.program);const b=this.blur.uniforms;
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.temp.framebuffer);this.bind(this.light.texture,0,b.image);gl.uniform2f(b.stepSize,1/w,0);gl.uniform2fv(b['kernel[0]'],this.kernelX);gl.uniform1i(b.count,this.kernelX.length/2);gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.light.framebuffer);this.bind(this.temp.texture,0,b.image);gl.uniform2f(b.stepSize,0,1/h);gl.uniform2fv(b['kernel[0]'],this.kernelY);gl.uniform1i(b.count,this.kernelY.length/2);gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.useProgram(this.output.program);this.bind(this.light.texture,0,this.output.uniforms.image);gl.uniform1f(this.output.uniforms.strength,c.settings.bloomStrength);gl.drawArrays(gl.TRIANGLES,0,3);
    this.stats.frames++;this.stats.submitCpuMs+=performance.now()-begin;
  }
  fail(reason){if(this.destroyed)return;const callback=this.onFailure;this.dispose();callback(reason);}
  dispose(){
    if(this.destroyed)return;this.destroyed=true;
    if(this.lost)this.canvas.removeEventListener('webglcontextlost',this.lost);if(this.fontLoaded)this.stage.ownerDocument.fonts.removeEventListener('loadingdone',this.fontLoaded);
    this.canvas.remove();this.colors?.dispose();if(this.stage.style.isolation==='isolate')this.stage.style.isolation=this.originalIsolation;
    if(this.gl){this.releaseTargets();for(const t of this.textures)this.gl.deleteTexture(t);for(const p of this.programs)this.gl.deleteProgram(p);this.textures=[];this.gl.getExtension('WEBGL_lose_context')?.loseContext();}
  }
}
