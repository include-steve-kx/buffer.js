import { sprites } from "../src/sprites.js";

const tools = [
  ["brush", "B", "Brush: draw with the selected character."],
  ["erase", "E", "Erase cells on the active layer."],
  ["stamp", "S", "Stamp the selected sprite."],
  ["text", "T", "Click a cell and type text."],
  ["pan", "Pan", "Drag to pan this document (V)."],
];
const commands = [["save", "Save"], ["undo", "Undo"], ["redo", "Redo"], ["layers", "Layers"], ["clear", "Clear"]];

export function drawingLayout(r) {
  const help = { x: r.x + r.width - 3, y: r.y, width: 3, height: 1 };
  const visible = []; let x = r.x;
  for (let i = 0; i < commands.length; i++) {
    const [id, label] = commands[i], width = label.length + 2;
    if (x + width + (i < commands.length - 1 ? 4 : 0) > help.x - 1) break;
    visible.push({ id, label, x, y: r.y, width }); x += width + 1;
  }
  const pitch = r.height >= 18 ? 2 : 1;
  const dock = { x: r.x, y: r.y + 2, width: 7, height: Math.max(3, Math.min(r.height - 2, pitch * 5 + 4)), pitch };
  const toolCount = dock.height >= pitch * 5 + 4 ? 5 : Math.min(5, Math.max(1, dock.height - 3));
  return { canvas: { ...r }, help, commands: visible, more: visible.length < commands.length ? { x, y: r.y, width: 3 } : null, dock, toolCount, completeTools: toolCount === 5 && dock.height >= pitch * 5 + 4 };
}

export function renderDrawing(ctx, win, ui, r) {
  const d = win.data, layout = drawingLayout(r), canvas = layout.canvas;
  d.canvas = canvas;
  for (let sy = 0; sy < canvas.height; sy++) for (let sx = 0; sx < canvas.width; sx++) {
    const x = Math.floor(d.camera.x + sx / d.camera.zoom), y = Math.floor(d.camera.y + sy / d.camera.zoom);
    let cell;
    for (const layer of d.layers) if (layer.visible) { const next = layer.cells.get(x + "," + y); if (next) cell = { ...cell, ...next }; }
    ui.buffer.set(canvas.x + sx, canvas.y + sy, cell?.c ?? " ", cell?.color ?? ctx.theme.foreground, cell?.backgroundColor ?? ctx.theme.background);
  }
  // Register the canvas first; floating controls own the cells they cover.
  ui.region(`${win.id}-canvas`, "Drawing", canvas.x, canvas.y, canvas.width, canvas.height, null, { drawing: win, viewport: win, cursor: d.tool === "erase" ? "eraser" : d.tool === "pan" ? "grab" : d.tool === "text" ? "text" : d.tool === "stamp" ? "crosshair" : "pencil" });

  const actions = {
    save: () => ctx.saveDrawing(win), undo: () => ctx.undoDrawing(win), redo: () => ctx.redoDrawing(win),
    layers: () => ctx.menu(ctx.drawingMenu(win)), clear: () => { ctx.rememberDrawing(win); d.cells.clear(); ctx.changed(); },
  };
  const disabled = id => id === "undo" ? !d.undo.length : id === "redo" ? !d.redo.length : false;
  for (const button of layout.commands) ui.button(`${win.id}-${button.id}`, button.label, button.x, button.y, button.width, actions[button.id], { overlay: true, disabled: disabled(button.id), tooltip: button.id === "layers" ? "Add, select, hide, clear or delete layers." : button.label + " this drawing." });
  if (layout.more) ui.button(`${win.id}-commands-more`, "...", layout.more.x, layout.more.y, 3, () => ctx.menu(commands.slice(layout.commands.length).map(([id, label]) => ({ label, disabled: disabled(id), action: actions[id] }))), { bare: true, overlay: true, tooltip: "More document commands." });
  ui.button(`${win.id}-help`, "?", layout.help.x, layout.help.y, 3, () => ctx.showHelp("Draw", "B: brush. E: erase. S: sprite stamp. T: click and type. V: pan. Change the glyph in the left dock's brush field; choose a sprite with Spr.\n\nWheel pans. Ctrl/Command/Alt+wheel or pinch zooms. Middle-drag or Space+drag pans. +/- zoom; Home centers.\n\nSave writes the virtual document. Undo/Redo restores strokes. Layers manages independent drawing layers. Clear empties the active layer."), { overlay: true, description: "Drawing help", tooltip: "Open drawing and navigation help." });

  const dock = layout.dock; ui.box(dock.x, dock.y, dock.width, dock.height);
  ui.region(`${win.id}-tool-dock`, "Drawing tools", dock.x, dock.y, dock.width, dock.height, null, { block: true });
  const selectTool = id => { d.tool = id; ctx.changed(); };
  const chooseSprite = () => ctx.menu(sprites.map(s => ({ label: s.name, action: () => { d.sprite = s.id; selectTool("stamp"); } })));
  const setBrush = value => { const char = [...value][0] ?? "#"; if (!/^[\x20-\x7e]$/.test(char)) throw new Error("Use a printable ASCII brush character."); d.brush = char; ctx.changed(); };
  for (let i = 0; i < layout.toolCount; i++) {
    const [id, label, tooltip] = tools[i];
    ui.button(`${win.id}-tool-${id}`, label, dock.x + 1, dock.y + 1 + i * dock.pitch, 5, () => selectTool(id), { active: d.tool === id, tooltip, description: tooltip });
  }
  if (layout.completeTools) {
    const y = dock.y + 1 + 5 * dock.pitch;
    const brush = ui.input(`${win.id}-brush`, "Brush character", d.brush, dock.x + 2, y, 3, setBrush);
    if (brush) brush.tooltip = "Set the brush character.";
    ui.button(`${win.id}-sprite`, "Spr", dock.x + 1, y + 1, 5, chooseSprite, { tooltip: "Choose a sprite to stamp." });
  } else ui.button(`${win.id}-tool-more`, "...", dock.x + 1, dock.y + dock.height - 2, 5, () => ctx.menu([
    ...tools.map(([id]) => ({ label: id[0].toUpperCase() + id.slice(1), checked: d.tool === id, action: () => selectTool(id) })),
    { label: "Brush character", action: () => ctx.prompt("Brush", "Character", d.brush, setBrush) },
    { label: "Sprite", action: chooseSprite },
  ]), { tooltip: "All tools, brush character and sprites." });
}
