import { Buffer } from "./index.js";
import { DisplaySurface } from "./display.js";
import { fonts, fontById, resolveTypography } from "./fonts.js";
import { TypographyController, fontStack, prepareTypography, typographyStats } from "./typography.js";
export { fontWeights } from "./fonts.js";

/** One fixed-pitch HTML framebuffer for the scene and every visible control. */
export class TerminalScreen {
  constructor(
    element,
    {
      fontSize = 16,
      font = "ibm-plex-mono",
      fontWeight = 300,
      lineHeight,
      onResize = () => {},
      onDisplayChange = () => {},
      menuPadding = 0,
      onTypographyChange = () => {},
      beforeTypographyChange = () => {},
      onTypographyCommit = () => {},
    } = {},
  ) {
    this.element = element;
    const initial = resolveTypography({ font, size: fontSize, weight: fontWeight });
    this.fontSize = fontSize;
    this.fontId = initial.font;
    this.fontWeight = initial.weight;
    this.cellHeight = lineHeight ?? Math.round(fontSize * fontById(font).lineRatio);
    this.onTypographyChange = onTypographyChange; this.beforeTypographyChange = beforeTypographyChange;
    this.onTypographyCommit = onTypographyCommit;
    this.fonts = fonts; this.composing = false; this.compositionWaiters = new Set();
    this.typographyController = new TypographyController({ initial: { font: this.fontId, size: fontSize, weight: fontWeight },
      prepare: value => prepareTypography(value, element.ownerDocument),
      beforeCommit: () => this.waitForComposition(),
      commit: (value, metrics) => {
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
    this.display = new DisplaySurface(element, onDisplayChange);
    this.buffer = new Buffer(1, 1, this.display.ink);
    this.display.bindCells(() => ({ buffer: this.buffer, cols: this.cols, rows: this.rows,
      cellWidth: this.cellWidth, cellHeight: this.cellHeight, gapX: this.gapX, gapY: this.gapY,
      menuInset: this.menuInset, menuRowHeight: this.menuRowHeight, dpr: this.display.dpr,
      fontFamily: fontStack(fontById(this.fontId)), fontSize: this.fontSize, fontWeight: this.fontWeight,
    }), callback => { this.buffer.onAfterDraw = callback; });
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
    this.display.layout(r.width, r.height, this.gapX, this.gapY, window.devicePixelRatio || 1);
    this.buffer.resize(this.cols, this.rows);
    this.buffer.setCellWidth(this.cellWidth);
    this.display.refreshCells();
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
    this.typographyController.dispose(); for (const resolve of this.compositionWaiters) resolve(); this.compositionWaiters.clear();
    this.element.removeEventListener("compositionstart", this.compositionStart, true); this.element.removeEventListener("compositionend", this.compositionEnd, true);
    this.observer.disconnect();
    this.dprQuery?.removeEventListener('change', this.dprChanged);
    this.buffer.onAfterDraw = null; this.buffer.dispose();
    this.display.dispose();
    this.element.removeEventListener('click', this.onCellClick);
  }
}
