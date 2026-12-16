// Camera coordinates are continuous. Rounding is reserved for selecting a world cell.
export class WorldCamera {
  constructor({ x = 0, y = 0, zoom = 1 } = {}) {
    this.x = x;
    this.y = y;
    this.zoom = zoom;
    this.bounds = { x: 0, y: 0, width: 1, height: 1 };
  }
  setBounds(bounds) {
    this.bounds = { ...bounds };
  }
  screenToWorld(sx, sy) {
    const b = this.bounds;
    return {
      x: this.x + (sx - b.x - b.width / 2) / this.zoom,
      y: this.y + (sy - b.y - b.height / 2) / this.zoom,
    };
  }
  worldToScreen(x, y) {
    const b = this.bounds;
    return {
      x: b.x + b.width / 2 + (x - this.x) * this.zoom,
      y: b.y + b.height / 2 + (y - this.y) * this.zoom,
    };
  }
  zoomAt(
    value,
    sx = this.bounds.x + this.bounds.width / 2,
    sy = this.bounds.y + this.bounds.height / 2,
  ) {
    if (!Number.isFinite(value)) throw new RangeError("Zoom must be finite.");
    const before = this.screenToWorld(sx, sy);
    this.zoom = Math.max(0.25, Math.min(8, value));
    const after = this.screenToWorld(sx, sy);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
  }
  panScreen(dx, dy) {
    this.x -= dx / this.zoom;
    this.y -= dy / this.zoom;
  }
  home() {
    this.x = 0;
    this.y = 0;
  }
}
