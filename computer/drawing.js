import { normalizePath } from "./filesystem.js";
export function drawingSnapshot(d) {
  return { activeLayer: d.activeLayer, layers: d.layers.map(l => ({ name: l.name, visible: l.visible, cells: [...l.cells].map(([k, v]) => [k, { ...v }]) })) };
}
export function drawingLayers(data) {
  const input = data.layers ?? [{ name: "Drawing", visible: true, cells: data.cells ?? [] }];
  if (!Array.isArray(input) || !input.length || input.length > 8) throw new Error("A drawing needs 1–8 layers.");
  let count = 0; const names = new Set();
  return input.map(l => {
    if (typeof l.name !== "string" || !l.name.trim() || l.name.length > 40 || names.has(l.name) || !Array.isArray(l.cells)) throw new Error("Invalid drawing layer.");
    names.add(l.name); count += l.cells.length; if (count > 60_000) throw new Error("Drawing limit: 60,000 cells.");
    for (const [key, cell] of l.cells) {
      if (!/^-?\d+,-?\d+$/.test(key) || !key.split(",").every(n => Math.abs(Number(n)) <= 1_000_000) || typeof cell?.c !== "string" || !/^[\x20-\x7e]$/.test(cell.c)) throw new Error("Drawing cells must contain printable ASCII.");
      for (const field of ["color", "backgroundColor"]) if (cell[field] !== undefined && !/^#[\da-f]{6}$/i.test(cell[field])) throw new Error("Invalid drawing color.");
    }
    return { name: l.name, visible: l.visible !== false, cells: new Map(l.cells.map(([key, cell]) => [key, { ...cell }])) };
  });
}
export function createDrawing(data = {}) {
  const layers = drawingLayers(data);
  return {
    path: normalizePath(data.path ?? "/Projects/drawing.ascii.json"), layers,
    activeLayer: layers.some(l => l.name === data.activeLayer) ? data.activeLayer : layers[0].name,
    get cells() { return this.layers.find(l => l.name === this.activeLayer).cells; },
    set cells(value) { this.layers.find(l => l.name === this.activeLayer).cells = value; },
    camera: { x: Number.isFinite(data.camera?.x) ? data.camera.x : 0, y: Number.isFinite(data.camera?.y) ? data.camera.y : 0, zoom: Number.isFinite(data.camera?.zoom) ? Math.max(0.25, Math.min(8, data.camera.zoom)) : 1 },
    brush: /^[\x20-\x7e]$/.test(data.brush) ? data.brush : "#", sprite: data.sprite || "robot", tool: data.tool || "brush", undo: [], redo: [], dirty: !!data.dirty,
  };
}
export function restoreDrawing(d, snapshot) { d.layers = drawingLayers(snapshot); d.activeLayer = d.layers.some(l => l.name === snapshot.activeLayer) ? snapshot.activeLayer : d.layers[0].name; }
