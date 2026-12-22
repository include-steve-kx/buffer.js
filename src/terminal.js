import { Buffer } from "./index.js";
import { DisplaySurface } from "./display.js";
import { WebGLDisplaySurface } from "./webgl/display.js";
import { fonts, fontById, defaultTypography, resolveTypography } from "./fonts.js";
import { TypographyController, fontStack, prepareTypography, typographyStats } from "./typography.js";
export { fontWeights } from "./fonts.js";

const rendererNames = new Set(['html', 'webgl2']);
function preferredRenderer(element) {
  const view=element.ownerDocument.defaultView;
  const query=new URLSearchParams(view.location.search).get('renderer');
  if(rendererNames.has(query))return query;
  try {const saved=view.localStorage.getItem('buffer-renderer-v1');if(rendererNames.has(saved))return saved;}catch{}
  return 'webgl2';
}

/** One fixed-pitch framebuffer for the scene and every visible control. */
export class TerminalScreen {
  constructor(
    element,
    {
      fontSize = defaultTypography.size,
      font = defaultTypography.font,
      fontWeight = defaultTypography.weight,
      lineHeight,
      onResize = () => {},
      onDisplayChange = () => {},
      menuPadding = 0,
      onTypographyChange = () => {},
      beforeTypographyChange = () => {},
      onTypographyCommit = () => {},
      renderer,
      onRendererChange = () => {},
    } = {},
  ) {
    this.element = element;
    this.disposed=false;this.rendererSerial=0;this.onDisplayChange=onDisplayChange;this.onRendererChange=onRendererChange;
    this.requestedRenderer=renderer??preferredRenderer(element);
    if(!rendererNames.has(this.requestedRenderer))throw Error('Choose html or webgl2 rendering.');
    const initial = resolveTypography({ font, size: fontSize, weight: fontWeight });
    this.fontSize = fontSize;
    this.fontId = initial.font;
    this.fontWeight = initial.weight;
    this.cellHeight = lineHeight ?? Math.round(fontSize * fontById(font).lineRatio);
    this.onTypographyChange = onTypographyChange; this.beforeTypographyChange = beforeTypographyChange;
    this.onTypographyCommit = onTypographyCommit;
    this.fonts = fonts; this.composing = false; this.compositionWaiters = new Set();
    this.typographyController = new TypographyController({ initial: { font: this.fontId, size: fontSize, weight: fontWeight },
      prepare: async (value, request) => {
        const metrics=await prepareTypography(value,element.ownerDocument),display=this.display;
        if(this.disposed||request?.isCurrent()===false)return metrics;
        const resource={display,atlas:display.kind==='webgl2'?display.prepareTypography(value):null};
        return {...metrics,resource,dispose(){resource.atlas?.dispose();resource.atlas=null;}};
      },
      beforeCommit: () => this.waitForComposition(),
      commit: (value, metrics) => {
        if(this.display.kind==='webgl2') {
          const resource=metrics.resource;
          const atlas=resource?.display===this.display?resource.atlas:this.display.prepareTypography(value);
          this.display.commitTypography(atlas);if(resource)resource.atlas=null;
        }else metrics.dispose?.();
        this.beforeTypographyChange(value);
        this.fontId = value.font; this.fontSize = value.size; this.fontWeight = value.weight; this.cellHeight = metrics.height; this.fontMetrics = metrics;
        element.style.fontFamily = fontStack(fontById(value.font));
        this.measure(); typographyStats(element.ownerDocument).commits++;
        this.onTypographyChange(value); this.onResize();
      },
    });
    this.typographyReady = Promise.resolve(null);
    this.compositionStart = () => { this.composing = true; };
    this.compositionEnd = () => { this.composing = false; setTimeout(() => { for (const resolve of this.compositionWaiters) resolve(); this.compositionWaiters.clear(); }, 0); };
    element.addEventListener("compositionstart", this.compositionStart, true); element.addEventListener("compositionend", this.compositionEnd, true);
    this.onResize = onResize;
    this.menuPadding = Math.max(0, Math.min(8, Number(menuPadding) || 0));
    this.display = this.createDisplay(this.requestedRenderer);
    this.display.attach?.();element.dataset.renderer=this.display.kind??'html';
    this.buffer = new Buffer(1, 1, this.display.ink??null);
    this.buffer.htmlContainer?.removeEventListener('click',this.buffer._click);
    this.buffer.setPresentationHidden();
    if(this.display.kind==='webgl2')this.buffer.setRenderer(this.display);
    this.onCellClick = event => {
      const p = this.point(event.clientX, event.clientY), pixel = p && this.buffer.b[p.y]?.[p.x];
      if (pixel?.clickable) for (const cb of pixel.clickCbs) cb({ x: p.x, y: p.y, pixel, event });
    };
    element.addEventListener('click', this.onCellClick);
    this.measure();
    this.observer = new ResizeObserver(() => {
      this.measure();
      this.onResize();
    });
    this.observer.observe(element, { box: "border-box" });
    this.watchDpr = () => {
      this.dprQuery?.removeEventListener('change', this.dprChanged);
      this.dprQuery = matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      this.dprQuery.addEventListener('change', this.dprChanged);
    };
    this.dprChanged = () => { this.watchDpr(); this.measure(); this.onResize(); };
    this.watchDpr();
    // Initial effects start after the owning app has created its input models.
    // An explicit configure before this microtask wins without a second build.
    this.display.ready = Promise.resolve().then(() => !this.display.destroyed && !this.display.activated ? this.display.configure({}) : false);
    this.rendererReady=Promise.resolve().then(async()=>{
      if(this.disposed)return null;
      if(!this.typographyController.pending&&!this.typographyController.committed)await this.setTypography(this.typography);
      else await this.typographyReady;
      if(this.disposed)return null;
      if(this.fallbackReason)this.display.status='WebGL unavailable; using HTML. '+this.fallbackReason;
      this.onRendererChange(this.rendererInfo);return this.rendererInfo;
    }).catch(error=>{if(this.disposed)return null;this.fallback(error);return this.rendererReady;});
  }
  createDisplay(name) {
    if(name==='webgl2')try {
      const display=new WebGLDisplaySurface(this.element,this.onDisplayChange,error=>{if(this.display===display)this.fallback(error);});return display;
    }catch(error){this.fallbackReason=error.message;}
    const display=new DisplaySurface(this.element,this.onDisplayChange,{attach:false});display.kind='html';return display;
  }
  fallback(error) {
    if(this.disposed||this.fallingBack)return;
    this.fallingBack=true;this.fallbackReason=error.message;
    this.rendererReady=this.switchRenderer('html',this.requestedRenderer,false,false).finally(()=>{this.fallingBack=false;});
  }
  setRenderer(name) {
    if(!rendererNames.has(name))return Promise.reject(Error('Choose html or webgl2 rendering.'));
    return this.rendererReady=this.switchRenderer(name,name,true);
  }
  async switchRenderer(name,requested,persist,waitForTypography=true) {
    const serial=++this.rendererSerial;this.requestedRenderer=requested;
    this.pendingDisplay?.dispose();this.pendingDisplay=null;
    if(persist)this.fallbackReason='';
    if(persist)try{this.element.ownerDocument.defaultView.localStorage.setItem('buffer-renderer-v1',requested);}catch{}
    if(waitForTypography)await this.typographyReady.catch(()=>{});
    if(this.disposed||serial!==this.rendererSerial)return null;
    if(name===this.display.kind){this.onRendererChange(this.rendererInfo);return this.rendererInfo;}
    const old=this.display,settings={...old.settings};
    if(name==='webgl2')this.fallbackReason='';
    const next=this.createDisplay(name);
    this.pendingDisplay=next;
    try {
      let geometry,typography;
      do {
        geometry=this.geometry;typography=this.typography;
        next.layout(geometry.width,geometry.height,geometry.gapX,geometry.gapY,geometry.dpr,geometry);
        if(next.kind==='webgl2')next.commitTypography(next.prepareTypography(typography));
        await next.configure(settings);
      }while(!this.disposed&&serial===this.rendererSerial&&(geometry!==this.geometry||typography!==this.typography));
    }catch(error){next.dispose();this.fallbackReason=error.message;this.onRendererChange(this.rendererInfo);return this.rendererInfo;}
    if(this.disposed||serial!==this.rendererSerial){next.dispose();return null;}
    this.pendingDisplay=null;this.display=next;old.dispose();
    for(const line of this.buffer._lines)line.remove();this.buffer._lines=[];this.buffer._keys=[];
    this.buffer.htmlContainer=next.ink??null;this.buffer.setRenderer(next.kind==='webgl2'?next:null);this.buffer.invalidate();
    next.attach?.();this.element.dataset.renderer=next.kind;
    next.configure(settings);
    if(this.fallbackReason)next.status='WebGL unavailable; using HTML. '+this.fallbackReason;
    this.buffer.draw();this.onDisplayChange();this.onRendererChange(this.rendererInfo);return this.rendererInfo;
  }
  get rendererInfo() {
    const d=this.display,r=d?.renderer;
    return {requested:this.requestedRenderer,effective:d?.kind??'html',ready:!this.disposed&&(d?.kind!=='webgl2'||!!r?.atlas&&!d.lost),
      fallbackReason:this.fallbackReason??'',diagnostics:r?{...r.stats,memoryBytes:r.memoryBytes,glyphs:r.atlas?.glyphs.size??0,glowFormat:r.float?'RGBA16F':'RGBA8',gpuTimingSupported:!!r.timer.ext}: {frames:this.buffer?.stats.frames??0}};
  }
  setCharacterSize(value) {
    return this.setTypography({ size: value });
  }
  refreshDpr() {
    if ((window.devicePixelRatio || 1) !== this.display.dpr) this.dprChanged();
  }
  setFontWeight(value) {
    return this.setTypography({ weight: value });
  }
  setTypography(patch) {
    const previous = this.typographyController.current;
    return this.typographyReady = this.typographyController.set(patch).then(result => {
      if (result && result !== previous) this.onTypographyCommit(result);
      return result;
    });
  }
  get typography() { return this.typographyController.current; }
  get typographyStats() { return { ...typographyStats(this.element.ownerDocument) }; }
  get typographyStatus() { const t = this.typographyController; return t.pending ? "Loading " + fontById(t.requested.font).name : t.error; }
  async waitForComposition() {
    while (this.composing && !this.typographyController.disposed) await new Promise(resolve => this.compositionWaiters.add(resolve));
  }
  measure() {
    const el = this.element;
    el.style.fontSize = `${this.fontSize}px`;
    el.style.fontWeight = String(this.fontWeight);
    el.style.lineHeight = `${this.cellHeight}px`;
    if (this.fontMetrics) this.cellWidth = this.fontMetrics.width;
    else {
      const probe = document.createElement("span");
      probe.textContent = "M".repeat(100);
      probe.style.cssText = "position:absolute;visibility:hidden;white-space:pre";
      el.append(probe);
      this.cellWidth = probe.getBoundingClientRect().width / 100;
      probe.remove();
    }
    this.buffer.cellAspect = this.cellWidth / this.cellHeight;
    const r = el.getBoundingClientRect();
    this.cols = Math.max(1, Math.floor(r.width / this.cellWidth));
    this.menuInset = Math.min(this.menuPadding, Math.max(0, (r.height - this.cellHeight) / 2));
    this.menuRowHeight = this.cellHeight + this.menuInset * 2;
    this.rows = Math.max(1, Math.floor((r.height - this.menuInset * 2) / this.cellHeight));
    this.gapX = (r.width - this.cols * this.cellWidth) / 2;
    this.gapY = (r.height - this.rows * this.cellHeight - this.menuInset * 2) / 2;
    el.style.setProperty('--terminal-menu-padding', this.menuInset + 'px');
    el.style.setProperty('--terminal-menu-height', this.menuRowHeight + 'px');
    el.style.paddingLeft = `${this.gapX}px`;
    el.style.paddingTop = `${this.gapY}px`;
    this.geometry={width:r.width,height:r.height,gapX:this.gapX,gapY:this.gapY,dpr:window.devicePixelRatio||1,cols:this.cols,rows:this.rows,cellWidth:this.cellWidth,cellHeight:this.cellHeight,menuInset:this.menuInset,menuRowHeight:this.menuRowHeight,baseline:this.fontMetrics?.baseline};
    try {this.display.layout(r.width,r.height,this.gapX,this.gapY,this.geometry.dpr,this.geometry);}catch(error){queueMicrotask(()=>this.fallback(error));}
    this.buffer.resize(this.cols, this.rows);
    this.buffer.setCellWidth(this.cellWidth);
  }
  relative(clientX, clientY) {
    const r = this.element.getBoundingClientRect();
    const p = this.display.toSource(clientX - r.left, clientY - r.top);
    const fx = (p.x - this.gapX) / this.cellWidth;
    const sy = p.y - this.gapY;
    const fy = sy < this.menuRowHeight ? sy / this.menuRowHeight : 1 + (sy - this.menuRowHeight) / this.cellHeight;
    return { x: Math.floor(fx), y: Math.floor(fy), fx, fy };
  }
  point(clientX, clientY) {
    const { x, y, fx, fy } = this.relative(clientX, clientY);
    if (fx < 0 || fy < 0 || fx >= this.cols || fy >= this.rows) return null;
    return { x, y, fx, fy };
  }
  client(x, y) {
    const r = this.element.getBoundingClientRect();
    const sy = y < 1 ? y * this.menuRowHeight : y * this.cellHeight + this.menuInset * 2;
    const p = this.display.toDisplay(this.gapX + x * this.cellWidth, this.gapY + sy);
    return { x: r.left + p.x, y: r.top + p.y };
  }
  dispose() {
    this.disposed=true;this.rendererSerial++;
    this.pendingDisplay?.dispose();this.pendingDisplay=null;
    this.typographyController.dispose(); for (const resolve of this.compositionWaiters) resolve(); this.compositionWaiters.clear();
    this.element.removeEventListener("compositionstart", this.compositionStart, true); this.element.removeEventListener("compositionend", this.compositionEnd, true);
    this.observer.disconnect();
    this.dprQuery?.removeEventListener('change', this.dprChanged);
    this.buffer.dispose();
    this.display.dispose();
    this.element.removeEventListener('click', this.onCellClick);
  }
}
