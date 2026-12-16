import { displayDefaults, displaySettings, bloomParameters, buildLensMap, displayToSource, sourceToDisplay } from './display-model.js';
let serial = 0;
const ns = 'http://www.w3.org/2000/svg';
const svgNode = (name, attrs = {}) => { const node = document.createElementNS(ns, name); for (const [k,v] of Object.entries(attrs)) node.setAttribute(k, String(v)); return node; };
const attributes = (node, attrs) => { for (const [key, value] of Object.entries(attrs)) if (node.getAttribute(key) !== String(value)) node.setAttribute(key, String(value)); };
export class DisplaySurface {
  constructor(stage, onChange = () => {}, { attach = true } = {}) {
    this.stage = stage; this.onChange = onChange; this.settings = { ...displayDefaults }; this.width = this.height = 0; this.dpr = 1;
    this.request = 0; this.map = null; this.ready = this.lensReady = Promise.resolve(); this.status = ''; this.builds = 0; this.destroyed = false; this.activated = false;
    this.filterBuilds = 0; this.filterKind = ''; this.nodes = {}; this.lensUrl = null;
    this.activeMethod = 'none';
    this.presentation = document.createElement('div'); this.presentation.className = 'terminal-presentation'; this.presentation.setAttribute('aria-hidden', 'true');
    this.ink = document.createElement('div'); this.ink.className = 'terminal-ink'; this.presentation.append(this.ink);
    this.texture = document.createElement('div'); this.texture.className = 'terminal-display-texture'; this.texture.setAttribute('aria-hidden', 'true');
    for (const name of ['led', 'scanlines', 'vignette']) { const layer = document.createElement('span'); layer.className = 'display-' + name; this.texture.append(layer); }
    if (attach) this.attach(); this.updateTexture();
  }
  attach() { this.stage.append(this.presentation, this.texture); }
  updateTexture() {
    const s = this.settings, enabled = s.enabled;
    this.texture.hidden = !enabled || !(s.led && s.ledStrength || s.scanlines && s.scanlineStrength || s.vignette && s.vignetteStrength);
    if (this.presentation.parentNode === this.stage) this.stage.dataset.displayEffects = enabled ? 'on' : 'off';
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
  }
  configure(value) {
    if (this.destroyed) return Promise.resolve(false);
    const next = displaySettings(value, this.settings), previous = this.settings; this.activated = true; this.settings = next; this.updateTexture();
    const active = next.enabled && next.fisheye && next.fisheyeStrength > 0;
    if (!active) { this.cancelMap(); this.status = ''; this.lensReady = Promise.resolve(false); this.onChange(); }
    else if (next.fisheyeStrength !== previous.fisheyeStrength || !this.map && !this.pending) { this.cancelMap(); this.prepareLens(); }
    else { this.syncFilter(); this.onChange(); }
    // Bloom edits reuse pending lens work and its public promise identity.
    this.ready = this.lensReady;
    return this.ready;
  }
  cancelMap() {
    this.request++; this.pending?.cancel(); this.pending = null;
    this.map = null; this.lensUrl = null; this.syncFilter();
  }
  clearFilter() {
    this.presentation.style.filter = ''; this.ink.style.transform = '';
    this.svg?.remove(); this.svg = this.filter = null; this.filterKind = ''; this.nodes = {};
    if (this.presentation.parentNode === this.stage) { delete this.stage.dataset.fisheye; delete this.stage.dataset.bloom; }
  }
  syncFilter() {
    const bloom = bloomParameters(this.settings, this.dpr), lens = !!(this.settings.enabled && this.map);
    this.activeMethod = bloom.active ? this.settings.bloomMethod : 'none';
    if (this.presentation.parentNode === this.stage) this.stage.dataset.bloomMethod = this.activeMethod;
    if (this.destroyed || !this.activated || !(this.width > 0 && this.height > 0) || !lens && !bloom.active) { this.clearFilter(); return; }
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
    const kind = `${lens}:${bloom.active}:${soft}`, input = lens ? 'warped' : 'SourceGraphic';
    if (kind !== this.filterKind) {
      this.filter.replaceChildren(); this.nodes = {}; this.filterKind = kind; this.filterBuilds++;
      if (lens) {
        this.nodes.image = svgNode('feImage', { preserveAspectRatio: 'none', result: 'lens', 'color-interpolation-filters': 'sRGB' });
        this.nodes.displace = svgNode('feDisplacementMap', { in: 'SourceGraphic', in2: 'lens', xChannelSelector: 'R', yChannelSelector: 'G', result: 'warped', 'color-interpolation-filters': 'sRGB' });
        this.filter.append(this.nodes.image, this.nodes.displace);
      }
      if (bloom.active) {
        const linear = { 'color-interpolation-filters': 'linearRGB' };
        if(!soft){this.nodes.cutoff = svgNode('feColorMatrix', { in: input, type: 'matrix', result: 'bright-mask', ...linear });
        // Mask the source alpha as well: antialiased glyph fringes keep their
        // original coverage instead of becoming opaque in the bright pass.
        this.nodes.bright = svgNode('feComposite', { in: input, in2: 'bright-mask', operator: 'in', result: 'bright', ...linear });}
        this.nodes.blur = svgNode('feGaussianBlur', { in: soft?input:'bright', result: 'glow', ...linear });
        // Preserve the original DOM colors in the final display-space add.
        // Round-tripping the base through 8-bit linear filter buffers can turn
        // dark, softly shaded colors into visible rectangular bands.
        this.nodes.add = svgNode('feComposite', { in: input, in2: 'glow', operator: 'arithmetic', k1: 0, k2: 1, k4: 0, 'color-interpolation-filters': 'sRGB' });
        this.filter.append(...[this.nodes.cutoff, this.nodes.bright, this.nodes.blur, this.nodes.add].filter(Boolean));
      }
    }
    if (lens) {
      for (const node of [this.nodes.image, this.nodes.displace]) attributes(node, { width: this.width, height: this.height });
      attributes(this.nodes.image, { href: this.lensUrl }); attributes(this.nodes.displace, { scale: this.map.scale });
      this.ink.style.transform = `translate(${this.map.bias}px, ${this.map.bias}px)`;
      if (this.presentation.parentNode === this.stage) this.stage.dataset.fisheye = 'on';
    } else { this.ink.style.transform = ''; if (this.presentation.parentNode === this.stage) delete this.stage.dataset.fisheye; }
    if (bloom.active) {
      const k = bloom.slope;
      if(this.nodes.cutoff)attributes(this.nodes.cutoff, { values: `0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${.2126 * k} ${.7152 * k} ${.0722 * k} 0 ${-bloom.threshold * k}` });
      attributes(this.nodes.blur, { stdDeviation: bloom.deviation });
      attributes(this.nodes.add, { k3: bloom.strength }); if (this.presentation.parentNode === this.stage) this.stage.dataset.bloom = 'on';
    } else if (this.presentation.parentNode === this.stage) delete this.stage.dataset.bloom;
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
          this.map = map; this.lensUrl = url; this.syncFilter(); this.builds++; this.status = '';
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
  dispose() { if(this.destroyed)return;this.destroyed = true; this.cancelMap(); const attached=this.presentation.parentNode===this.stage;this.presentation.remove(); this.texture.remove();if(attached){delete this.stage.dataset.displayEffects;delete this.stage.dataset.bloomMethod;} }
}
