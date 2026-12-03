import { bloomShader } from './bloom-shaders.js';
import { gaussianKernel, bloomPyramid } from './bloom-kernels.js';

export function nativeBloomSupported(scope=globalThis) {
  return !!(scope.navigator?.gpu && scope.HTMLCanvasElement && 'content' in scope.HTMLCanvasElement.prototype && scope.GPUQueue?.prototype.drawElementImageToTexture);
}

// HTML remains the glyph renderer. The browser snapshots that exact DOM into
// a GPU texture; these passes only process its pixels, without a font atlas.
export class NativeBloom {
  static async create(stage,presentation,onFailure) {
    if(!nativeBloomSupported())throw Error('This browser does not support native HTML capture.');
    const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
    if(!adapter)throw Error('No WebGPU adapter is available.');
    const device=await adapter.requestDevice({requiredFeatures:adapter.features.has('timestamp-query')?['timestamp-query']:[]});
    device.pushErrorScope('validation');
    let renderer;
    try{renderer=new NativeBloom(stage,presentation,device,onFailure);const error=await device.popErrorScope();if(error)throw Error(error.message);return renderer;}catch(error){renderer?.dispose();device.destroy();throw error;}
  }
  constructor(stage,presentation,device,onFailure) {
    this.stage=stage;this.presentation=presentation;this.device=device;this.onFailure=onFailure;
    this.originalSize={width:presentation.style.width,height:presentation.style.height};
    this.stats={frames:0,captures:0,captureCpuMs:0,submitCpuMs:0,passes:0,rebuilds:0};this.destroyed=false;this.bindings=[];this.textures=[];
    this.ready=new Promise(resolve=>{this.firstFrame=resolve;});this.waiters=[];this.profileSlots=[];this.stats.gpuMs=[];
    this.canvas=document.createElement('canvas');this.canvas.className='terminal-gpu';this.canvas.setAttribute('content','drawable');this.canvas.setAttribute('aria-hidden','true');
    this.context=this.canvas.getContext('webgpu');if(!this.context)throw Error('WebGPU canvas is unavailable.');
    this.format=navigator.gpu.getPreferredCanvasFormat();this.context.configure({device,format:this.format,alphaMode:'premultiplied'});
    this.sampler=device.createSampler({magFilter:'linear',minFilter:'linear'});
    this.layout=device.createBindGroupLayout({entries:[
      {binding:0,visibility:GPUShaderStage.FRAGMENT,texture:{}},{binding:1,visibility:GPUShaderStage.FRAGMENT,texture:{}},
      {binding:2,visibility:GPUShaderStage.FRAGMENT,sampler:{}},{binding:3,visibility:GPUShaderStage.FRAGMENT,buffer:{type:'uniform'}},
    ]});
    const module=device.createShaderModule({code:bloomShader});this.pipelines={};
    const pipelineLayout=device.createPipelineLayout({bindGroupLayouts:[this.layout]});
    for(const entry of ['prefilter','gaussian','down','up','warp','compose'])this.pipelines[entry]=device.createRenderPipeline({
      layout:pipelineLayout,vertex:{module,entryPoint:'vertex'},fragment:{module,entryPoint:entry,targets:[{format:entry==='compose'?this.format:entry==='warp'?'rgba8unorm':'rgba16float'}]},primitive:{topology:'triangle-list'},
    });
    this.failure=event=>{event.preventDefault?.();this.fail(event.error?.message??'WebGPU rendering failed.');};device.addEventListener('uncapturederror',this.failure);
    device.lost.then(info=>{if(!this.destroyed)this.fail('GPU device lost: '+info.message);});
    this.paint=()=>{try{this.draw();}catch(error){this.fail(error.message);}};
    this.canvas.addEventListener('paint',this.paint);
  }
  attach() {
    this.stage.insertBefore(this.canvas,this.presentation);this.presentation.setAttribute('drawable','');this.canvas.append(this.presentation);
    this.attached=true;this.canvas.requestPaint();
    const checkFirstPaint=()=>{if(document.hidden)this.timeout=setTimeout(checkFirstPaint,5000);else this.fail('Native HTML capture timed out.');};
    this.timeout=setTimeout(checkFirstPaint,5000);
  }
  whenPainted(){if(this.destroyed)return Promise.resolve(false);return new Promise(resolve=>{this.waiters.push(resolve);this.canvas.requestPaint();});}
  profileSlot(){
    if(!this.profiling||!this.device.features.has('timestamp-query'))return null;
    if(!this.profileSlots.length)for(let i=0;i<3;i++)this.profileSlots.push({queries:this.device.createQuerySet({type:'timestamp',count:2}),resolve:this.device.createBuffer({size:16,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC}),read:this.device.createBuffer({size:16,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})});
    const slot=this.profileSlots.find(s=>!s.busy);if(slot)slot.busy=true;return slot;
  }
  texture(width,height,format='rgba16float') {
    const texture=this.device.createTexture({size:[width,height],format,usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_DST});
    this.textures.push(texture);return texture;
  }
  releaseTargets() {for(const b of this.bindings)b.uniform.destroy();for(const t of this.textures)t.destroy();this.bindings=[];this.textures=[];}
  update({width,height,dpr,map,settings}) {
    if(this.destroyed)return false;
    this.config={width,height,dpr,map,settings:{...settings}};
    // Drawable canvas descendants have their own layout root; inset:0 alone
    // does not establish the snapshot's extent there.
    this.presentation.style.width=width+'px';this.presentation.style.height=height+'px';
    const w=Math.max(1,Math.ceil(width*dpr)),h=Math.max(1,Math.ceil(height*dpr));
    if(w>this.device.limits.maxTextureDimension2D||h>this.device.limits.maxTextureDimension2D){this.fail('Display exceeds this GPU’s texture size limit.');return false;}
    const key=[w,h,settings.bloomMethod,settings.bloomScale,settings.bloomRadius,!!map,map?.strength].join(':');
    if(key!==this.key){
      this.key=key;this.releaseTargets();this.canvas.width=w;this.canvas.height=h;
      this.source=this.texture(w,h,'rgba8unorm');this.base=this.texture(w,h,'rgba8unorm');
      this.lens=this.texture(map?.size??1,map?.size??1,'rgba8unorm');
      this.device.queue.writeTexture({texture:this.lens},map?.data??new Uint8Array([128,128,0,255]),{bytesPerRow:(map?.size??1)*4},[map?.size??1,map?.size??1]);
      const pyramid=bloomPyramid(w,h,settings.bloomRadius,settings.bloomScale);this.offset=pyramid.offset;
      this.kernel=gaussianKernel(Math.max(.05,settings.bloomRadius*settings.bloomScale));
      this.sizes=pyramid.sizes;this.down=pyramid.sizes.map(s=>this.texture(s.width,s.height));
      this.up=pyramid.sizes.slice(0,-1).map(s=>this.texture(s.width,s.height));this.temp=this.texture(this.sizes[0].width,this.sizes[0].height);
      this.stats.rebuilds++;this.geometryDirty=true;
    }
    if(this.attached)this.canvas.requestPaint();
    return true;
  }
  binding(index,first,second,params) {
    let b=this.bindings[index];
    if(!b){
      const uniform=this.device.createBuffer({size:320,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
      b={uniform};this.bindings[index]=b;
    }
    if(b.first!==first||b.second!==second){b.first=first;b.second=second;b.group=this.device.createBindGroup({layout:this.layout,entries:[{binding:0,resource:first.createView()},{binding:1,resource:second.createView()},{binding:2,resource:this.sampler},{binding:3,resource:{buffer:b.uniform}}]});}
    this.device.queue.writeBuffer(b.uniform,0,params);return b.group;
  }
  draw() {
    if(this.destroyed||!this.attached||!this.config)return;
    const {width,height,map,settings}=this.config,begin=performance.now(),device=this.device;
    device.queue.drawElementImageToTexture({source:this.presentation},{texture:this.source,premultipliedAlpha:false,colorSpace:'srgb'});
    const captured=performance.now();this.stats.captures++;this.stats.captureCpuMs+=captured-begin;
    if(this.geometryDirty){this.canvas.updateElementGeometry(this.presentation,{canvasTransform:new DOMMatrix()});this.geometryDirty=false;}
    const encoder=device.createCommandEncoder(),profile=this.profileSlot();let index=0;
    const common=new Float32Array(80);common.set([width,height,map?.scale??0,map?1:0,settings.bloomThreshold,settings.bloomStrength,0,0]);
    const run=(entry,first,second,target,extra=[],kernel=null)=>{
      const params=common.slice();params.set(extra,8);if(kernel)kernel.forEach((s,i)=>params.set([s.offset,s.weight,0,0],16+i*4));
      const timestampWrites=profile&&(index===0||entry==='compose')?{querySet:profile.queries,...(index===0?{beginningOfPassWriteIndex:0}:{}),...(entry==='compose'?{endOfPassWriteIndex:1}:{})}:undefined;
      const pass=encoder.beginRenderPass({colorAttachments:[{view:target.createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}],...(timestampWrites?{timestampWrites}:{})});
      pass.setPipeline(this.pipelines[entry]);pass.setBindGroup(0,this.binding(index++,first,second,params));pass.draw(3);pass.end();
    };
    run('warp',this.source,this.lens,this.base);
    let glow=this.down[0];
    if(!this.benchmarkBypass){
      const size=this.sizes[0];run('prefilter',this.source,this.lens,glow,[1/(size.width*4),1/(size.height*4)]);
      if(settings.bloomMethod==='gpu-gaussian'){
        const kernel=this.kernel;
        run('gaussian',glow,this.lens,this.temp,[1/size.width,0,kernel.length],kernel);
        run('gaussian',this.temp,this.lens,glow,[0,1/size.height,kernel.length],kernel);
      }else{
        for(let i=1;i<this.down.length;i++){const s=this.sizes[i-1];run('down',this.down[i-1],this.lens,this.down[i],[1/s.width,1/s.height,this.offset]);}
        glow=this.down.at(-1);
        for(let i=this.down.length-2;i>=0;i--){const s=this.sizes[i+1];run('up',glow,this.down[i],this.up[i],[1/s.width,1/s.height,this.offset,settings.bloomMethod==='gpu-mipmap'?1:0]);glow=this.up[i];}
      }
    }
    if(this.benchmarkBypass)common[5]=0;
    run('compose',this.base,glow,this.context.getCurrentTexture());
    if(profile){encoder.resolveQuerySet(profile.queries,0,2,profile.resolve,0);encoder.copyBufferToBuffer(profile.resolve,0,profile.read,0,16);}
    device.queue.submit([encoder.finish()]);this.stats.frames++;this.stats.passes+=index;this.stats.submitCpuMs+=performance.now()-captured;
    if(profile)profile.pending=profile.read.mapAsync(GPUMapMode.READ).then(()=>{if(this.destroyed)return;const values=new BigUint64Array(profile.read.getMappedRange());this.stats.gpuMs.push(Number(values[1]-values[0])/1e6);if(this.stats.gpuMs.length>600)this.stats.gpuMs.shift();profile.read.unmap();}).catch(()=>{}).finally(()=>{profile.busy=false;});
    clearTimeout(this.timeout);this.firstFrame(true);
    for(const resolve of this.waiters.splice(0))resolve(true);
  }
  fail(reason) {if(this.destroyed)return;const callback=this.onFailure;this.dispose();callback(reason);}
  dispose() {
    if(this.destroyed)return;this.destroyed=true;clearTimeout(this.timeout);this.firstFrame(false);for(const resolve of this.waiters.splice(0))resolve(false);this.canvas.removeEventListener('paint',this.paint);
    if(this.attached){this.presentation.removeAttribute('drawable');this.canvas.before(this.presentation);}
    Object.assign(this.presentation.style,this.originalSize);
    this.canvas.remove();this.releaseTargets();for(const s of this.profileSlots){s.queries.destroy();s.resolve.destroy();s.read.destroy();}this.device.removeEventListener('uncapturederror',this.failure);this.context.unconfigure();this.device.destroy();
  }
}
