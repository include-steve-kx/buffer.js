import { WorldCamera } from "./camera2d.js";
export class GridViewport {
  constructor(
    element,
    buffer,
    { fontSize = 13, lineHeight = 17, onChange = () => {} } = {},
  ) {
    this.element = element;
    this.buffer = buffer;
    this.fontSize = fontSize;
    this.lineHeight = lineHeight;
    this.onChange = onChange;
    this.camera = new WorldCamera();
    this.measure();
    this.observer = new ResizeObserver(() => this.measure());
    this.observer.observe(element.parentElement);
  }
  get centerX() {
    return this.camera.x;
  }
  set centerX(v) {
    this.camera.x = v;
  }
  get centerY() {
    return this.camera.y;
  }
  set centerY(v) {
    this.camera.y = v;
  }
  get zoom() {
    return this.camera.zoom;
  }
  measure() {
    const el = this.element;
    el.style.fontSize = `${this.fontSize * this.zoom}px`;
    el.style.lineHeight = `${this.lineHeight * this.zoom}px`;
    const probe = document.createElement("span");
    probe.textContent = "M".repeat(100);
    probe.style.cssText = "position:absolute;visibility:hidden;white-space:pre";
    el.append(probe);
    this.cellWidth = probe.getBoundingClientRect().width / 100;
    probe.remove();
    this.cellHeight = this.lineHeight * this.zoom;
    this.baseCellWidth = this.cellWidth / this.zoom;
    this.bounds = el.parentElement.getBoundingClientRect();
    this.sizeX = Math.ceil(this.bounds.width / this.cellWidth) + 2;
    this.sizeY = Math.ceil(this.bounds.height / this.cellHeight) + 2;
    this.buffer.resize(this.sizeX, this.sizeY);
    this.place();
  }
  place() {
    const bounds = this.element.parentElement.getBoundingClientRect();
    this.bounds = bounds;
    this.camera.setBounds({
      x: 0,
      y: 0,
      width: bounds.width / this.baseCellWidth,
      height: bounds.height / this.lineHeight,
    });
    const start = this.camera.screenToWorld(0, 0);
    this.originX = Math.floor(start.x);
    this.originY = Math.floor(start.y);
    const p = this.camera.worldToScreen(this.originX, this.originY);
    this.gapX = p.x * this.baseCellWidth;
    this.gapY = p.y * this.lineHeight;
    Object.assign(this.element.style, {
      left: `${this.gapX}px`,
      top: `${this.gapY}px`,
      width: `${this.sizeX * this.cellWidth}px`,
    });
    this.onChange();
  }
  hitTest(clientX, clientY) {
    const r = this.element.parentElement.getBoundingClientRect(),
      px = clientX - r.left,
      py = clientY - r.top;
    if (px < 0 || py < 0 || px >= r.width || py >= r.height) return null;
    const p = this.camera.screenToWorld(
      px / this.baseCellWidth,
      py / this.lineHeight,
    );
    const x = Math.floor(p.x),
      y = Math.floor(p.y);
    return {
      x,
      y,
      fx: p.x,
      fy: p.y,
      sx: x - this.originX,
      sy: y - this.originY,
    };
  }
  setZoom(value, clientX, clientY) {
    if (!Number.isFinite(value)) throw new RangeError("Zoom must be finite.");
    const before =
      clientX === undefined ? null : this.hitTest(clientX, clientY);
    this.camera.zoom = Math.max(0.25, Math.min(8, value));
    this.measure();
    if (before) {
      const after = this.hitTest(clientX, clientY);
      if (after) {
        this.camera.x += before.fx - after.fx;
        this.camera.y += before.fy - after.fy;
        this.place();
      }
    }
  }
  pan(dx, dy) {
    this.camera.x += dx;
    this.camera.y += dy;
    this.place();
  }
  home() {
    this.camera.home();
    this.place();
  }
  dispose() {
    this.observer.disconnect();
  }
}
