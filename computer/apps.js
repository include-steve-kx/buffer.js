import { effects } from "../src/effects.js";
import { themes } from "../src/themes.js";
import { fontWeights } from "../src/terminal.js";
import { fonts, fontById } from "../src/fonts.js";
import { parentPath, fileName, normalizePath } from "./filesystem.js";
import { appIcons } from "./icons.js";
import { iconText } from "./icon-raster.js";
import { renderUtility } from "./utility-apps.js";
import { creativeApps, bonusApps, isCreative } from "./creative/catalog.js";
import { renderCreative, renderPlayroom } from "./creative/apps.js";
import { renderPhoto } from "./photo-booth.js";
import { renderDrawing } from "./drawing-ui.js";
import { scrollPane } from "../playground/scrollbars.js";

export const applications = [
  { id: "files", name: "Files" },
  { id: "code", name: "Code" },
  { id: "terminal", name: "Terminal" },
  { id: "draw", name: "Draw" },
  { id: "effects", name: "Effects" },
  { id: "settings", name: "Settings" },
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
].map(app => ({ ...app, art: iconText(appIcons[app.id]), description: app.description ?? ({ files: "Browse and manage virtual files.", code: "Edit, save and run JavaScript.", terminal: "Run browser-only commands and programs.", draw: "Draw characters and stamp sprites on layers.", effects: `Play ${effects.length} text and software 3D effects.`, settings: "Theme, typography, animation and screensaver settings." })[app.id] }));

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
  const minimum = width => {
    if (win.app === "files") {
      let x = 0, height = 2;
      for (const label of ["Up", "Open", "New", "Rename", "Move", "Delete", "Import", "Export"]) {
        const w = Math.min(width, label.length + 4); if (x + w > width) { x = 0; height += 2; } x += w + 1;
      }
      return height + 7;
    }
    return ({ code: 14, notebook: 12, graph: 10, photobooth: 18, playroom: 14, launcher: 10 })[win.app] ?? (isCreative(win.app) ? 16 : 0);
  };
  if (r.height < minimum(r.width)) return scrollPane(ui, win.id + "-chrome-scroll", win.title + " controls", r, { primary: true, horizontal: false,
    measure: width => ({ width, height: minimum(width) }), get: () => win.uiScroll ?? 0, set: (axis, value) => win.uiScroll = value,
  }, (view, offset) => renderAppBody(ctx, win, ui, { ...view, y: view.y - offset.y, height: minimum(view.width) }));
  win.uiScroll = 0;
  return renderAppBody(ctx, win, ui, r);
}
function renderAppBody(ctx, win, ui, r) {
  if (isCreative(win.app)) return renderCreative(ctx, win, ui, r);
  if (win.app === "playroom") return renderPlayroom(ctx, win, ui, r);
  if (win.app === "photobooth") return renderPhoto(ctx, win, ui, r);
  if (win.app === "files") return files(ctx, win, ui, r);
  if (win.app === "code") return code(ctx, win, ui, r);
  if (win.app === "terminal") return terminal(ctx, win, ui, r);
  if (win.app === "settings") return settings(ctx, win, ui, r);
  if (win.app === "effects") return effect(ctx, win, ui, r);
  if (win.app === "draw") return renderDrawing(ctx, win, ui, r);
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
  const list = ctx.fs.list(d.path), labels = list.map(e => (e.type === "dir" ? "+ " : "  ") + e.name + (e.type === "dir" ? "/" : ""));
  ui.text(r.x, y - 1, "─".repeat(r.width));
  scrollPane(ui, win.id + "-files-scroll", "Files", { x: r.x, y, width: r.width, height: h }, {
    primary: true, measure: () => ({ width: Math.max(0, ...labels.map(l => l.length)), height: list.length }),
    get: axis => axis === "x" ? d.scrollX ?? 0 : d.scroll ?? 0, set: (axis, value) => { if (axis === "x") d.scrollX = value; else d.scroll = value; },
  }, (view, offset) => {
  for (let i = 0; i < view.height; i++) {
    const e = list[i + offset.y]; if (!e) continue;
    ui.button(`${win.id}-file-${i + offset.y}`, labels[i + offset.y], view.x, view.y + i, view.width,
      () => { d.selected = e.path; ctx.changed(); }, { bare: true, textOffset: d.scrollX ?? 0, active: d.selected === e.path, tooltip: e.type === "dir" ? "Double-click or press Enter to open this folder." : "Double-click or press Enter to open this file.", open: () => { if (e.type === "dir") { d.path = e.path; d.selected = null; d.scroll = 0; ctx.changed(); } else ctx.openPath(e.path); } });
  }
  });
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
  const outputHeight = Math.min(5, Math.max(4, Math.floor(r.height / 5)));
  const y = tools.bottom, height = Math.max(1, r.y + r.height - outputHeight - 1 - y);
  const edit = field(ui, `${win.id}-source`, "Source code", d.text, r.x, y, r.width, value => { if (value.length > 128_000) throw new Error("Code files are limited to 128 KB."); d.text = value; d.dirty = true; ctx.changed(); }, { multiline: true, height, tooltip: "Edit JavaScript. Tab inserts two spaces. Ctrl/Command+S saves; Ctrl/Command+Enter runs." });
  if (edit) edit.code = true;
  const outY = y + height;
  ui.text(r.x, outY, "─".repeat(r.width));
  const job = ctx.jobs.jobs.find(j => j.id === d.jobId);
  const output = d.output ?? [];
  ui.text(r.x, outY + 1, job ? `Job ${job.id}: ${job.status}` : "Output", undefined, undefined, r.width);
  let maximum = 0;
  scrollPane(ui, win.id + "-output-scroll", "Program output", { x: r.x, y: outY + 2, width: r.width, height: Math.max(1, r.y + r.height - outY - 2) }, {
    measure: (width, height) => { maximum = Math.max(0, output.length - height); return { width: Math.max(0, ...output.map(line => line.length)), height: output.length }; },
    get: axis => axis === "x" ? win.outputScrollX ?? 0 : win.outputFollow === false ? win.outputScrollY ?? 0 : maximum,
    set: (axis, value) => { if (axis === "x") win.outputScrollX = value; else { win.outputScrollY = value; win.outputFollow = value === maximum; } },
  }, (view, offset) => output.slice(offset.y, offset.y + view.height).forEach((line, i) => ui.text(view.x, view.y + i, line.slice(offset.x), undefined, undefined, view.width)));
}
function terminal(ctx, win, ui, r) {
  const d = win.data, shell = d.shell, tools = flow(ui, win, r);
  tools.button("clear", "Clear", () => { shell.output = []; d.scroll = 0; ctx.changed(); });
  tools.button("stop", "Stop", () => ctx.stopFor(win), { tooltip: "Interrupt this terminal's running programs. Ctrl+C." });
  tools.button("help", "Help", () => ctx.execute(win, "help"));
  const y = tools.bottom, prompt = shell.cwd + " $ ", command = d.command ?? "", text = prompt + command;
  let rows = [], inputLines = 1, visibleInput = 1, outputHeight = 0, maximum = 0;
  const measure = (width, height) => {
    width = Math.max(1, width); rows = [];
    shell.output.forEach((line, index) => {
      for (let x = 0; x < Math.max(1, line.length); x += width) rows.push({ text: line.slice(x, x + width), entry: shell.outputBase + index, offset: x, width });
    });
    inputLines = Math.floor(text.length / width) + 1; visibleInput = Math.min(Math.max(1, height - (rows.length ? 1 : 0)), inputLines); outputHeight = height - visibleInput;
    maximum = Math.max(0, rows.length - outputHeight); return { width, height: rows.length + visibleInput };
  };
  const top = () => {
    if (!d.scroll) return maximum;
    const anchor = win.terminalAnchor;
    if (anchor?.epoch === shell.outputEpoch && anchor.tail === d.scroll && anchor.head) {
      const index = rows.findIndex(row => row.entry === anchor.head.entry && row.offset <= anchor.head.offset && row.offset + row.width > anchor.head.offset);
      if (index >= 0) return Math.min(maximum, index);
      if (anchor.head.entry < shell.outputBase) return 0;
    }
    return Math.max(0, Math.min(maximum, maximum - d.scroll));
  };
  const remember = value => { d.scroll = maximum - value; win.terminalAnchor = { head: rows[value], tail: d.scroll, epoch: shell.outputEpoch }; };
  scrollPane(ui, win.id + "-terminal-scroll", "Terminal transcript", { x: r.x, y, width: r.width, height: Math.max(1, r.y + r.height - y) }, {
    primary: true, horizontal: false, measure, get: top, set: (axis, value) => remember(value),
  }, (view, offset) => {
    remember(offset.y);
    const lines = rows.slice(offset.y, offset.y + outputHeight), inputY = view.y + lines.length, caret = ui.edit?.id === win.id + "-command" ? (ui.edit.active ?? ui.edit.start) + prompt.length : text.length, firstLine = Math.max(0, Math.min(inputLines - visibleInput, Math.floor(caret / view.width) - visibleInput + 1));
    ui.fill(view.x, view.y, view.width, view.height, " ", ctx.theme.foreground, ctx.theme.background);
    ui.region(win.id + "-terminal", "Terminal output and prompt", view.x, view.y, view.width, view.height, () => ctx.focusInput(win.id + "-command"), { cursor: "text" });
    lines.forEach((line, i) => ui.text(view.x, view.y + i, line.text, ctx.theme.foreground, ctx.theme.background, view.width));
    for (let line = 0; line < visibleInput; line++) {
      const at = (line + firstLine) * view.width, value = text.slice(at, at + view.width);
      ui.text(view.x, inputY + line, value, ctx.theme.foreground, ctx.theme.background, view.width);
      if (ui.edit?.id === win.id + "-command") for (let x = 0; x < view.width; x++) {
        const index = at + x - prompt.length;
        if (index >= ui.edit.start && index < ui.edit.end || ui.edit.start === ui.edit.end && index === ui.edit.start)
          ui.text(view.x + x, inputY + line, text[at + x] ?? " ", ctx.theme.panel, ctx.theme.selected);
      }
    }
    ui.region(win.id + "-command", "Terminal command", view.x, inputY, view.width, visibleInput, null, {
      input: true, inline: true, firstLine, prompt, value: command, terminal: win,
      onInput: value => { if (value.length > 4096 || /[\r\n]/.test(value)) throw Error("Enter one command, up to 4096 characters."); d.command = value; d.historyIndex = shell.history.length; d.scroll = 0; ctx.changed(); },
      submit: () => ctx.execute(win),
    });
  });
}
function settings(ctx, win, ui, r) {
  const height = 49 + (ctx.account.hasPassword ? 2 : 0);
  return scrollPane(ui, win.id + "-settings-scroll", "Settings", r, { primary: true, horizontal: false,
    measure: width => ({ width, height }), get: () => win.data.scroll ?? 0, set: (axis, value) => win.data.scroll = value,
  }, (view, offset) => settingsBody(ctx, win, ui, { ...view, y: view.y - offset.y, height: Math.max(view.height, height) }));
}
function settingsBody(ctx, win, ui, r) {
  const d = win.data;
  let y = r.y;
  const label = s => ui.text(r.x, y++, s, undefined, undefined, r.width);
  const button = (id, text, action, tooltip) => { ui.button(`${win.id}-${id}`, text, r.x, y++, r.width, action, { tooltip }); y++; };
  label("Appearance");
  ui.button(`${win.id}-account-jump`, "Account", r.x + r.width - 11, r.y, 11, () => { d.scroll = 32; ctx.changed(); }, { tooltip: "Jump to username and password settings." }); y++;
  button("theme", ctx.theme.name, () => ctx.menu(Object.entries(themes).map(([id, t]) => ({ label: t.name, checked: ctx.settings.theme === id, action: () => ctx.setSetting("theme", id) }))), "Choose an existing terminal palette.");
  button("font", `Font: ${fontById(ctx.settings.font).name}`, () => ctx.menu(fonts.map(font => ({ label: font.name, checked: ctx.settings.font === font.id, tooltip: font.note, action: () => ctx.setSetting("font", font.id) }))), "Change the stage font. Cell count and window layout update together.");
  button("size", `Character size: ${ctx.settings.characterSize}px`, () => ctx.menu([10, 12, 14, 16, 18, 20, 24].map(n => ({ label: n + " px", checked: ctx.settings.characterSize === n, action: () => ctx.setSetting("characterSize", n) }))), "Actual character size changes cell count and reflows windows.");
  button("weight", `Weight: ${fontWeights[ctx.settings.fontWeight]}`, () => ctx.menu(fontById(ctx.settings.font).weights.map(n => ({ label: `${fontWeights[n]} (${n})`, checked: ctx.settings.fontWeight === n, action: () => ctx.setSetting("fontWeight", n) }))), fontById(ctx.settings.font).note);
  label(ctx.screen.typographyStatus);
  button("display-effects", "Display effects", () => ctx.menu(ctx.displayMenu()), "Bloom, RGB bulbs, scan lines, fisheye and vignette. All controls remain characters.");
  button("motion", `Animation: ${ctx.settings.motion ? "On" : "Off"}`, () => ctx.setSetting("motion", !ctx.settings.motion), "System Reduce Motion is also respected.");
  button("minimize-style", `Minimize: ${ctx.settings.minimize}`, () => ctx.menu(["genie", "scale"].map(style => ({ label: style, checked: ctx.settings.minimize === style, action: () => ctx.setSetting("minimize", style) }))));
  label("Screensaver"); y++;
  button("idle-enabled", ctx.settings.idleEnabled ? "Idle timer: On" : "Idle timer: Off", () => ctx.setSetting("idleEnabled", !ctx.settings.idleEnabled), "Off keeps the desktop awake.");
  label("Dim after (seconds)"); field(ui, `${win.id}-idle-delay`, "Dim after seconds", d.idleSeconds ?? String(ctx.settings.idleSeconds), r.x, y++, r.width, v => { d.idleSeconds = v; ctx.changed(); });
  label("Countdown (seconds)"); field(ui, `${win.id}-countdown`, "Countdown seconds", d.countdownSeconds ?? String(ctx.settings.countdownSeconds), r.x, y++, r.width, v => { d.countdownSeconds = v; ctx.changed(); }); y++;
  button("apply-idle", "Apply timing", () => ctx.applyIdle(win), "Dim after the idle delay, then start after the countdown.");
  button("start-saver", "Start screensaver", () => ctx.startSaver());
  button("fullscreen", document.fullscreenElement ? "Exit fullscreen" : "Fullscreen", () => ctx.fullscreen(), "Alt/Option+Enter toggles fullscreen.");
  const draft = ctx.accountDraft(win), busy = draft.busy || ctx.account.pending;
  label("Account"); y++;
  const accountField = (id, name, key, password = false) => {
    label(name);
    const onInput = value => { draft[key] = value; draft.error = ""; ctx.changed(); };
    const options = { maxLength: password ? 128 : 32, disabled: busy, submit: () => ctx.saveAccount(win) };
    let region;
    if (password) {
      const parts = ui.passwordInput(`${win.id}-account-${id}`, name, draft[key], r.x, y++, r.width, onInput, { ...options, revealed: !!draft.revealed[key], onToggle: () => { draft.revealed[key] = !draft.revealed[key]; ctx.changed(); } });
      region = parts.input; if (region) region.submit = options.submit; if (parts.toggle) parts.toggle.account = true;
    } else region = field(ui, `${win.id}-account-${id}`, name, draft[key], r.x, y++, r.width, onInput, options);
    if (region) region.account = true;
  };
  accountField("username", "Username", "username");
  label(ctx.account.hasPassword ? "Password: set" : "Password: none");
  if (ctx.account.hasPassword) accountField("current", "Current password", "currentPassword", true);
  accountField("password", "New password", "password", true);
  accountField("confirmation", "Confirm new password", "confirmation", true);
  y++;
  ui.button(`${win.id}-account-save`, busy ? "Saving…" : "Save account", r.x, y, r.width, () => ctx.saveAccount(win), { disabled: busy, tooltip: "Save the username and optional password for Computer and Playroom." }); y += 2;
  ui.button(`${win.id}-account-remove`, "Remove password", r.x, y, r.width, () => ctx.saveAccount(win, true), { disabled: busy || !ctx.account.hasPassword, tooltip: "Enter the current password above, then remove it." }); y += 2;
  ui.wrap(r.x, y, draft.error, r.width, 3);
}
function effect(ctx, win, ui, r) {
  const d = win.data, tools = flow(ui, win, r);
  const choice = effects.find(e => e.id === d.effect) ?? effects[0];
  tools.button("effect", choice.name, () => ctx.menu(effects.map(e => ({ label: e.name, checked: e.id === d.effect, action: () => { d.effect = e.id; d.epoch = ctx.time; ctx.changed(); } }))), { tooltip: `Choose any of the ${effects.length} dynamic effects.` });
  tools.button("pause", d.paused ? "Play" : "Pause", () => { d.paused = !d.paused; if (d.paused) d.frozen = ctx.time - d.epoch; else d.epoch = ctx.time - (d.frozen ?? 0); ctx.changed(); });
  tools.button("screensaver", "Screensaver", () => ctx.startSaver(d.effect), { tooltip: "Preview this effect fullscreen. Move or press a key to return." });
  const y = tools.bottom, height = r.y + r.height - y;
  d.canvas = { x: r.x, y, width: r.width, height };
  ctx.paintEffect(ui.buffer, d.canvas, choice.id, d.paused ? d.frozen ?? 0 : ctx.time - d.epoch, d.camera);
  ui.region(`${win.id}-canvas`, "Effect viewport", r.x, y, r.width, height, () => {}, { viewport: win, cursor: "grab" });
}
function program(ctx, win, ui, r) {
  ui.fill(r.x, r.y, r.width, r.height, " ", ctx.theme.foreground, ctx.theme.background);
  for (const layer of win.data.layers.values()) for (const [key, cell] of layer) {
    const [x, y] = key.split(",").map(Number);
    if (x < 0 || y < 0 || x >= r.width || y >= r.height) continue;
    const old = ui.buffer.get(r.x + x, r.y + y);
    ui.buffer.set(r.x + x, r.y + y, cell.c ?? old.c, cell.color ?? old.color, cell.backgroundColor ?? old.backgroundColor);
  }
  ui.region(`${win.id}-program`, "Program surface", r.x, r.y, r.width, r.height, null, { program: win });
}
