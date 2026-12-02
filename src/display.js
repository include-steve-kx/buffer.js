import { displayDefaults, displaySettings, buildLensMap, displayToSource, sourceToDisplay } from './display-model.js';
let serial = 0;
const ns = 'http://www.w3.org/2000/svg';
const svgNode = (name, attrs = {}) => { const node = document.createElementNS(ns, name); for (const [k,v] of Object.entries(attrs)) node.setAttribute(k, String(v)); return node; };
export class DisplaySurface {
  constructor(stage, onChange = () => {}) {
    this.stage = stage; this.onChange = onChange; this.settings = { ...displayDefaults }; this.width = this.height = 0; this.dpr = 1;
    this.request = 0; this.map = null; this.ready = Promise.resolve(); this.status = ''; this.builds = 0; this.destroyed = false; this.activated = false;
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
  }
  configure(value) {
    const next = displaySettings(value, this.settings), previous = this.settings; this.activated = true; this.settings = next; this.updateTexture();
    const active = next.enabled && next.fisheye && next.fisheyeStrength > 0;
    if (!active) { this.cancelMap(); this.status = ''; this.ready = Promise.resolve(false); this.onChange(); }
    else if (!this.map || next.fisheyeStrength !== previous.fisheyeStrength) { this.cancelMap(); this.prepareLens(); }
    else this.onChange();
    return this.ready;
  }
  cancelMap() {
    this.request++; this.pending?.cancel(); this.pending = null;
    this.map = null; this.presentation.style.filter = ''; this.ink.style.transform = ''; this.svg?.remove(); this.svg = null;
    delete this.stage.dataset.fisheye;
  }
  prepareLens() {
    if (!(this.width > 0 && this.height > 0) || this.destroyed) { this.ready = Promise.resolve(false); return; }
    const token = ++this.request, map = buildLensMap(this.width, this.height, this.settings.fisheyeStrength);
    this.status = 'Preparing fisheye'; this.onChange();
    this.ready = new Promise(resolve => {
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
          const id = 'terminal-fisheye-' + ++serial, svg = svgNode('svg', { width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false' }); svg.classList.add('terminal-filter-definitions');
          const defs = svgNode('defs'), filter = svgNode('filter', { id, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', x: 0, y: 0, width: map.width, height: map.height, 'color-interpolation-filters': 'sRGB' });
          filter.append(svgNode('feImage', { href: url, x: 0, y: 0, width: map.width, height: map.height, preserveAspectRatio: 'none', result: 'lens' }), svgNode('feDisplacementMap', { in: 'SourceGraphic', in2: 'lens', scale: map.scale, xChannelSelector: 'R', yChannelSelector: 'G' }));
          defs.append(filter); svg.append(defs); this.stage.append(svg); this.svg = svg;
          // Byte128 is the neutral map value. Translate SourceGraphic by the exact
          // SVG128/255 bias, so zero displacement leaves the grid centered.
          this.ink.style.transform = `translate(${map.bias}px, ${map.bias}px)`;
          this.presentation.style.filter = `url("#${id}")`; this.map = map; this.builds++; this.status = ''; this.stage.dataset.fisheye = 'on';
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
  dispose() { this.destroyed = true; this.cancelMap(); this.presentation.remove(); this.texture.remove(); delete this.stage.dataset.displayEffects; }
}
