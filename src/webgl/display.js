import { displayDefaults, displaySettings, bloomParameters, buildLensMap, displayToSource, sourceToDisplay } from '../display-model.js';
import { WebGLCellRenderer } from './renderer.js';

export class WebGLDisplaySurface {
  constructor(stage,onChange=()=>{},onFailure=()=>{}) {
    this.stage=stage;this.onChange=onChange;this.onFailure=onFailure;this.settings={...displayDefaults};
    this.width=this.height=0;this.dpr=1;this.map=null;this.ready=this.lensReady=Promise.resolve(false);
    this.status='';this.builds=this.filterBuilds=0;this.activated=false;this.activeMethod='none';this.kind='webgl2';
    this.canvas=stage.ownerDocument.createElement('canvas');this.canvas.className='terminal-webgl';this.canvas.setAttribute('aria-hidden','true');
    this.canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    this.presentation=this.canvas;
    try {this.renderer=new WebGLCellRenderer(this.canvas,stage);}
    catch(error){
      // No surface owns this context yet. Release it even when shader/program
      // initialization fails, rather than depending on detached-canvas GC.
      try {this.canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();}catch{}
      throw error;
    }
    this.contextLost=e=>{
      e.preventDefault();this.lost=true;this.renderer.contextEpoch.invalid=true;this.status='Restoring WebGL';this.onChange();
      this.restoreTimer=setTimeout(()=>{if(this.lost&&!this.destroyed)this.onFailure(Error('WebGL context could not be restored.'));},1500);
    };
    this.contextRestored=()=>{
      if(this.destroyed)return;clearTimeout(this.restoreTimer);
      try {
        const typography=this.renderer.atlas?.typography;this.renderer.abandon();this.renderer=new WebGLCellRenderer(this.canvas,stage);
        if(typography)this.renderer.commitTypography(this.renderer.prepareTypography(typography,this.dpr));
        this.renderer.layout(this.geometry);this.lost=false;this.status='';this.onChange();
      }catch(e){this.onFailure(e);}
    };
    this.canvas.addEventListener('webglcontextlost',this.contextLost);this.canvas.addEventListener('webglcontextrestored',this.contextRestored);
    this.styleObserver=new MutationObserver(()=>{if(!this.destroyed&&!this.lost){this.renderer.refreshColors();this.onChange();}});
    this.styleObserver.observe(stage,{attributes:true,attributeFilter:['style','class','data-theme']});
  }
  attach(){this.stage.append(this.canvas);this.stage.dataset.renderer='webgl2';}
  prepareTypography(value){return this.renderer.prepareTypography(value,this.dpr);}
  commitTypography(atlas){this.renderer.commitTypography(atlas);}
  layout(width,height,gapX,gapY,dpr,geometry){
    const resized=width!==this.width||height!==this.height;
    Object.assign(this,{width,height,gapX,gapY,dpr,geometry});
    // Percent sizes refer to the stage content box, which excludes its centered
    // grid padding. Match the measured border box instead of shrinking by a gap.
    this.canvas.style.width=width+'px';this.canvas.style.height=height+'px';
    this.renderer.layout(geometry);
    if(resized&&this.activated)this.prepareLens();
  }
  configure(value){
    if(this.destroyed)return Promise.resolve(false);
    const previous=this.settings;this.settings=displaySettings(value,this.settings);this.activated=true;
    if(this.settings.fisheyeStrength!==previous.fisheyeStrength||!this.map||!this.settings.enabled||!this.settings.fisheye)this.prepareLens();
    this.activeMethod=bloomParameters(this.settings,this.dpr).active?this.settings.bloomMethod:'none';
    if(this.canvas.parentNode===this.stage){
      this.stage.dataset.displayEffects=this.settings.enabled?'on':'off';this.stage.dataset.bloomMethod=this.activeMethod;
      if(this.map)this.stage.dataset.fisheye='on';else delete this.stage.dataset.fisheye;
      if(this.activeMethod!=='none')this.stage.dataset.bloom='on';else delete this.stage.dataset.bloom;
    }
    this.renderer.invalidate();this.onChange();return this.ready;
  }
  prepareLens(){
    const s=this.settings;this.map=s.enabled&&s.fisheye&&s.fisheyeStrength>0&&this.width>0&&this.height>0?buildLensMap(this.width,this.height,s.fisheyeStrength):null;
    if(this.map)this.builds++;this.ready=this.lensReady=Promise.resolve(!!this.map);this.renderer.invalidate();
  }
  toSource(x,y){return displayToSource(this.map,x,y);}
  toDisplay(x,y){return sourceToDisplay(this.map,x,y);}
  present(buffer,dirty){if(this.destroyed||this.lost)return;try{this.renderer.present(buffer,dirty,this.settings,this.map);}catch(error){this.onFailure(error);}}
  invalidate(){this.renderer.invalidate();}
  dispose(){
    if(this.destroyed)return;
    this.destroyed=true;clearTimeout(this.restoreTimer);this.styleObserver.disconnect();
    this.canvas.removeEventListener('webglcontextlost',this.contextLost);this.canvas.removeEventListener('webglcontextrestored',this.contextRestored);
    const gl=this.renderer.gl;this.renderer.dispose();gl?.getExtension('WEBGL_lose_context')?.loseContext();
    if(this.canvas.parentNode===this.stage)for(const key of ['displayEffects','bloomMethod','fisheye','bloom','renderer'])delete this.stage.dataset[key];
    this.canvas.remove();
  }
}
