// A passive pointer move changes only the previous and next target cells.
// Keep these updates inside the original Buffer and display-filter pipeline.
export class PointerHighlight {
  reset() { this.saved = null; }
  capture(buffer, point, foreground, background) {
    this.saved = null;
    const cell = point && buffer.get(point.x, point.y);
    if (!cell) return;
    this.saved = { x: point.x, y: point.y, c: cell.c, color: cell.color, backgroundColor: cell.backgroundColor };
    buffer.set(point.x, point.y, cell.c, foreground, background);
  }
  move(buffer, point, foreground, background) {
    if (this.saved) { const p = this.saved; buffer.set(p.x, p.y, p.c, p.color, p.backgroundColor); }
    this.capture(buffer, point, foreground, background);
  }
}

export function passivePointerChange(previous, next) {
  const sensitive = region => region && ['creative', 'program', 'drawing', 'graph', 'viewport', 'dragWindow', 'resizeWindow', 'scrollbar', 'input', 'appId'].some(key => region[key]);
  if (sensitive(previous) || sensitive(next)) return false;
  if (previous?.id === next?.id) return true;
  return !!((!previous || previous.block) && (!next || next.block) && previous?.cursor === next?.cursor);
}
