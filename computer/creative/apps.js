import { scrollPane } from "../../playground/scrollbars.js";
import { wrapHelp } from "../../src/help.js";
import { iconText } from "../icon-raster.js";
import { creativeById, allCreativeApps, creativeCategories } from "./catalog.js";
import { createCreative, creativeSnapshot, projectDocument, clone, parseProject, key, clamp } from "./models.js";
import { runtime, stepCreative, creativePointer, creativeKey } from "./simulation.js";
import { CreativeAudio } from "./audio.js";
import { appView, captureView } from "./view.js";
import { drawingApp } from "./drawing-apps.js";
import { soundApp } from "./sound-apps.js";
import { systemApp } from "./system-apps.js";
import { wordApp } from "./word-apps.js";
import { worldApp } from "./world-apps.js";
import { normalizePath, fileName } from "../filesystem.js";

const soundApps = ["orchestra", "constellation", "postcards", "pads", "wires"];
export class CreativeHost {
  constructor(services) { this.s = services; this.audio = new CreativeAudio(services.changed); }
  runtime = runtime;
  help(id) { return creativeById[id]?.help ?? ""; }
  snapshot(id, data) { return creativeSnapshot(data); }
  entries(win) { const path = this.s.fs.stat(win.data.folder)?.type === "dir" ? win.data.folder : "/"; const entries = this.s.fs.list(path); win.data.page = clamp(Math.floor(win.data.page ?? 0), 0, Math.max(0, Math.ceil(entries.length / 16) - 1)); return entries.slice(win.data.page * 16, win.data.page * 16 + 16); }
  edges(win) {
    const r = win.data.canvas; if (!r) return [];
    const result = this.s.manager.windows.filter(w => w !== win && !w.minimized).map(w => ({ x: (w.bounds.x - win.bounds.x - r.x) / r.width, y: (w.bounds.y - win.bounds.y - r.y) / r.height, width: w.bounds.width / r.width })).filter(e => e.y > 0.05 && e.y < 0.9 && e.x < 1 && e.x + e.width > 0);
    return result.length ? result : [{ x: 0.08, y: 0.82, width: 0.84 }];
  }
  needsAnimation(win) { const d = win.data; return !d.paused || win.app === "pads" && (d.recording || d.flash > d.clock); }
  tick(win, dt) { return stepCreative(win.app, win.data, dt, { edges: this.edges(win), sound: midi => this.audio.note(win.id, midi) }); }
  async toggle(win) {
    const d = win.data;
    if (!d.paused) { d.paused = true; this.audio.silence(win.id); }
    else { if (soundApps.includes(win.app)) await this.audio.unlock(win.id); d.paused = false; runtime(d).beat = -1; }
    this.s.changed(); this.s.persist();
  }
  pointer(win, phase, point) {
    if (win.app === "pads" && phase === "down") return this.audio.unlock(win.id).then(() => { creativePointer(win.app, win.data, phase, point, { sound: midi => this.audio.note(win.id, midi) }); this.s.changed(); });
    return creativePointer(win.app, win.data, phase, point, { entries: win.app === "treasure" ? this.entries(win) : [], sound: midi => this.audio.note(win.id, midi) });
  }
  key(win, code) {
    if (win.app === "pads" && code.length === 1 && "asdfghjkqwertyui".includes(code.toLowerCase())) { this.audio.unlock(win.id).then(() => { creativeKey(win.app, win.data, code, { sound: midi => this.audio.note(win.id, midi) }); this.s.changed(); }).catch(e => this.s.message(e.message)); return true; }
    return creativeKey(win.app, win.data, code, { entries: win.app === "treasure" ? this.entries(win) : [] });
  }
  reset(win) { this.audio.silence(win.id); win.data = createCreative(win.app, { path: win.data.path }); this.s.changed(); this.s.persist(); }
  clear(win) {
    const d = win.data;
    d.paused = true;
    if (d.cells) d.cells = {};
    if (win.app === "sand") d.walls = {};
    if (d.notes) d.notes = {};
    for (const field of ["creatures", "birds", "objects", "stars", "particles", "points", "phrase"]) if (d[field]) d[field] = [];
    if (d.values) d.values.fill(0);
    if (win.app === "living-notebook") d.text = "";
    if (win.app === "loom") d.notation = ".";
    if (win.app === "cards") { const c = d.cards.find(c => c.id === d.selected) ?? d.cards[0]; c.body = ""; c.cells = {}; c.script = ""; }
    if (win.app === "recursive") { d.source = ""; d.depth = 0; }
    if (win.app === "adventure") { d.rooms = [{}, {}]; d.keys = 0; }
    if (win.app === "puzzle") { d.boxes = {}; d.goals = {}; d.walls = {}; d.undo = []; d.edit = true; }
    if (win.app === "gallery") d.applied = d.expression = "-2";
    if (win.app === "postcards") d.caption = d.pattern = "";
    if (win.app === "elastic") d.word = "";
    if (win.app === "wires") { d.nodes = []; d.edges = []; d.wireStart = null; }
    if (win.app === "logic") { d.a = d.b = d.output = d.previous = 0; d.reason = "Inputs and output cleared. Step to evaluate."; }
    if (win.app === "scrubber") { d.frames = [{}]; d.cursor = 0; d.branch++; }
    if (win.app === "magnets") { d.magnets = []; d.words = ""; }
    if (win.app === "weather") d.words = "";
    if (win.app === "pads") { d.loop = d.recording = false; d.lastPad = -1; d.flash = 0; }
    if (win.app === "tape") d.recording = false;
    if (win.app === "alchemist") { d.density = 0; d.knob = 0; d.route = "density"; }
    if (win.app === "treasure") { d.selected = ""; d.status = "Selection cleared. Files are retained; manage them in Files."; }
    if (win.app === "prompt-sketch") d.applied = d.source = "clear";
    d.status = "Cleared. More > Reset restores the starting scene."; this.audio.silence(win.id); this.s.changed(); this.s.persist();
  }
  save(win) {
    const fallback = normalizePath(creativeById[win.app].name + ".piece.json", this.s.fs.stat("/Home")?.type === "dir" ? "/Home" : "/");
    return this.s.prompt("Save " + creativeById[win.app].name, "Virtual file path", win.data.path || fallback, async value => {
      const path = normalizePath(value); if (!path.endsWith(".piece.json")) throw Error("Use a .piece.json file name.");
      if (path !== win.data.path && this.s.fs.stat(path)) throw Error("That file exists. Choose another name.");
      const text = projectDocument(win.app, { ...win.data, path }); if (text.length > 128000) throw Error("Project exceeds 128 KB. Clear some recorded history or points.");
      await this.s.fs.write(path, text); win.data.path = path; this.s.message("Saved " + path); this.s.persist();
    });
  }
  exportFrame(win) { const lines = runtime(win.data).lastFrame; if (!lines) return; this.s.download(win.app + ".asc", lines.join("\n") + "\n"); }
  async runScript(win, source) {
    const folder = this.s.fs.stat("/Projects")?.type === "dir" ? "/Projects" : "/";
    const path = normalizePath("Card-" + win.id + ".js", folder);
    await this.s.fs.write(path, source); this.s.runProgram(path, { owner: win.id, launcher: "cards", output: text => this.s.message(text) });
  }
  common(v, { play = true } = {}) {
    const { ctx, win, d } = v;
    if (play) v.button("play", d.paused ? soundApps.includes(win.app) ? "Play" : "Run" : "Pause", () => this.toggle(win), { tooltip: soundApps.includes(win.app) ? "Start or pause this app. Sound starts only after Play." : "Run or pause this app's clock and simulation." });
    v.button("more", "More", () => ctx.menu([
      { label: "Save project", action: () => this.save(win) },
      { label: "Open project", children: this.s.fs.snapshot().filter(([p, e]) => e.type === "file" && p.endsWith(".piece.json")).slice(0, 40).map(([p]) => ({ label: fileName(p), action: () => this.s.openPath(p) })) },
      { label: "Export frame", action: () => this.exportFrame(win) },
      { separator: true },
      { label: "Clear", action: () => this.clear(win) },
      { label: "Reset", action: () => this.reset(win) },
      { label: "Help", action: () => this.s.showAppHelp(win) },
      { label: "Playroom", action: () => this.s.activateApp("playroom") },
    ]), { tooltip: "Save/open projects, export ASCII, clear, reset and help." });
  }
  close(win) { this.audio.silence(win.id, true); creativePointer(win.app, win.data, "up", null); }
  suspend() { for (const [osc] of this.audio.voices) try { osc.stop(); } catch {} this.audio.silence(); }
  dispose() { this.audio.dispose(); }
}
export function renderCreative(ctx, win, ui, r) {
  const v = appView(ctx, win, ui, r), category = creativeById[win.app].category;
  if (["wobble", "feedback", "loom", "gallery", "alchemist", "tape", "prompt-sketch"].includes(win.app)) drawingApp(v);
  else if (["orchestra", "constellation", "postcards", "pads"].includes(win.app)) soundApp(v);
  else if (["recursive", "wires", "logic", "scrubber"].includes(win.app)) systemApp(v);
  else if (["living-notebook", "cards", "weather", "elastic", "magnets"].includes(win.app)) wordApp(v);
  else worldApp(v);
  captureView(v);
}
export function createPlayroom(data = {}) { return { query: String(data.query ?? "").slice(0, 80), category: creativeCategories.includes(data.category) ? data.category : "All", page: 0, selected: typeof data.selected === "string" ? data.selected : "orchestra" }; }
export function renderPlayroom(ctx, win, ui, r) {
  const d = win.data, v = appView(ctx, win, ui, r);
  const launch = () => { const app = allCreativeApps.find(a => a.id === d.selected); if (app) ctx.activateApp(app.id); };
  v.button("open", "Open", launch);
  v.choices("category", d.category, creativeCategories, "category", { apply: () => { d.page = 0; win.pieceScroll = 0; } });
  v.button("random", "Surprise", () => { const apps = allCreativeApps.filter(a => d.category === "All" || a.category === d.category); ctx.activateApp(apps[Math.floor(Math.random() * apps.length)].id); }, { tooltip: "Open a random piece from this category." });
  const body = v.body({ interactive: false }), apps = allCreativeApps.filter(a => (d.category === "All" || a.category === d.category) && (a.name + " " + a.description).toLowerCase().includes(d.query.toLowerCase()));
  v.field("prompt", "Find or launch a piece", d.query, { ...body, height: 1 }, s => { d.query = s.slice(0, 80); d.page = 0; win.pieceScroll = 0; }, { max: 80, submit: () => { const first = allCreativeApps.find(a => (d.category === "All" || a.category === d.category) && (a.name + " " + a.description).toLowerCase().includes(d.query.toLowerCase())); if (first) ctx.activateApp(first.id); }, tooltip: "Type a piece name and press Enter to launch, or browse below." });
  if (!d.query && ui.focus !== win.id + "-prompt") ui.text(body.x + 1, body.y, "Type a piece name...", ctx.theme.ink, ctx.theme.panel, body.width - 2);
  const wide = r.width >= 60, listWidth = wide ? Math.floor(r.width * .56) : r.width, height = Math.max(1, body.height - 3);
  scrollPane(ui, win.id + "-pieces-scroll", "Creative pieces", { x: body.x, y: body.y + 2, width: listWidth, height }, {
    primary: true, horizontal: false, measure: width => ({ width, height: apps.length }), get: () => win.pieceScroll ?? 0, set: (axis, value) => win.pieceScroll = value,
  }, (view, offset) => apps.slice(offset.y, offset.y + view.height).forEach((app, i) => ui.button(win.id + "-piece-" + app.id, app.name, view.x, view.y + i, view.width, v.change(() => d.selected = app.id), { bare: true, active: d.selected === app.id, open: () => ctx.activateApp(app.id), tooltip: app.description })));
  if (wide) {
    const app = allCreativeApps.find(a => a.id === d.selected) ?? apps[0], x = body.x + listWidth + 2, width = body.width - listWidth - 2;
    ui.fill(x - 1, body.y + 2, width + 1, Math.max(1, body.height - 2));
    if (app) {
      if (win.previewSelection !== app.id) { win.previewSelection = app.id; win.previewScroll = 0; }
      let lines = [];
      const icons = iconText(app.icon).split("\n");
      scrollPane(ui, win.id + "-preview-scroll", "Piece details", { x, y: body.y + 2, width, height: Math.max(1, body.height - 2) }, {
        horizontal: false, measure: width => { lines = [...icons, "", app.name, "", ...wrapHelp(app.description + "\n\n" + app.help, width)]; return { width, height: lines.length }; },
        get: () => win.previewScroll ?? 0, set: (axis, value) => win.previewScroll = value,
      }, (view, offset) => lines.slice(offset.y, offset.y + view.height).forEach((line, i) => ui.text(view.x, view.y + i, line, undefined, undefined, view.width)));
    }
  }
  if (!apps.length) v.text(body.x + 1, body.y + 3, "No pieces match. Clear the search.", "foreground", false, body.width - 2);
  ui.text(r.x, r.y + r.height - 1, `${apps.length} pieces`, undefined, undefined, r.width);

}
