// Source indices stay in UTF-16 units for native textarea selection. Display
// cells expand literal tabs to two-column stops, matching the code editor.
export function textMetrics(value) {
  let start = 0, width = 0;
  const lines = String(value).split("\n").map(raw => {
    let source = start; const indices = [], cells = [];
    for (const c of raw) {
      if (c !== "\r") {
        const size = c === "\t" ? 2 - cells.length % 2 : 1;
        for (let i = 0; i < size; i++) { cells.push(c === "\t" ? " " : c); indices.push(source); }
      }
      source += c.length;
    }
    indices.push(source); width = Math.max(width, indices.length);
    const line = { text: cells.join(""), cells, indices, start, end: source }; start += raw.length + 1; return line;
  });
  return { lines, width, height: lines.length };
}
export function textCaret(metrics, index) {
  let y = metrics.lines.findIndex(line => index <= line.end); if (y < 0) y = metrics.lines.length - 1;
  const line = metrics.lines[y]; let x = line.indices.findIndex(i => i >= index);
  if (x < 0) x = line.indices.length - 1;
  return { x, y };
}
export function textIndexAt(metrics, x, y) {
  const line = metrics.lines[Math.max(0, Math.min(metrics.lines.length - 1, Math.floor(y)))];
  return line.indices[Math.max(0, Math.min(line.indices.length - 1, Math.floor(x)))];
}
export function editorPointIndex(value, region, point) {
  const v = region.editorViewport;
  return textIndexAt(v.state.metrics?.value === value ? v.state.metrics : textMetrics(value),
    (point.fx ?? point.x) - region.x - v.x + v.state.x, (point.fy ?? point.y) - region.y - v.y + v.state.y);
}
