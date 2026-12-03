import { calculate, compileExpression, monthCells, dateKey, shiftMonth } from "./utility-models.js";
import { radioPresets } from "./media.js";
import { appIcons } from "./icons.js";
import { iconText } from "./icon-raster.js";
import { viewportZoom, setViewportZoom, centerViewport } from "./viewports.js";
import { scrollPane } from "../playground/scrollbars.js";

function toolbar(ui, win, r) {
  let x = r.x, y = r.y;
  return { button(id, text, action, options = {}) { const w = Math.min(r.width, text.length + 4); if (x + w > r.x + r.width) { x = r.x; y += 2; } ui.button(win.id + "-" + id, text, x, y, w, action, options); x += w + 1; }, get bottom() { return y + 2; } };
}
function field(ui, id, label, value, x, y, width, apply, options = {}) {
  const region = ui.input(id, label, value, x, y, width, apply, options);
  if (region) { Object.assign(region, options); if (!value && ui.focus !== id && options.placeholder) ui.text(x + 1, y, options.placeholder, ui.theme.ink, ui.theme.panel, width - 2); }
  return region;
}
export function evaluateCalculator(win, changed) {
  const d = win.data;
  try { d.result = calculate(d.expression); d.error = ""; d.history = [...d.history, d.expression + " = " + d.result].slice(-10); }
  catch (e) { d.error = e.message; }
  changed();
}
export function zoomGraph(win, factor) { setViewportZoom(win, viewportZoom(win) / factor); }
export function renderUtility(ctx, win, ui, r) {
  const minimum = ({ calculator: Math.max(21, 14 + (win.data.error ? 2 : win.data.history?.length ?? 0)), music: 29, calendar: 19, clock: 22 })[win.app] ?? r.height;
  const minimumWidth = ({ calculator: 20, music: 24, calendar: 21, clock: 24 })[win.app] ?? r.width;
  const render = ({ calculator, graph, calendar, notebook, music, launcher, clock })[win.app];
  if (!render) return;
  if (!["calculator", "music", "calendar", "clock"].includes(win.app)) return render(ctx, win, ui, r);
  return scrollPane(ui, win.id + "-utility-scroll", win.title, r, { primary: true,
    measure: width => ({ width: Math.max(width, minimumWidth), height: minimum }),
    get: axis => axis === "x" ? win.scrollX ?? 0 : win.data.scroll ?? 0,
    set: (axis, value) => { if (axis === "x") win.scrollX = value; else win.data.scroll = value; },
  }, (view, offset) => render(ctx, win, ui, { ...view, x: view.x - offset.x, y: view.y - offset.y, width: Math.max(view.width, minimumWidth), height: Math.max(view.height, minimum) }));
}
function calculator(ctx, win, ui, r) {
  const d = win.data;
  const input = field(ui, win.id + "-expression", "Expression", d.expression, r.x, r.y, r.width, s => { if (s.length > 512) throw Error("Use up to 512 characters."); d.expression = s; d.error = ""; ctx.changed(); }, { placeholder: "Enter an expression", submit: () => evaluateCalculator(win, ctx.changed), tooltip: "Arithmetic and functions such as sqrt(9), sin(pi/2). Angles are radians." });
  if (input) input.calculator = win;
  ui.text(r.x, r.y + 2, "= " + d.result, ctx.theme.ink, ctx.theme.accent, r.width);
  const keys = ["7", "8", "9", "/", "C", "4", "5", "6", "*", "Del", "1", "2", "3", "-", "^", "0", ".", "(", ")", "+"];
  const left = r.x + Math.max(0, Math.floor((r.width - 20) / 2));
  keys.forEach((key, i) => ui.button(win.id + "-key-" + i, key === "Del" ? "<-" : key, left + i % 5 * 4, r.y + 4 + Math.floor(i / 5) * 2, 4, () => { d.expression = key === "C" ? "" : key === "Del" ? d.expression.slice(0, -1) : (d.expression + key).slice(0, 512); d.error = ""; ctx.changed(); }, { tooltip: key === "Del" ? "Delete the last character." : key === "C" ? "Clear the expression." : undefined }));
  const tools = toolbar(ui, win, { ...r, y: r.y + 12 });
  tools.button("equals", "=", () => evaluateCalculator(win, ctx.changed));
  tools.button("functions", "Functions", () => ctx.menu(["sqrt", "sin", "cos", "tan", "abs", "ln", "log", "min", "max"].map(name => ({ label: name, action: () => { d.expression = (d.expression + name + "(").slice(0, 512); ctx.changed(); } }))));
  if (d.error) ui.wrap(r.x, tools.bottom, d.error, r.width, 2);
  else d.history.slice(-Math.max(0, r.y + r.height - tools.bottom)).forEach((text, i) => ui.text(r.x, tools.bottom + i, text, undefined, undefined, r.width));
}
function graph(ctx, win, ui, r) {
  const d = win.data;
  const plot = () => { try { compileExpression(d.expression); d.source = d.expression; d.error = ""; } catch (e) { d.error = e.message; } ctx.changed(); };
  field(ui, win.id + "-equation", "y =", d.expression, r.x, r.y, r.width, value => { if (value.length > 512) throw Error("Use up to 512 characters."); d.expression = value; ctx.changed(); }, { submit: plot, tooltip: "Enter y as a function of x. Example: sin(x), x^2, 1/x. Trigonometry uses radians." });
  const tools = toolbar(ui, win, { ...r, y: r.y + 2 });
  tools.button("plot", "Plot", plot); tools.button("out", "-", () => { zoomGraph(win, 1.2); ctx.changed(); ctx.persist(); }, { tooltip: "Zoom out around the graph center (-)." });
  tools.button("in", "+", () => { zoomGraph(win, 1 / 1.2); ctx.changed(); ctx.persist(); }); tools.button("home", "Home", () => { centerViewport(win); ctx.changed(); ctx.persist(); });
  const y = tools.bottom, h = Math.max(1, r.y + r.height - y - 2), w = r.width;
  d.canvas = { x: r.x, y, width: w, height: h };
  const ymin = d.cy - d.range / 2, ymax = d.cy + d.range / 2, xmin = d.cx - d.range, xmax = d.cx + d.range;
  const sx = x => Math.round((x - xmin) / (xmax - xmin) * (w - 1)), sy = v => Math.round((ymax - v) / (ymax - ymin) * (h - 1));
  ui.fill(r.x, y, w, h, " ", ctx.theme.foreground, ctx.theme.background);
  const zeroX = sx(0), zeroY = sy(0);
  if (zeroX >= 0 && zeroX < w) for (let i = 0; i < h; i++) ui.text(r.x + zeroX, y + i, "|", ctx.theme.muted, ctx.theme.background);
  if (zeroY >= 0 && zeroY < h) ui.text(r.x, y + zeroY, "-".repeat(w), ctx.theme.muted, ctx.theme.background);
  if (d.parsedSource !== d.source) { try { d.fn = compileExpression(d.source); d.parsedSource = d.source; } catch (e) { d.error = e.message; } }
  let previous;
  for (let x = 0; x < w; x++) {
    const v = d.fn?.(xmin + x / Math.max(1, w - 1) * (xmax - xmin)), at = Number.isFinite(v) ? sy(v) : null;
    if (at !== null && at >= 0 && at < h) {
      if (previous !== undefined && Math.abs(at - previous) < h / 3) for (let p = Math.min(previous, at); p <= Math.max(previous, at); p++) ui.text(r.x + x, y + p, "*", ctx.theme.accent, ctx.theme.background);
      else ui.text(r.x + x, y + at, "*", ctx.theme.accent, ctx.theme.background);
      previous = at;
    } else previous = undefined;
  }
  ui.region(win.id + "-graph", "Graph viewport", r.x, y, w, h, () => ctx.traceGraph(win), { graph: win, viewport: win, cursor: "crosshair" });
  if (d.probe) { const x = sx(d.probe.x), py = sy(d.probe.y); if (x >= 0 && x < w && py >= 0 && py < h) ui.text(r.x + x, y + py, "+", ctx.theme.ink, ctx.theme.panel); }
  ui.text(r.x, y + h, d.error || (d.probe ? `x=${d.probe.x.toFixed(3)} y=${d.probe.y.toFixed(3)}` : `x[${xmin.toPrecision(3)},${xmax.toPrecision(3)}] y[${ymin.toPrecision(3)},${ymax.toPrecision(3)}]`), undefined, undefined, w);
  ui.text(r.x, y + h + 1, "Wheel: pan  Ctrl+wheel: zoom", undefined, undefined, w);
}
export function paintCalendar(ui, r, d, options) {
  const { changed, today = new Date(), prefix = "calendar", showNote, theme } = options;
  const title = new Date(d.year, d.month, 1).toLocaleDateString("en", { month: "long", year: "numeric" });
  ui.button(prefix + "-prev", "<", r.x, r.y, 3, () => { shiftMonth(d, -1); changed(); }, { tooltip: "Previous month." });
  ui.button(prefix + "-next", ">", r.x + r.width - 3, r.y, 3, () => { shiftMonth(d, 1); changed(); }, { tooltip: "Next month." });
  ui.text(r.x + 4, r.y, title, undefined, undefined, r.width - 8);
  const x = r.x + Math.max(0, Math.floor((r.width - 21) / 2));
  ui.text(x, r.y + 2, "Mo Tu We Th Fr Sa Su", undefined, undefined, r.width);
  monthCells(d.year, d.month).forEach((day, i) => {
    if (!day) return;
    const xx = x + i % 7 * 3, yy = r.y + 4 + Math.floor(i / 7) * 2;
    const selected = day === d.day || ui.focus === prefix + "-day-" + day, isToday = d.year === today.getFullYear() && d.month === today.getMonth() && day === today.getDate();
    ui.text(xx, yy, String(day).padStart(2), selected ? theme.panel : theme.ink, selected ? theme.selected : isToday ? theme.accent : theme.panel, 2);
    ui.region(prefix + "-day-" + day, dateKey(d.year, d.month, day), xx, yy, 2, 1, () => { d.day = day; changed(); });
  });
  const y = r.y + 16;
  ui.button(prefix + "-today", "Today", r.x, y, 9, () => { d.year = today.getFullYear(); d.month = today.getMonth(); d.day = today.getDate(); changed(); });
  if (showNote) ui.button(prefix + "-note", "Note", r.x + 10, y, 8, () => showNote(dateKey(d.year, d.month, d.day)), { tooltip: "Open a notebook page for the selected date." });
}
function calendar(ctx, win, ui, r) { paintCalendar(ui, r, win.data, { prefix: win.id, changed: ctx.changed, theme: ctx.theme, showNote: key => ctx.openNote("/Home/" + key + ".txt") }); }
function notebook(ctx, win, ui, r) {
  const d = win.data; ui.text(r.x, r.y, (d.dirty ? "* " : "") + d.path, undefined, undefined, r.width);
  const tools = toolbar(ui, win, { ...r, y: r.y + 1 });
  tools.button("save", "Save", () => ctx.saveCode(win)); tools.button("save-as", "Save as", () => ctx.saveCodeAs(win));
  tools.button("new", "New", () => ctx.openNote()); tools.button("find", "Find", () => ctx.prompt("Find in notebook", "Text", d.find ?? "", text => { d.find = text; ctx.findInNote(win, text); }));
  const y = tools.bottom, height = Math.max(1, r.y + r.height - y - 1);
  field(ui, win.id + "-source", "Notebook text", d.text, r.x, y, r.width, text => { if (text.length > 128_000) throw Error("Notes are limited to 128 KB."); d.text = text; d.dirty = true; ctx.changed(); }, { placeholder: "Write a note...", multiline: true, height, code: true, tooltip: "Plain text. Ctrl/Command+S saves. Select and copy text normally." });
  ui.text(r.x, r.y + r.height - 1, `${d.text.trim() ? d.text.trim().split(/\s+/).length : 0} words  ${d.text.length} characters`, undefined, undefined, r.width);
}
function launcher(ctx, win, ui, r) {
  const d = win.data;
  field(ui, win.id + "-search", "Find applications", d.query, r.x, r.y, r.width, query => { d.query = query.slice(0, 80); d.page = 0; win.launchScroll = 0; ctx.changed(); }, { placeholder: "Find apps...", tooltip: "Filter all applications by name or purpose." });
  const apps = ctx.applications.filter(a => a.launcher !== false && (a.name + " " + a.description).toLowerCase().includes(d.query.toLowerCase()));
  let columns = 1;
  scrollPane(ui, win.id + "-launcher-scroll", "Applications", { x: r.x, y: r.y + 3, width: r.width, height: Math.max(1, r.height - 4) }, {
    primary: true, horizontal: false, measure: width => { columns = Math.max(1, Math.floor(width / 14)); return { width, height: Math.ceil(apps.length / columns) * 5 }; },
    get: () => win.launchScroll ?? 0, set: (axis, value) => win.launchScroll = value,
  }, (view, offset) => {
    const start = Math.floor(offset.y / 5) * columns, end = Math.min(apps.length, Math.ceil((offset.y + view.height) / 5) * columns);
    for (let i = start; i < end; i++) {
      const app = apps[i], x = view.x + i % columns * 14, y = view.y + Math.floor(i / columns) * 5 - offset.y, id = win.id + "-launch-" + app.id;
      const hot = ui.focus === id || ui.pointer && ui.pointer.x >= x && ui.pointer.x < x + 13 && ui.pointer.y >= y && ui.pointer.y < y + 4;
      const fg = hot ? ctx.theme.panel : ctx.theme.ink, bg = hot ? ctx.theme.selected : ctx.theme.panel;
      ui.fill(x, y, 13, 4, " ", fg, bg);
      iconText(appIcons[app.id]).split("\n").forEach((line, j) => ui.text(x + Math.floor((13 - line.length) / 2), y + j, line, fg, bg));
      ui.text(x, y + 3, app.name.slice(0, 13).padEnd(13), fg, bg);
      ui.region(id, app.name, x, y, 13, 4, () => ctx.activateApp(app.id), { tooltipAnchor: "button", tooltip: app.description });
    }
  });
  ui.text(r.x, r.y + r.height - 1, `${apps.length} apps`, undefined, undefined, r.width);
}
function music(ctx, win, ui, r) {
  const d = win.data, p = ctx.music;
  const tools = toolbar(ui, win, r);
  tools.button("play", p.audio.paused ? "Play" : "Pause", () => p.audio.paused ? p.play(p.url ? undefined : (d.results ?? radioPresets)[d.selected] ?? radioPresets[0]) : p.pause());
  tools.button("next", "Next", () => { const list = d.results ?? radioPresets; d.selected = (d.selected + 1) % Math.max(1, list.length); if (list.length) return p.play(list[d.selected]); });
  tools.button("local", "Open audio", ctx.openAudio, { tooltip: "Play a local MP3, AAC, Ogg or WAV file. It stays in this browser session." });
  const y = tools.bottom;
  ui.text(r.x, y, p.name, undefined, undefined, r.width); ui.text(r.x, y + 1, p.status, undefined, undefined, r.width);
  ui.button(win.id + "-quieter", "-", r.x, y + 3, 3, () => p.volume(-0.1));
  ui.text(r.x + 4, y + 3, "Volume " + Math.round(p.audio.volume * 100) + "%", undefined, undefined, r.width - 9);
  ui.button(win.id + "-louder", "+", r.x + r.width - 3, y + 3, 3, () => p.volume(0.1));
  field(ui, win.id + "-query", "Radio search", d.query, r.x, y + 5, r.width, value => { d.query = value.slice(0, 80); ctx.changed(); }, { tooltip: "Search the public Radio Browser directory. Requests start when you press Search." });
  ui.button(win.id + "-search", d.searching ? "Searching" : "Search", r.x, y + 7, 12, async () => {
    d.searching = true; d.error = ""; ctx.changed();
    try { d.results = await p.search(d.query); d.selected = 0; if (!d.results.length) d.error = "No stations found. Try another name."; }
    catch (e) { d.error = e.name === "AbortError" ? "Search timed out. Retry or use Presets." : e.message; }
    finally { d.searching = false; ctx.changed(); }
  }, { disabled: d.searching });
  ui.button(win.id + "-presets", "Presets", r.x + 13, y + 7, 10, () => { d.results = null; d.selected = 0; d.error = ""; ctx.changed(); });
  const list = d.results ?? radioPresets, count = Math.max(1, r.y + r.height - (y + 10) - 4);
  scrollPane(ui, win.id + "-stations-scroll", "Radio stations", { x: r.x, y: y + 9, width: r.width, height: count }, {
    primary: true, horizontal: false, measure: width => ({ width, height: list.length }), get: () => d.stationScroll ?? 0, set: (axis, value) => d.stationScroll = value,
  }, (view, offset) => list.slice(offset.y, offset.y + view.height).forEach((station, i) => ui.button(win.id + "-station-" + (i + offset.y), station.name, view.x, view.y + i, view.width, () => { d.selected = i + offset.y; ctx.changed(); return p.play(station); }, { active: d.selected === i + offset.y, tooltip: "Play " + station.name + ". Audio comes directly from the station." })));
  const bottom = r.y + r.height - 3;
  field(ui, win.id + "-url", "Direct HTTPS audio URL", d.url, r.x, bottom, r.width, value => { d.url = value.slice(0, 2048); ctx.changed(); }, { placeholder: "Direct HTTPS audio URL", tooltip: "A direct HTTPS audio stream or file; webpage URLs do not play." });
  ui.button(win.id + "-open-url", "Play URL", r.x, bottom + 2, 12, () => p.play({ name: "Custom source", url: d.url }));
  ui.button(win.id + "-source", "Source", r.x + 13, bottom + 2, 10, () => ctx.openExternal(list[d.selected]?.source), { disabled: !list[d.selected]?.source, tooltip: "Open the selected station's own website." });
  if (d.error) ui.wrap(r.x, y + 9, d.error, r.width, Math.min(2, count));
}
function clock(ctx, win, ui, r) {
  const d = win.data, now = Date.now();
  ui.text(r.x, r.y, new Date(now).toLocaleTimeString("en-GB"), ctx.theme.ink, ctx.theme.accent, r.width);
  ui.text(r.x, r.y + 2, new Date(now).toLocaleDateString("en", { weekday: "long", month: "short", day: "numeric" }), undefined, undefined, r.width);
  ui.text(r.x, r.y + 4, "Timer duration (seconds)", undefined, undefined, r.width);
  field(ui, win.id + "-seconds", "Timer seconds", String(d.seconds), r.x, r.y + 5, r.width, value => { const n = Number(value); if (!Number.isInteger(n) || n < 1 || n > 86400) throw Error("Use 1 to 86400 seconds."); d.seconds = n; ctx.changed(); }, { tooltip: "Countdown duration in seconds, up to one day." });
  const timer = toolbar(ui, win, { ...r, y: r.y + 7 });
  timer.button("timer", d.deadline ? "Pause" : "Start", () => { if (d.deadline) { d.remaining = Math.max(0, d.deadline - Date.now()); d.deadline = null; } else { d.deadline = Date.now() + (d.remaining > 0 ? d.remaining : d.seconds * 1000); d.remaining = null; } ctx.changed(); });
  timer.button("reset", "Reset", () => { d.deadline = d.remaining = null; ctx.changed(); });
  const remaining = Math.max(0, Math.ceil((d.deadline ? d.deadline - now : d.remaining ?? d.seconds * 1000) / 1000));
  ui.text(r.x, timer.bottom, remaining ? `Timer ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}` : "Time is up", undefined, undefined, r.width);
  const watch = toolbar(ui, win, { ...r, y: timer.bottom + 3 });
  watch.button("watch", d.watchStart ? "Stop" : "Stopwatch", () => { if (d.watchStart) { d.elapsed += Date.now() - d.watchStart; d.watchStart = null; } else d.watchStart = Date.now(); ctx.changed(); });
  watch.button("watch-reset", "Zero", () => { d.elapsed = 0; d.watchStart = null; ctx.changed(); });
  ui.text(r.x, watch.bottom, "Elapsed " + ((d.elapsed + (d.watchStart ? now - d.watchStart : 0)) / 1000).toFixed(1) + "s", undefined, undefined, r.width);
}
