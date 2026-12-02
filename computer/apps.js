import { effects } from "../src/effects.js";
import { sprites } from "../src/sprites.js";
import { themes } from "../src/themes.js";
import { fontWeights } from "../src/terminal.js";
import { parentPath, fileName, normalizePath } from "./filesystem.js";
import { appIcons } from "./icons.js";
import { renderUtility } from "./utility-apps.js";
import { creativeApps, bonusApps, isCreative } from "./creative/catalog.js";
import { renderCreative, renderPlayroom } from "./creative/apps.js";
import { renderPhoto } from "./photo-booth.js";

export const applications = [
  { id: "files", name: "Files", art: " .--.    \n |  |___ \n |      |\n |______|" },
  { id: "code", name: "Code", art: " .------.\n | {  } |\n |  ;   |\n '------'" },
  { id: "terminal", name: "Terminal", art: " .------.\n | >_   |\n |      |\n '------'" },
  { id: "draw", name: "Draw", art: "     / / \n   / /   \n /_/     \n '       " },
  { id: "effects", name: "Effects", art: "   .*.   \n .* @ *. \n  * . *  \n   '*'   " },
  { id: "settings", name: "Settings", art: " .-----. \n |--o--| \n |-o---| \n '-----' " },
  { id: "calculator", name: "Calculator", description: "Arithmetic, scientific functions and calculation history." },
  { id: "graph", name: "Graph", description: "Plot expressions, zoom and inspect coordinates." },
  { id: "calendar", name: "Calendar", description: "Browse months and open notes for a date." },
  { id: "notebook", name: "Notebook", description: "Write and save plain-text notes on the shared virtual disk." },
  { id: "music", name: "Music", description: "Radio stations, online audio and local music files." },
  { id: "clock", name: "Clock", description: "Local clock, countdown timer and stopwatch." },
  { id: "launcher", name: "Launcher", description: "Find and launch every application." },
  { id: "photobooth", name: "Photo Booth", description: "Live ASCII camera, nine effect previews, adjustments and saved photos." },
  ...creativeApps, ...bonusApps,
  { id: "playroom", name: "Playroom", description: "A separate creative computer: find, play and edit 27 pieces.", launcher: false },
].map(app => ({ ...app, art: appIcons[app.id][0], description: app.description ?? ({ files: "Browse and manage virtual files.", code: "Edit, save and run JavaScript.", terminal: "Run browser-only commands and programs.", draw: "Draw characters and stamp sprites on layers.", effects: "Play 17 text and software 3D effects.", settings: "Theme, typography, animation and screensaver settings." })[app.id] }));

function flow(ui, win, r) {
  let x = r.x, y = r.y;
  return {
    button(key, label, action, options = {}) {
      const width = Math.min(r.width, label.length + 4);
      if (x + width > r.x + r.width) { x = r.x; y += 2; }
      ui.button(`${win.id}-${key}`, label, x, y, width, action, options); x += width + 1;
    },
    get bottom() { return y + 2; },
  };
}
function field(ui, id, label, value, x, y, width, onInput, options = {}) {
  const r = ui.input(id, label, value, x, y, width, onInput, options);
  if (r) Object.assign(r, { tooltip: options.tooltip, submit: options.submit });
  return r;
}
export function renderApplication(ctx, win, ui, r) {
  if (isCreative(win.app)) return renderCreative(ctx, win, ui, r);
  if (win.app === "playroom") return renderPlayroom(ctx, win, ui, r);
  if (win.app === "photobooth") return renderPhoto(ctx, win, ui, r);
  if (win.app === "files") return files(ctx, win, ui, r);
  if (win.app === "code") return code(ctx, win, ui, r);
  if (win.app === "terminal") return terminal(ctx, win, ui, r);
  if (win.app === "settings") return settings(ctx, win, ui, r);
  if (win.app === "effects") return effect(ctx, win, ui, r);
  if (win.app === "draw") return drawing(ctx, win, ui, r);
  if (win.app === "program") return program(ctx, win, ui, r);
  return renderUtility(ctx, win, ui, r);
}

function files(ctx, win, ui, r) {
  const d = win.data; if (ctx.fs.stat(d.path)?.type !== "dir") d.path = ctx.fs.stat("/Home")?.type === "dir" ? "/Home" : "/";
  ui.text(r.x, r.y, d.path, undefined, undefined, r.width);
  const tools = flow(ui, win, { ...r, y: r.y + 2 });
  const selected = () => d.selected && ctx.fs.stat(d.selected);
  tools.button("up", "Up", () => { d.path = parentPath(d.path); d.selected = null; d.scroll = 0; ctx.changed(); }, { disabled: d.path === "/", tooltip: "Go to the parent folder." });
  tools.button("open", "Open", () => ctx.openPath(d.selected), { disabled: !selected(), tooltip: "Open the selected folder, code file or drawing." });
  tools.button("new", "New", () => ctx.menu([
    { label: "Folder", action: () => ctx.prompt("New folder", "Name", "Untitled", async name => { await ctx.fs.mkdir(normalizePath(name, d.path)); }) },
    { label: "JavaScript file", action: () => ctx.prompt("New file", "Name", "untitled.js", async name => { const p = normalizePath(name, d.path); if (ctx.fs.stat(p)) throw new Error("Already exists: " + p); await ctx.fs.write(p, "console.log(\"Hello\");\n"); ctx.openPath(p); }) },
    { label: "Text file", action: () => ctx.prompt("New file", "Name", "untitled.txt", async name => { const p = normalizePath(name, d.path); if (ctx.fs.stat(p)) throw new Error("Already exists: " + p); await ctx.fs.write(p, ""); ctx.openPath(p); }) },
  ]), { tooltip: "Create a virtual folder, JavaScript file or text file." });
  tools.button("rename", "Rename", () => ctx.prompt("Rename", "Name", fileName(d.selected), async name => { const next = normalizePath(name, parentPath(d.selected)); await ctx.movePath(d.selected, next); d.selected = next; }), { disabled: !selected() });
  tools.button("move", "Move", () => ctx.prompt("Move", "Destination path", d.selected, async next => { const p = normalizePath(next, d.path); await ctx.movePath(d.selected, p); d.selected = p; }), { disabled: !selected(), tooltip: "Move or rename the selected entry by its virtual path." });
  tools.button("delete", "Delete", () => ctx.confirm("Delete " + fileName(d.selected) + "?", "This removes the selected virtual file or folder.", async () => { await ctx.fs.remove(d.selected, true); d.selected = null; }), { disabled: !selected() });
  tools.button("import", "Import", () => ctx.importFiles(d.path), { tooltip: "Choose local text files to copy into this virtual folder." });
  tools.button("export", "Export", () => ctx.download(fileName(d.selected), ctx.fs.read(d.selected)), { disabled: selected()?.type !== "file" });
  const y = tools.bottom, h = Math.max(1, r.y + r.height - y - 1);
  const list = ctx.fs.list(d.path); d.scroll = Math.max(0, Math.min(d.scroll ?? 0, Math.max(0, list.length - h)));
  ui.text(r.x, y - 1, "─".repeat(r.width));
  for (let i = 0; i < h; i++) {
    const e = list[i + d.scroll]; if (!e) continue;
    ui.button(`${win.id}-file-${i + d.scroll}`, (e.type === "dir" ? "+ " : "  ") + e.name + (e.type === "dir" ? "/" : ""), r.x, y + i, r.width,
      () => { d.selected = e.path; ctx.changed(); }, { bare: true, active: d.selected === e.path, tooltip: e.type === "dir" ? "Double-click or press Enter to open this folder." : "Double-click or press Enter to open this file.", open: () => { if (e.type === "dir") { d.path = e.path; d.selected = null; d.scroll = 0; ctx.changed(); } else ctx.openPath(e.path); } });
  }
  if (!list.length) ui.text(r.x + 1, y + 1, "Empty folder.", undefined, undefined, r.width - 2);
  ui.text(r.x, r.y + r.height - 1, `${list.length} items${d.scroll ? "  (scroll)" : ""}`, undefined, undefined, r.width);
}
function code(ctx, win, ui, r) {
  const d = win.data;
  ui.text(r.x, r.y, (d.dirty ? "* " : "") + d.path, undefined, undefined, r.width);
  const tools = flow(ui, win, { ...r, y: r.y + 1 });
  tools.button("save", "Save", () => ctx.saveCode(win), { tooltip: "Save this file to the virtual disk. Ctrl/Command+S." });
  tools.button("save-as", "Save as", () => ctx.saveCodeAs(win));
  tools.button("run", "Run", () => ctx.runCode(win), { disabled: !d.path.endsWith(".js"), tooltip: "Save and execute this JavaScript program. Ctrl/Command+Enter." });
  tools.button("stop", "Stop", () => ctx.jobs.kill(d.jobId), { disabled: !ctx.jobs.jobs.some(j => j.id === d.jobId && j.status === "running"), tooltip: "Stop this program, its timers and event handlers." });
  const outputHeight = Math.min(4, Math.max(2, Math.floor(r.height / 5)));
  const y = tools.bottom, height = Math.max(1, r.y + r.height - outputHeight - 1 - y);
  const edit = field(ui, `${win.id}-source`, "Source code", d.text, r.x, y, r.width, value => { if (value.length > 128_000) throw new Error("Code files are limited to 128 KB."); d.text = value; d.dirty = true; ctx.changed(); }, { multiline: true, height, tooltip: "Edit JavaScript. Tab inserts two spaces. Ctrl/Command+S saves; Ctrl/Command+Enter runs." });
  if (edit) edit.code = true;
  const outY = y + height;
  ui.text(r.x, outY, "─".repeat(r.width));
  const job = ctx.jobs.jobs.find(j => j.id === d.jobId);
  const output = d.output ?? [];
  ui.text(r.x, outY + 1, job ? `Job ${job.id}: ${job.status}` : "Output", undefined, undefined, r.width);
  output.slice(-Math.max(0, outputHeight - 1)).forEach((line, i) => ui.text(r.x, outY + 2 + i, line, undefined, undefined, r.width));
}
function terminal(ctx, win, ui, r) {
  const d = win.data, shell = d.shell;
  const tools = flow(ui, win, r);
  tools.button("clear", "Clear", () => { shell.output = []; d.scroll = 0; ctx.changed(); });
  tools.button("stop", "Stop", () => ctx.stopFor(win), { tooltip: "Interrupt this terminal's running programs. Ctrl+C." });
  tools.button("help", "Help", () => ctx.execute(win, "help"));
  const y = tools.bottom, h = Math.max(1, r.y + r.height - y);
  const output = shell.output.flatMap(line => { const result = []; for (let x = 0; x < Math.max(1, line.length); x += r.width) result.push(line.slice(x, x + r.width)); return result; });
  const prompt = shell.cwd + " $ ", command = d.command ?? "", text = prompt + command;
  const inputLines = Math.floor(text.length / r.width) + 1, visibleInput = Math.min(h, inputLines), outputHeight = h - visibleInput;
  d.scroll = Math.max(0, Math.min(d.scroll ?? 0, Math.max(0, output.length - outputHeight)));
  const start = Math.max(0, output.length - outputHeight - d.scroll), lines = output.slice(start, start + outputHeight);
  ui.fill(r.x, y, r.width, h, " ", ctx.theme.foreground, ctx.theme.background);
  ui.region(win.id + "-terminal", "Terminal output and prompt", r.x, y, r.width, h, () => ctx.focusInput(win.id + "-command"), { cursor: "text" });
  lines.forEach((s, i) => ui.text(r.x, y + i, s, ctx.theme.foreground, ctx.theme.background, r.width));
  const inputY = y + lines.length, firstLine = Math.max(0, inputLines - visibleInput);
  for (let line = 0; line < visibleInput; line++) {
    const at = (line + firstLine) * r.width, value = text.slice(at, at + r.width);
    ui.text(r.x, inputY + line, value, ctx.theme.foreground, ctx.theme.background, r.width);
    if (ui.edit?.id === win.id + "-command") for (let x = 0; x < r.width; x++) {
      const index = at + x - prompt.length;
      if (index >= ui.edit.start && index < ui.edit.end || ui.edit.start === ui.edit.end && index === ui.edit.start)
        ui.text(r.x + x, inputY + line, text[at + x] ?? " ", ctx.theme.panel, ctx.theme.selected);
    }
  }
  const input = ui.region(win.id + "-command", "Terminal command", r.x, inputY, r.width, visibleInput, null, {
    input: true, inline: true, firstLine, prompt, value: command, terminal: win,
    onInput: value => { if (value.length > 4096 || /[\r\n]/.test(value)) throw Error("Enter one command, up to 4096 characters."); d.command = value; d.historyIndex = shell.history.length; ctx.changed(); },
    submit: () => ctx.execute(win), tooltip: "Type at the prompt. Enter runs, arrows recall history, Tab completes, Ctrl+C interrupts.",
  });
}
function settings(ctx, win, ui, r) {
  const d = win.data; d.scroll = Math.max(0, Math.min(d.scroll ?? 0, Math.max(0, 29 - r.height)));
  const original = ui.clip; ui.clip = { ...r }; let y = r.y - d.scroll;
  const label = s => ui.text(r.x, y++, s, undefined, undefined, r.width);
  const button = (id, text, action, tooltip) => { ui.button(`${win.id}-${id}`, text, r.x, y++, r.width, action, { tooltip }); y++; };
  label("Appearance"); y++;
  button("theme", ctx.theme.name, () => ctx.menu(Object.entries(themes).map(([id, t]) => ({ label: t.name, checked: ctx.settings.theme === id, action: () => ctx.setSetting("theme", id) }))), "Choose an existing terminal palette.");
  button("size", `Character size: ${ctx.settings.characterSize}px`, () => ctx.menu([10, 12, 14, 16, 18, 20, 24].map(n => ({ label: n + " px", checked: ctx.settings.characterSize === n, action: () => ctx.setSetting("characterSize", n) }))), "Actual character size changes cell count and reflows windows.");
  button("weight", `Weight: ${fontWeights[ctx.settings.fontWeight]}`, () => ctx.menu(Object.entries(fontWeights).map(([n, name]) => ({ label: `${name} (${n})`, checked: ctx.settings.fontWeight === Number(n), action: () => ctx.setSetting("fontWeight", Number(n)) }))));
  button("display-effects", "Display effects", () => ctx.menu(ctx.displayMenu()), "LED dots, scan lines, fisheye and vignette. All controls remain characters.");
  button("motion", `Animation: ${ctx.settings.motion ? "On" : "Off"}`, () => ctx.setSetting("motion", !ctx.settings.motion), "System Reduce Motion is also respected.");
  button("minimize-style", `Minimize: ${ctx.settings.minimize}`, () => ctx.menu(["genie", "scale"].map(style => ({ label: style, checked: ctx.settings.minimize === style, action: () => ctx.setSetting("minimize", style) }))));
  label("Screensaver"); y++;
  button("idle-enabled", ctx.settings.idleEnabled ? "Idle timer: On" : "Idle timer: Off", () => ctx.setSetting("idleEnabled", !ctx.settings.idleEnabled), "Off keeps the desktop awake.");
  label("Dim after (seconds)"); field(ui, `${win.id}-idle-delay`, "Dim after seconds", d.idleSeconds ?? String(ctx.settings.idleSeconds), r.x, y++, r.width, v => { d.idleSeconds = v; ctx.changed(); });
  label("Countdown (seconds)"); field(ui, `${win.id}-countdown`, "Countdown seconds", d.countdownSeconds ?? String(ctx.settings.countdownSeconds), r.x, y++, r.width, v => { d.countdownSeconds = v; ctx.changed(); }); y++;
  button("apply-idle", "Apply timing", () => ctx.applyIdle(win), "Dim after the idle delay, then start after the countdown.");
  button("start-saver", "Start screensaver", () => ctx.startSaver());
  button("fullscreen", document.fullscreenElement ? "Exit fullscreen" : "Fullscreen", () => ctx.fullscreen(), "Alt/Option+Enter toggles fullscreen.");
  ui.clip = original;
}
function effect(ctx, win, ui, r) {
  const d = win.data, tools = flow(ui, win, r);
  const choice = effects.find(e => e.id === d.effect) ?? effects[0];
  tools.button("effect", choice.name, () => ctx.menu(effects.map(e => ({ label: e.name, checked: e.id === d.effect, action: () => { d.effect = e.id; d.epoch = ctx.time; ctx.changed(); } }))), { tooltip: "Choose any of the 17 dynamic effects." });
  tools.button("pause", d.paused ? "Play" : "Pause", () => { d.paused = !d.paused; if (d.paused) d.frozen = ctx.time - d.epoch; else d.epoch = ctx.time - (d.frozen ?? 0); ctx.changed(); });
  const y = tools.bottom, height = r.y + r.height - y;
  d.canvas = { x: r.x, y, width: r.width, height };
  ctx.paintEffect(ui.buffer, d.canvas, choice.id, d.paused ? d.frozen ?? 0 : ctx.time - d.epoch, d.camera);
  ui.region(`${win.id}-canvas`, "Effect viewport", r.x, y, r.width, height, () => {}, { viewport: win, cursor: "grab", tooltip: "Wheel pans; Ctrl/Command+wheel or pinch zooms. Space+drag or middle-drag pans. +/- zoom; Home centers." });
}
function drawing(ctx, win, ui, r) {
  const d = win.data, tools = flow(ui, win, r);
  for (const [id, label] of [["brush", "B"], ["erase", "E"], ["stamp", "S"], ["text", "T"], ["pan", "Pan"]]) tools.button("tool-" + id, label, () => { d.tool = id; ctx.changed(); }, { active: d.tool === id, tooltip: ({ brush: "Draw with the brush character.", erase: "Erase cells.", stamp: "Place the selected sprite.", text: "Click a cell and type text.", pan: "Drag to pan this document." })[id] });
  tools.button("save", "Save", () => ctx.saveDrawing(win));
  tools.button("undo", "Undo", () => ctx.undoDrawing(win), { disabled: !d.undo?.length });
  tools.button("layers", "Layers", () => ctx.menu(ctx.drawingMenu(win)), { tooltip: "Add, select, hide, clear or delete drawing layers." });
  tools.button("clear", "Clear", () => { ctx.rememberDrawing(win); d.cells.clear(); ctx.changed(); });
  let y = tools.bottom;
  field(ui, `${win.id}-brush`, "Brush character", d.brush, r.x, y, Math.min(7, r.width), v => { const c = [...v][0] ?? "#"; if (!/^[\x20-\x7e]$/.test(c)) throw new Error("Use a printable ASCII brush character."); d.brush = c; ctx.changed(); }, { tooltip: "The first character becomes the drawing brush." });
  if (r.width > 25) ui.button(`${win.id}-sprite`, sprites.find(s => s.id === d.sprite)?.name ?? "Sprite", r.x + 8, y, r.width - 8, () => ctx.menu(sprites.map(s => ({ label: s.name, action: () => { d.sprite = s.id; d.tool = "stamp"; ctx.changed(); } }))), { tooltip: "Choose a multi-cell sprite to stamp." });
  else ui.button(`${win.id}-sprite`, "Sprites", r.x + 8, y, r.width - 8, () => ctx.menu(sprites.map(s => ({ label: s.name, action: () => { d.sprite = s.id; d.tool = "stamp"; ctx.changed(); } }))));
  y += 2;
  const canvas = { x: r.x, y, width: r.width, height: Math.max(1, r.y + r.height - y - 1) }; d.canvas = canvas;
  for (let sy = 0; sy < canvas.height; sy++) for (let sx = 0; sx < canvas.width; sx++) {
    const x = Math.floor(d.camera.x + sx / d.camera.zoom), cy = Math.floor(d.camera.y + sy / d.camera.zoom);
    let cell;
    for (const layer of d.layers) if (layer.visible) { const c = layer.cells.get(x + "," + cy); if (c) cell = { ...cell, ...c }; }
    ui.buffer.set(canvas.x + sx, canvas.y + sy, cell?.c ?? " ", cell?.color ?? ctx.theme.foreground, cell?.backgroundColor ?? ctx.theme.background);
  }
  ui.region(`${win.id}-canvas`, "Drawing", canvas.x, canvas.y, canvas.width, canvas.height, null, { drawing: win, viewport: win, cursor: d.tool === "erase" ? "eraser" : d.tool === "pan" ? "grab" : d.tool === "text" ? "text" : d.tool === "stamp" ? "crosshair" : "pencil", tooltip: "Wheel pans; Ctrl/Command+wheel or pinch zooms. Space+drag or middle-drag pans. +/- zoom; Home centers." });
  ui.text(r.x, r.y + r.height - 1, `${Math.round(d.camera.zoom * 100)}%  ${d.activeLayer}`, undefined, undefined, r.width);
}
function program(ctx, win, ui, r) {
  ui.fill(r.x, r.y, r.width, r.height, " ", ctx.theme.foreground, ctx.theme.background);
  for (const layer of win.data.layers.values()) for (const [key, cell] of layer) {
    const [x, y] = key.split(",").map(Number);
    if (x < 0 || y < 0 || x >= r.width || y >= r.height) continue;
    const old = ui.buffer.get(r.x + x, r.y + y);
    ui.buffer.set(r.x + x, r.y + y, cell.c ?? old.c, cell.color ?? old.color, cell.backgroundColor ?? old.backgroundColor);
  }
  ui.region(`${win.id}-program`, "Program surface", r.x, r.y, r.width, r.height, null, { program: win, tooltip: "This window is drawn by a JavaScript program." });
}
