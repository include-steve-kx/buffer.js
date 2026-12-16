// Only explicit buttons (including icon buttons and menu items) summon hover
// help. Canvases, editors, surfaces and drag handles never obstruct themselves.
export function tooltipFor(region) {
  if (!region || region.tooltipAnchor !== "button" || region.input || region.viewport || region.drawing || region.graph || region.creative || region.program || region.dragWindow || region.resizeWindow) return null;
  return region.tooltip || null;
}
// Hover help is another character-grid composition, never a DOM overlay.
export class GridTooltips {
  constructor(delay = 550) {
    this.delay = delay;
    this.current = null;
    this.visible = false;
    this.layout = null;
  }
  dismiss() {
    this.suppressed = this.current?.key;
    this.visible = false;
    this.layout = null;
  }
  // A layout change must re-arm a stationary hover, rather than suppress it.
  reset() {
    this.current = null;
    this.suppressed = null;
    this.visible = false;
    this.layout = null;
  }
  update(ui, pointer, now, blocked = false) {
    const before = this.visible;
    const region = !blocked && pointer ? ui.hit(pointer.x, pointer.y) : null;
    const text = tooltipFor(region);
    const key = text ? region.id + ":" + text : null;
    if (key !== this.current?.key) {
      this.current = key ? { key, region, text, readyAt: now + this.delay } : null;
      this.visible = false;
      this.layout = null;
      if (key !== this.suppressed) this.suppressed = null;
    } else if (this.current) this.current.region = region;
    if (this.current && key !== this.suppressed && now >= this.current.readyAt)
      this.visible = true;
    return before !== this.visible;
  }
  paint(ui) {
    if (!this.visible || !this.current || ui.buffer.width < 8 || ui.buffer.height < 4) return;
    const { region, text } = this.current;
    const width = Math.min(52, ui.buffer.width - 2, text.length + 4);
    const lines = [];
    for (const paragraph of text.split("\n")) {
      let line = "";
      for (const word of paragraph.split(/\s+/)) {
        if (line && line.length + word.length + 1 > width - 4) {
          lines.push(line);
          line = "";
        }
        line += (line ? " " : "") + word;
        while (line.length > width - 4) {
          lines.push(line.slice(0, width - 4));
          line = line.slice(width - 4);
        }
      }
      if (line) lines.push(line);
    }
    const height = Math.min(lines.length + 2, ui.buffer.height - 1);
    let x = region.x, y = region.y + region.height + 1;
    if (region.id.startsWith("tool-")) {
      x += region.width + 2;
      y = region.y;
    }
    if (y + height >= ui.buffer.height) y = region.y - height - 1;
    x = Math.max(0, Math.min(x, ui.buffer.width - width - 1));
    y = Math.max(1, Math.min(y, ui.buffer.height - height - 1));
    ui.box(x, y, width, height);
    lines.slice(0, height - 2).forEach((line, i) => ui.text(x + 2, y + 1 + i, line));
    this.layout = { x, y, width, height, text, id: region.id };
  }
}
