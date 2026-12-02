import { Buffer } from "./index.js";
import { DisplaySurface } from "./display.js";

export const fontWeights = Object.freeze({
  100: "Thin",
  200: "Extra light",
  300: "Light",
  400: "Regular",
  500: "Medium",
  600: "Semi bold",
  700: "Bold",
});
const validateFontWeight = (value) => {
  if (!Number.isInteger(value) || !Object.hasOwn(fontWeights, value))
    throw new RangeError("Font weight must be from 100 to 700 in steps of 100.");
  return value;
};

/** One fixed-pitch HTML framebuffer for the scene and every visible control. */
export class TerminalScreen {
  constructor(
    element,
    {
      fontSize = 16,
      fontWeight = 300,
      lineHeight = Math.round((fontSize * 17) / 13),
      onResize = () => {},
      onDisplayChange = () => {},
      menuPadding = 0,
    } = {},
  ) {
    this.element = element;
    this.fontSize = fontSize;
    this.fontWeight = validateFontWeight(fontWeight);
    this.cellHeight = lineHeight;
    this.onResize = onResize;
    this.menuPadding = Math.max(0, Math.min(8, Number(menuPadding) || 0));
    this.display = new DisplaySurface(element, onDisplayChange);
    this.buffer = new Buffer(1, 1, this.display.ink);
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
    if (!Number.isInteger(value) || value < 10 || value > 24)
      throw new RangeError(
        "Character size must be an integer from 10 to 24 pixels.",
      );
    this.fontSize = value;
    this.cellHeight = Math.round((value * 17) / 13);
    this.measure();
  }
  refreshDpr() {
    if ((window.devicePixelRatio || 1) !== this.display.dpr) this.dprChanged();
  }
  setFontWeight(value) {
    this.fontWeight = validateFontWeight(value);
    this.measure();
  }
  measure() {
    const el = this.element;
    el.style.fontSize = `${this.fontSize}px`;
    el.style.fontWeight = String(this.fontWeight);
    el.style.lineHeight = `${this.cellHeight}px`;
    const probe = document.createElement("span");
    probe.textContent = "M".repeat(100);
    probe.style.cssText = "position:absolute;visibility:hidden;white-space:pre";
    el.append(probe);
    this.cellWidth = probe.getBoundingClientRect().width / 100;
    this.buffer.cellAspect = this.cellWidth / this.cellHeight;
    probe.remove();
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
    this.observer.disconnect();
    this.dprQuery?.removeEventListener('change', this.dprChanged);
    this.buffer.dispose();
    this.display.dispose();
    this.element.removeEventListener('click', this.onCellClick);
  }
}
