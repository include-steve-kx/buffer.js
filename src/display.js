import { displayDefaults, displaySettings, bloomParameters, buildLensMap, displayToSource, sourceToDisplay } from './display-model.js';
import { NativeBloom } from './native-bloom.js';
import { CellBloom } from './cell-bloom.js';
import { SvgCellBloom } from './svg-cell-bloom.js';
let serial = 0;
const ns = 'http://www.w3.org/2000/svg';
const svgNode = (name, attrs = {}) => { const node = document.createElementNS(ns, name); for (const [k,v] of Object.entries(attrs)) node.setAttribute(k, String(v)); return node; };
const attributes = (node, attrs) => { for (const [key, value] of Object.entries(attrs)) if (node.getAttribute(key) !== String(value)) node.setAttribute(key, String(value)); };
export class DisplaySurface {
  constructor(stage, onChange = () => {}) {
    this.stage = stage; this.onChange = onChange; this.settings = { ...displayDefaults }; this.width = this.height = 0; this.dpr = 1;
    this.request = 0; this.map = null; this.ready = this.lensReady = Promise.resolve(); this.status = ''; this.builds = 0; this.destroyed = false; this.activated = false;
    this.filterBuilds = 0; this.filterKind = ''; this.nodes = {}; this.lensUrl = null;
    this.backendEpoch=0;this.nativeGeneration=0;this.activeMethod='none';this.nativeError='';this.cellError='';this.inputError='';
    this.presentation = document.createElement('div'); this.presentation.className = 'terminal-presentation'; this.presentation.setAttribute('aria-hidden', 'true');
    this.ink = document.createElement('div'); this.ink.className = 'terminal-ink'; this.presentation.append(this.ink);
    this.texture = document.createElement('div'); this.texture.className = 'terminal-display-texture'; this.texture.setAttribute('aria-hidden', 'true');
    for (const name of ['led', 'scanlines', 'vignette']) { const layer = document.createElement('span'); layer.className = 'display-' + name; this.texture.append(layer); }
    stage.append(this.presentation, this.texture); this.updateTexture();
  }
  updateTexture() {
    const s = this.settings, enabled = s.enabled;
    this.texture.hidden = !enabled || !(s.led && s.ledStrength || s.scanlines && s.scanlineStrength || s.vignette && s.vignetteStrength);
    this.stage.dataset.displayEffects = enabled ? 'on' : 'off';
    const set = (k, v) => this.texture.style.setProperty('--display-' + k, String(v));
    set('led', enabled && s.led ? s.ledStrength : 0); set('led-pitch', s.ledPitch / this.dpr + 'px');
    set('scanlines', enabled && s.scanlines ? s.scanlineStrength : 0); set('scanline-pitch', s.scanlinePitch / this.dpr + 'px');
    set('vignette', enabled && s.vignette ? s.vignetteStrength : 0);
  }
  layout(width, height, gapX, gapY, dpr = 1) {
    const resized = width !== this.width || height !== this.height;
    this.width = width; this.height = height; this.gapX = gapX; this.gapY = gapY; this.dpr = dpr > 0 ? dpr : 1;
    this.ink.style.left = gapX + 'px'; this.ink.style.top = gapY + 'px'; this.updateTexture();
    if (resized) { this.cancelMap(); if (this.activated && this.settings.enabled && this.settings.fisheye && this.settings.fisheyeStrength > 0) this.prepareLens(); }
    else this.syncFilter();
    if(this.wantsNative()&&!this.gpu&&!this.nativeError||this.wantsCells()&&!this.cellBloom&&!this.cellError||this.wantsInput()&&!this.svgInput&&!this.inputError){const epoch=++this.backendEpoch;this.ready=Promise.resolve(this.lensReady).then(()=>this.selectBackend(epoch));}
  }
  configure(value) {
    if (this.destroyed) return Promise.resolve(false);
    const next = displaySettings(value, this.settings), previous = this.settings, epoch=++this.backendEpoch; this.activated = true; this.settings = next; this.updateTexture();
    if(next.bloomMethod!==previous.bloomMethod||!previous.enabled&&next.enabled||!previous.bloom&&next.bloom){this.nativeError=this.cellError=this.inputError='';this.status='';}
    if(!this.wantsNative())this.stopNative();
    if(!this.wantsCells())this.stopCells();
    if(!this.wantsInput()||this.svgInput&&this.svgInput.method!==next.bloomMethod)this.stopInput();
    const active = next.enabled && next.fisheye && next.fisheyeStrength > 0;
    if (!active) { this.cancelMap(); this.status = ''; this.lensReady = Promise.resolve(false); this.onChange(); }
    else if (next.fisheyeStrength !== previous.fisheyeStrength || !this.map && !this.pending) { this.cancelMap(); this.prepareLens(); }
    else { this.syncFilter(); this.onChange(); }
    // SVG edits reuse pending lens work, including its public promise identity.
    // Native setup additionally waits for capture/backend initialization.
    this.ready=this.wantsNative()||this.wantsCells()||this.wantsInput()?Promise.resolve(this.lensReady).then(()=>this.selectBackend(epoch)):this.lensReady;
    return this.ready;
  }
  wantsNative(){return this.width>0&&this.height>0&&this.settings.bloomMethod.startsWith('gpu-')&&bloomParameters(this.settings,this.dpr).active;}
  wantsCells(){return this.width>0&&this.height>0&&this.settings.bloomMethod.startsWith('cell-')&&bloomParameters(this.settings,this.dpr).active;}
  wantsInput(){return this.width>0&&this.height>0&&['svg-bitmap','svg-cells'].includes(this.settings.bloomMethod)&&bloomParameters(this.settings,this.dpr).active;}
  bindCells(source,subscribe){this.cellSource=source;this.cellSubscribe=subscribe;}
  cellConfig(){return{width:this.width,height:this.height,dpr:this.dpr,map:this.settings.enabled?this.map:null,settings:this.settings};}
  refreshCells(){if(this.cellBloom&&this.wantsCells())this.cellBloom.configure(this.cellConfig());if(this.svgInput&&this.wantsInput())this.svgInput.configure(this.cellConfig());}
  stopCells(){if(this.cellBloom)this.cellSubscribe?.(null);this.cellBloom?.dispose();this.cellBloom=null;delete this.stage.dataset.cellBloom;}
  stopInput(){if(this.svgInput)this.cellSubscribe?.(null);this.svgInput?.dispose();this.svgInput=null;delete this.stage.dataset.svgInput;}
  updateInput(){if(this.nodes.emissionImage&&this.svgInput?.href)attributes(this.nodes.emissionImage,{href:this.svgInput.href});}
  fallbackStatus(){if(this.wantsInput())return this.inputError?'SVG input Bloom unavailable; using SVG. '+this.inputError:'';if(this.wantsCells())return this.cellError?'Cell Bloom unavailable; using SVG. '+this.cellError:'';return this.nativeError?'GPU Bloom unavailable; using SVG. '+this.nativeError:'';}
  stopNative(){this.nativeGeneration++;for(const renderer of new Set([this.gpu,this.nativeCandidate]))renderer?.dispose();this.gpu=this.nativeCandidate=null;this.nativePromise=null;delete this.stage.dataset.nativeBloom;}
  async selectBackend(epoch){
    if(this.destroyed||epoch!==this.backendEpoch)return false;
    if(this.wantsInput()){
      if(this.inputError){this.status=this.fallbackStatus();return false;}
      try{
        if(!this.cellSource)throw Error('This display has no cell model.');
        if(!this.svgInput)this.svgInput=new SvgCellBloom(this.stage,this.presentation,this.cellSource,this.settings.bloomMethod,()=>this.updateInput(),reason=>{if(this.destroyed)return;this.inputError=reason;this.stopInput();this.syncFilter();this.status=this.fallbackStatus();this.onChange();});
        this.cellSubscribe?.(rows=>this.svgInput?.syncCells(rows));this.syncFilter();const input=this.svgInput;if(!input)return false;await input.whenReady();
        if(this.destroyed||epoch!==this.backendEpoch||input!==this.svgInput)return false;this.status='';this.onChange();return true;
      }catch(error){this.inputError=error.message;this.stopInput();this.syncFilter();this.status=this.fallbackStatus();this.onChange();return false;}
    }
    if(this.wantsCells()){
      if(this.cellError){this.status=this.fallbackStatus();return false;}
      try{
        if(!this.cellSource)throw Error('This display has no cell model.');
        if(!this.cellBloom){
          this.cellBloom=new CellBloom(this.stage,this.presentation,this.texture,this.cellSource,reason=>{if(this.destroyed)return;this.cellError=reason;this.stopCells();this.syncFilter();this.status=this.fallbackStatus();this.onChange();});
          this.cellSubscribe?.(rows=>this.cellBloom?.syncCells(rows));
        }
        this.syncFilter();if(!this.cellBloom)return false;this.status='';this.onChange();return true;
      }catch(error){this.cellError=error.message;this.stopCells();this.syncFilter();this.status=this.fallbackStatus();this.onChange();return false;}
    }
    if(!this.wantsNative()){this.stopNative();this.syncFilter();return false;}
    if(this.nativeError){this.status=this.fallbackStatus();return false;}
    try{
      if(!this.nativePromise){const generation=this.nativeGeneration;this.nativePromise=NativeBloom.create(this.stage,this.presentation,reason=>{
        if(this.destroyed)return;this.nativeError=reason;this.stopNative();this.syncFilter();this.status='GPU Bloom unavailable; using SVG. '+reason;this.onChange();
      }).then(renderer=>{if(this.destroyed||generation!==this.nativeGeneration){renderer.dispose();return null;}this.nativeCandidate=renderer;return renderer;});}
      const renderer=await this.nativePromise;
      if(!renderer||this.destroyed||epoch!==this.backendEpoch)return false;
      this.gpu=renderer;this.status='';this.clearFilter();this.syncFilter();if(!renderer.attached)renderer.attach();
      return await renderer.whenPainted();
    }catch(error){if(this.destroyed||epoch!==this.backendEpoch)return false;this.nativeError=error.message;this.stopNative();this.syncFilter();this.status='GPU Bloom unavailable; using SVG. '+error.message;this.onChange();return false;}
  }
  cancelMap() {
    this.request++; this.pending?.cancel(); this.pending = null;
    this.map = null; this.lensUrl = null; this.syncFilter();
  }
  clearFilter() {
    this.presentation.style.filter = ''; this.ink.style.transform = '';
    this.svg?.remove(); this.svg = this.filter = null; this.filterKind = ''; this.nodes = {};
    delete this.stage.dataset.fisheye; delete this.stage.dataset.bloom;
  }
  syncFilter() {
    const cellActive=!!(this.cellBloom&&this.wantsCells()),inputActive=!!(this.svgInput&&this.wantsInput());
    if(inputActive&&!this.svgInput.configure(this.cellConfig()))return;
    if(cellActive&&!this.cellBloom.configure(this.cellConfig()))return;
    const bloom = bloomParameters(this.settings, this.dpr), lens = !!(this.settings.enabled && this.map);
    if(cellActive)bloom.active=false;
    if(this.gpu&&this.wantsNative()){
      this.clearFilter();if(!this.gpu.update({width:this.width,height:this.height,dpr:this.dpr,map:lens?this.map:null,settings:this.settings}))return;this.activeMethod=this.settings.bloomMethod;
      this.stage.dataset.bloom='on';this.stage.dataset.bloomMethod=this.activeMethod;this.stage.dataset.nativeBloom='on';if(lens)this.stage.dataset.fisheye='on';return;
    }
    this.activeMethod=cellActive||inputActive?this.settings.bloomMethod:bloom.active?(this.settings.bloomMethod==='svg-glow'?'svg-glow':'svg'):'none';this.stage.dataset.bloomMethod=this.activeMethod;
    if (this.destroyed || !this.activated || !(this.width > 0 && this.height > 0) || !lens && !bloom.active) { this.clearFilter();if(cellActive){this.stage.dataset.bloom='on';this.stage.dataset.cellBloom='on';} return; }
    if (!this.svg) {
      const id = 'terminal-display-' + ++serial;
      this.svg = svgNode('svg', { width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false' }); this.svg.classList.add('terminal-filter-definitions');
      const defs = svgNode('defs');
      this.filter = svgNode('filter', { id, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', x: 0, y: 0, 'color-interpolation-filters': 'sRGB' });
      defs.append(this.filter); this.svg.append(defs); this.stage.append(this.svg);
      this.presentation.style.filter = `url("#${id}")`;
    }
    attributes(this.filter, { width: this.width, height: this.height });
    const soft=this.settings.bloomMethod==='svg-glow';
    const kind = `${lens}:${bloom.active}:${soft}:${inputActive}`, input = lens ? 'warped' : 'SourceGraphic';
    if (kind !== this.filterKind) {
      this.filter.replaceChildren(); this.nodes = {}; this.filterKind = kind; this.filterBuilds++;
      if (lens) {
        this.nodes.image = svgNode('feImage', { preserveAspectRatio: 'none', result: 'lens', 'color-interpolation-filters': 'sRGB' });
        this.nodes.displace = svgNode('feDisplacementMap', { in: 'SourceGraphic', in2: 'lens', xChannelSelector: 'R', yChannelSelector: 'G', result: 'warped', 'color-interpolation-filters': 'sRGB' });
        this.filter.append(this.nodes.image, this.nodes.displace);
      }
      if (bloom.active) {
        const linear = { 'color-interpolation-filters': 'linearRGB' };
        if(inputActive){
          this.nodes.emissionImage=svgNode('feImage',{x:0,y:0,width:this.width,height:this.height,preserveAspectRatio:'none',result:'cell-emission','color-interpolation-filters':'sRGB'});
          if(lens)this.nodes.emissionWarp=svgNode('feDisplacementMap',{in:'cell-emission',in2:'lens',xChannelSelector:'R',yChannelSelector:'G',result:'cell-warped','color-interpolation-filters':'sRGB'});
        }
        if(!soft&&!inputActive){this.nodes.cutoff = svgNode('feColorMatrix', { in: input, type: 'matrix', result: 'bright-mask', ...linear });
        // Mask the source alpha as well: antialiased glyph fringes keep their
        // original coverage instead of becoming opaque in the bright pass.
        this.nodes.bright = svgNode('feComposite', { in: input, in2: 'bright-mask', operator: 'in', result: 'bright', ...linear });}
        this.nodes.blur = svgNode('feGaussianBlur', { in: inputActive?(lens?'cell-warped':'cell-emission'):soft?input:'bright', result: 'glow', ...linear });
        // Preserve the original DOM colors in the final display-space add.
        // Round-tripping the base through 8-bit linear filter buffers can turn
        // dark, softly shaded colors into visible rectangular bands.
        this.nodes.add = svgNode('feComposite', { in: input, in2: 'glow', operator: 'arithmetic', k1: 0, k2: 1, k4: 0, 'color-interpolation-filters': 'sRGB' });
        this.filter.append(...[this.nodes.emissionImage,this.nodes.emissionWarp,this.nodes.cutoff, this.nodes.bright, this.nodes.blur, this.nodes.add].filter(Boolean));
      }
    }
    if (lens) {
      for (const node of [this.nodes.image, this.nodes.displace]) attributes(node, { width: this.width, height: this.height });
      attributes(this.nodes.image, { href: this.lensUrl }); attributes(this.nodes.displace, { scale: this.map.scale });
      this.ink.style.transform = `translate(${this.map.bias}px, ${this.map.bias}px)`;
      this.stage.dataset.fisheye = 'on';
    } else { this.ink.style.transform = ''; delete this.stage.dataset.fisheye; }
    if(inputActive){const bias=lens?this.map.bias:0;attributes(this.nodes.emissionImage,{x:bias,y:bias,width:this.width,height:this.height});if(this.nodes.emissionWarp)attributes(this.nodes.emissionWarp,{width:this.width,height:this.height,scale:this.map.scale});this.updateInput();this.stage.dataset.svgInput=this.settings.bloomMethod;}
    if (bloom.active) {
      const k = bloom.slope;
      if(this.nodes.cutoff)attributes(this.nodes.cutoff, { values: `0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${.2126 * k} ${.7152 * k} ${.0722 * k} 0 ${-bloom.threshold * k}` });
      attributes(this.nodes.blur, { stdDeviation: bloom.deviation });
      attributes(this.nodes.add, { k3: bloom.strength }); this.stage.dataset.bloom = 'on';
    } else delete this.stage.dataset.bloom;
    if(cellActive){this.stage.dataset.bloom='on';this.stage.dataset.cellBloom='on';}
  }
  prepareLens() {
    if (!(this.width > 0 && this.height > 0) || this.destroyed) { this.ready = this.lensReady = Promise.resolve(false); return; }
    const token = ++this.request, map = buildLensMap(this.width, this.height, this.settings.fisheyeStrength);
    this.status = 'Preparing fisheye'; this.onChange();
    this.ready = this.lensReady = new Promise(resolve => {
      let image, timer, done = false;
      const finish = success => { if (done) return; done = true; clearTimeout(timer); if (image) image.onload = image.onerror = null; if (this.pending?.token === token) this.pending = null; resolve(success); };
      this.pending = { token, cancel: () => { if (image) image.src = ''; finish(false); } };
      try {
        // Detached canvas encodes a static displacement lookup only. It never renders text or enters the DOM.
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = map.size;
        const context = canvas.getContext('2d'); if (!context) throw Error('Displacement map unavailable.');
        context.putImageData(new ImageData(map.data, map.size, map.size), 0, 0);
        const url = canvas.toDataURL('image/png'); image = new Image();
        image.onload = () => {
          if (this.destroyed || token !== this.request) return finish(false);
          // Byte128 is the neutral map value. Translate SourceGraphic by the exact
          // SVG128/255 bias, so zero displacement leaves the grid centered.
          this.map = map; this.lensUrl = url; this.syncFilter(); this.builds++; this.status = this.wantsNative()||this.wantsCells()||this.wantsInput()?this.fallbackStatus():'';
          finish(true); this.onChange();
        };
        image.onerror = () => { if (token === this.request && !this.destroyed) { this.status = 'Fisheye unavailable. Other display effects still work.'; this.onChange(); } finish(false); };
        timer = setTimeout(() => { if (token === this.request && !this.destroyed) { this.status = 'Fisheye could not load. Toggle it to retry.'; this.onChange(); } finish(false); }, 5000);
        image.src = url;
      } catch (e) { this.status = 'Fisheye unavailable. ' + e.message; finish(false); this.onChange(); }
    });
  }
  toSource(x, y) { return displayToSource(this.map, x, y); }
  toDisplay(x, y) { return sourceToDisplay(this.map, x, y); }
  dispose() { this.destroyed = true;this.stopNative();this.stopCells();this.stopInput(); this.cancelMap(); this.presentation.remove(); this.texture.remove(); delete this.stage.dataset.displayEffects;delete this.stage.dataset.bloomMethod; }
}
