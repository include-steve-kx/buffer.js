import "../src/ui/style.css";
import { Buffer, applyTheme, themes, sprites } from "../src/index.js";
import { TerminalScreen, fontWeights } from "../src/terminal.js";
import { fonts, fontById, defaultTypography, restoredTypography } from "../src/fonts.js";
import { castWindowShadow, windowShadowOpacity, shadowColor } from "../src/shadows.js";
import { desktopSearch, isSearchShortcut, searchShortcutLabel, menuRightLayout } from "./desktop-search.js";
import { effectFrame, effects } from "../src/effects.js";
import { ComputerUI } from "./text-ui.js";
import { GridMenus } from "../src/ui/menus.js";
import { GridTooltips } from "../src/ui/tooltips.js";
import { DesktopCursor, cursorForInteraction } from "../src/ui/cursor.js";
import { VirtualFileSystem, MemoryFiles, normalizePath, parentPath, fileName, validateName, diskLimits, uniqueName } from "./filesystem.js";
import { documentFileName, readShortcut } from "./file-names.js";
import { compiledBuildInfo, browserEnvironment, inspectBrowser, currentBuildInfo, sourceLink, revisionLink, aboutRevisionFragments, aboutText, copyableInfo } from "./system-info.js";
import { FilePicker, FileManager } from "./file-browser.js";
import { IdleController } from "./idle.js";
import { LoginScreen, paintWakeHint } from "./login.js";
import { LocalAccount, accountStorageKey } from "./account.js";
import { WindowManager, compositeWindow, inside, clamp } from "./window-manager.js";
import { topWindowAt, windowPointerRegion, windowResizeDirection, resizeWindowBounds } from "../src/window-interaction.js";
import { ProgramJobs } from "./runtime/jobs.js";
import { Shell } from "./terminal/shell.js";
import { applications, renderApplication } from "./apps.js";
import { createDrawing, drawingSnapshot, drawingLayers, restoreDrawing } from "./drawing.js";
import { appIcons, pinnedApps, dockGeometry } from "./icons.js";
import { DockMotion } from "./dock-motion.js";
import { paintIcon, iconColor } from "./icon-raster.js";
import { helpLayout, wrapHelp } from "../src/help.js";
import { appHelp, interfaceHelp } from "./help.js";
import { GridScrollbars, scrollPane } from "../src/ui/scrollbars.js";
import { editorPointIndex } from "../src/text-viewport.js";
import { MusicPlayer } from "./media.js";
import { paintCalendar, evaluateCalculator } from "./utility-apps.js";
import { isCreative, allCreativeApps } from "./creative/catalog.js";
import { createCreative, parseProject } from "./creative/models.js";
import { CreativeHost, createPlayroom } from "./creative/apps.js";
import { createPhoto, PhotoCamera, asciiPhoto } from "./photo-booth.js";
import { displaySettings } from "../src/display-model.js";
import { displayEffectItems } from "../src/ui/display-controls.js";
import { defaultPreferences, preferencesRevision, upgradePreferences, idleDefaultsRevision, upgradeIdleDefaults, menuPaddingPx } from "../src/preferences.js";
import { WorldCamera } from "../src/camera2d.js";
import { wheelPixels, wheelZoomFactor } from "../src/view-gestures.js";
import { viewportApps, restoreCamera, viewportPoint, viewportZoom, setViewportZoom, panViewport, centerViewport } from "./viewports.js";
import { computerSessionKey, loadComputerSession, restoredWindowLimit } from "./session.js";
import { PointerHighlight, passivePointerChange } from "./pointer-highlight.js";
import { ChatClient, chatEndpoint } from "./chat-client.js";
import { GridKeyboard, gridKeyboardEnabled, keyboardModes, keyboardEdit } from "./mobile-keyboard.js";
import { MobileViewport } from "../src/mobile-viewport.js";

const stage = document.getElementById("stage"), events = new AbortController();
const listen = (target, type, fn, opts = {}) => target.addEventListener(type, fn, { ...opts, signal: events.signal });
const entryUrl = new URL(location.href);
if (entryUrl.searchParams.get("app") === "playroom") {
  entryUrl.searchParams.delete("app");
  try { history.replaceState(history.state, "", entryUrl.pathname + entryUrl.search + entryUrl.hash); } catch { /* Keep the desktop usable when a host disallows history changes. */ }
}
const requestedApp = entryUrl.searchParams.get("app");
const initialApp = applications.some(app => app.id === requestedApp) ? requestedApp : null;
let stored, migratedSession = false;
try { ({ stored, migrated: migratedSession } = loadComputerSession(localStorage)); } catch {}
const promotingIdleDefaults = stored?.version === 1 && stored.idleDefaultsRevision !== idleDefaultsRevision;
if (promotingIdleDefaults) stored = upgradeIdleDefaults(stored);
const upgradingPreferences = stored?.version === 1 && stored.preferencesRevision !== preferencesRevision;
if (upgradingPreferences) stored = upgradePreferences(stored, "computer");
const defaults = defaultPreferences();
const settings = { ...defaults, keyboardMode: 'auto' };
if (stored?.version === 1) {
  const s = stored.settings ?? {};
  if (keyboardModes.includes(s.keyboardMode)) settings.keyboardMode = s.keyboardMode;
  try { settings.display = displaySettings(s.display); } catch {}
  if (themes[s.theme]) settings.theme = s.theme;
  if (Number.isInteger(s.characterSize) && s.characterSize >= 10 && s.characterSize <= 24) settings.characterSize = s.characterSize;
  if (Number.isInteger(s.fontWeight) && Object.hasOwn(fontWeights, s.fontWeight)) settings.fontWeight = s.fontWeight;
  const typography = restoredTypography(s); Object.assign(settings, { font: typography.font, characterSize: typography.size, fontWeight: typography.weight });
  if (["genie", "scale"].includes(s.minimize)) settings.minimize = s.minimize;
  for (const key of ["motion", "idleEnabled"]) if (typeof s[key] === "boolean") settings[key] = s[key];
  for (const [key, max] of [["idleSeconds", 3600], ["countdownSeconds", 1200]]) if (Number.isFinite(s[key]) && s[key] >= 1 && s[key] <= max) settings[key] = s[key];
}
let dirty = true, disposed = false, raf = 0, wakeTimer, saveTimer, theme = applyTheme(stage, settings.theme), pointer = null, lastClient = null, cursorVisible = false;
let pointerOnly = false, presentedPointerRegion = null;
const pointerHighlight = new PointerHighlight(), renderStats = { fullFrames: 0, pointerFrames: 0 };
let fieldEdit = null, lastInput = null, gesture = null, spaceHeld = false, dialog = null, notice = "", noticeUntil = 0, time = 0, lastNow = performance.now();
let manager, jobs, fs, composing = false, saverEffect = "starfield", requestedSaverEffect = null, previousIdle = "active", saverStart = 0;
let selectedFolder = null, dockPage = 0, lastClick = null, launchEffects = [], drawCaret = null, modalSerial = 0, wakeGuardUntil = 0, suspendedInput = null;
let dockHover = null, terminalFocus = null, clockOpen = false, hoverCreative = null;
const dockMotion = new DockMotion();
const chat = new ChatClient({ url: chatEndpoint(location), changed });
let spaceUsed = false;
let scrollbars;
const navigationTouches = new Map();
const today = new Date(), clockMonth = { year: today.getFullYear(), month: today.getMonth(), day: today.getDate() };
const scrollingApps = ["terminal", "files", "trash", "settings", "calculator", "calendar", "music", "clock"];
const folderPositions = new Map();
const retainedPieces = new Map();
if (stored?.pieces && typeof stored.pieces === "object") for (const [id, data] of Object.entries(stored.pieces)) if (isCreative(id)) try { retainedPieces.set(id, creativeSnapshotForRestore(id, data)); } catch {}
function creativeSnapshotForRestore(id, data) { const d = createCreative(id, data); delete d.canvas; return d; }
const cursor = new DesktopCursor();
const idle = new IdleController({ idleSeconds: settings.idleSeconds, countdownSeconds: settings.countdownSeconds, enabled: settings.idleEnabled });
const account = new LocalAccount(), login = new LoginScreen(account), blockedKeys = new Set();
let accountDrafts = new WeakMap(), passwordVisibilityEpoch = 0;
let loginReturnFocus = null;
const screen = new TerminalScreen(stage, { font: settings.font, fontSize: settings.characterSize, fontWeight: settings.fontWeight, menuPadding: menuPaddingPx, onResize: () => resize(), onDisplayChange: () => { endGesture(); recalculatePointer(); tooltips.reset(); changed(); } });
const buffer = screen.buffer, ui = new ComputerUI(buffer), menus = new GridMenus(() => changed(), { beforeOpen: () => { if (spaceHeld) spaceUsed = true; endGesture(); } }), tooltips = new GridTooltips();
screen.onRendererChange = info => { if (info.fallbackReason) message("WebGL unavailable; using HTML. " + info.fallbackReason); };
const textEditor = document.createElement("textarea"), passwordEditor = document.createElement("input");
passwordEditor.type = "password"; passwordEditor.autocomplete = "off";
passwordEditor.setAttribute("data-password-editor", "");
for (const input of [textEditor, passwordEditor]) { input.className = "terminal-input"; input.spellcheck = false; input.setAttribute("aria-label", "Edit selected field"); stage.append(input); }
let editor = textEditor;
const coarsePointer = matchMedia('(pointer: coarse)');
let keyboardModeRequest = 0;
const keyboard = new GridKeyboard({ changed, onKey: pressGridKey, onHide: stopEditing, onSystem: () => guard(() => setSetting('keyboardMode', 'system')), onGrid: () => guard(() => setSetting('keyboardMode', 'grid')), onReveal: () => guard(ui.regions.find(r => r.inputToggle === fieldEdit?.id)?.action ?? (() => {})) });
const mobileViewport = new MobileViewport(stage, { enabled: () => coarsePointer.matches || navigator.maxTouchPoints > 0, changed: () => { recalculatePointer(); changed(); } });
listen(coarsePointer, 'change', () => { syncKeyboard(); mobileViewport.update(); changed(); });
const semantics = document.createElement("div"); semantics.className = "terminal-accessibility"; semantics.setAttribute("role", "group"); semantics.setAttribute("aria-label", "Computer controls"); stage.append(semantics);
const live = document.createElement("div"); live.className = "terminal-accessibility"; live.setAttribute("aria-live", "polite"); stage.append(live);
const fileInput = document.createElement("input"); fileInput.type = "file"; fileInput.multiple = true; fileInput.className = "terminal-input"; fileInput.setAttribute("aria-label", "Import files"); stage.append(fileInput);
const audioInput = document.createElement("input"); audioInput.type = "file"; audioInput.accept = "audio/*"; audioInput.className = "terminal-input"; audioInput.setAttribute("aria-label", "Open local audio"); stage.append(audioInput);
const music = new MusicPlayer(changed);
const photoCameras = new Map();
const creative = new CreativeHost({ get fs() { return fs; }, get manager() { return manager; }, changed, persist, prompt, confirm, showHelp, showAppHelp, message, openPath, activateApp, download, runProgram, saveDocument, openFileDialog });
const fileServices = { get fs() { return fs; }, show: showDialog, dismiss: dismissDialog, focus: id => { render(); focusInput(id); }, changed, persist, guard, message, prompt, confirm, showHelp, openPath, importFiles, download, get focusId() { return ui.focus; }, setFocus: id => { ui.focus=id; }, pick: options => pickFile(options) };
const filePicker = new FilePicker(fileServices), files = new FileManager(fileServices);
let importTarget = "/Home", importTargetId=null, importMode = "files";
function changed(reason) { pointerOnly = reason === "pointer" && (!dirty || pointerOnly); dirty = true; if (manager && !disposed && !raf) { clearTimeout(wakeTimer); raf = requestAnimationFrame(animate); } }
function message(text) { notice = String(text); noticeUntil = performance.now() + 5000; live.textContent = notice; changed(); }
function guard(fn) { try { const result = fn(); if (result?.catch) result.catch(e => message(e.message)); return result; } catch (e) { message(e.message); } }
function workArea() { return { x: 0, y: 2, width: screen.cols, height: Math.max(1, (keyboard.visible ? keyboard.rect.y : screen.rows) - 2) }; }
function syncKeyboard(now = performance.now()) {
  const grid = gridKeyboardEnabled(settings.keyboardMode, coarsePointer.matches);
  keyboard.update(screen.cols, screen.rows, screen.cellHeight, grid && fieldEdit && !fieldEdit.disabled && idle.state === 'active' && (!login.active || login.state === 'ready'), { now, instant: !settings.motion || document.hidden || idle.state !== 'active' });
  if (!fieldEdit) keyboard.metrics = keyboard.preview = null;
  if (!composing && syncKeyboard.policy !== grid) {
    syncKeyboard.policy = grid;
    for (const input of [textEditor, passwordEditor]) {
      input.readOnly = grid; input.inputMode = grid ? 'none' : 'text';
      input.setAttribute('autocapitalize', 'off');
      if (grid) input.setAttribute('virtualkeyboardpolicy', 'manual'); else input.removeAttribute('virtualkeyboardpolicy');
    }
  }
  if (manager && !gesture && !scrollbars?.active && manager.area.height !== workArea().height) { manager.setArea(workArea()); recalculatePointer(); tooltips.dismiss(); }
}
function positionEditor(region = fieldEdit) {
  if (!region || !coarsePointer.matches && !navigator.maxTouchPoints && !keyboard.open) return;
  const key = [region.x, region.y, region.width, region.height].join(':');
  if (positionEditor.key === key && positionEditor.geometry === screen.geometry && positionEditor.editor === editor) return;
  Object.assign(positionEditor, { key, geometry: screen.geometry, editor });
  const p = screen.client(region.x + .5, region.y + .5), rect = stage.getBoundingClientRect();
  const left = Math.max(0, p.x - rect.left), top = Math.max(0, Math.min(rect.height - screen.cellHeight, p.y - rect.top));
  Object.assign(editor.style, { left: left + 'px', top: top + 'px', width: Math.max(1, Math.min(rect.width - left, region.width * screen.cellWidth)) + 'px', height: Math.max(1, Math.min(rect.height - top, region.height * screen.cellHeight)) + 'px', fontSize: '16px' });
}
function pressGridKey(key, shiftKey = false) {
  if (!fieldEdit || fieldEdit.disabled || composing) return;
  editor.focus({ preventScroll: true });
  const code = key === ' ' ? 'Space' : /^[a-z]$/i.test(key) ? 'Key' + key.toUpperCase() : key;
  for (const type of ['keydown', 'keyup']) editor.dispatchEvent(new KeyboardEvent(type, { key, code, shiftKey, bubbles: true, cancelable: true }));
  idle.activity(); changed();
}
function recalculatePointer() { pointer = lastClient ? screen.point(lastClient.x, lastClient.y) : null; }
function pointerRegion(point) {
  const region = point && ui.hit(point.x, point.y), win = region?.win;
  return win && !win.transition ? windowPointerRegion(region, win.bounds, win, point, screen.cellHeight) : region;
}
function resize() {
  if (!manager) return;
  keyboard.release(); endGesture(); screen.measure(); syncKeyboard(); manager.setArea(workArea()); recalculatePointer(); tooltips.reset(); changed();
  if (dialog?.kind === "search" && (screen.cols < 25 || screen.rows < 21) && !fieldEdit) { dialog = null; ui.focus = null; message("Enlarge the window to search."); }
}
screen.beforeTypographyChange = () => { endGesture(); scrollbars?.cancel(); menus.close(); tooltips.reset(); };
screen.onTypographyChange = value => { Object.assign(settings, { font: value.font, characterSize: value.size, fontWeight: value.weight }); changed(); };
screen.onTypographyCommit = () => render();
function serializeData(w) {
  const d = w.data;
  if (w.app === "chat") return { draft: String(d.draft ?? "").slice(0, 4096) };
  if (w.app === "settings") return { scroll: d.scroll, idleSeconds: d.idleSeconds, countdownSeconds: d.countdownSeconds };
  if (isCreative(w.app)) return { ...creative.snapshot(w.app, d), fileId:d.fileId, fileVersion:d.fileVersion, documentCreated:d.documentCreated };
  if (w.app === "photobooth") return { effect: d.effect, mirrored: d.mirrored, exposure: d.exposure, contrast: d.contrast, captures: d.captures };
  if (w.app === "terminal") return { cwd: d.shell.cwd, output: d.shell.output.slice(-100), history: d.shell.history.slice(-40), command: d.command };
  if (w.app === "draw") return { path: d.path, fileId:d.fileId, fileVersion:d.fileVersion, documentCreated:d.documentCreated, ...drawingSnapshot(d), camera: d.camera, brush: d.brush, sprite: d.sprite, tool: d.tool, dirty: d.dirty };
  if (w.app === "program") return { launcher: d.launcher, sourcePath: d.sourcePath, layers: [...d.layers].map(([name, layer]) => [name, [...layer].slice(0, 10_000)]) };
  if (["code", "notebook"].includes(w.app)) return { path: d.path, fileId:d.fileId, fileVersion:d.fileVersion, documentCreated:d.documentCreated, text: d.text.slice(0, 128_000), dirty: d.dirty, output: (d.output ?? []).slice(-20) };
  if (w.app === "graph") return { expression: d.expression, source: d.source, cx: d.cx, cy: d.cy, range: d.range };
  if (w.app === "music") return { query: d.query, url: d.url, selected: 0, scroll: d.scroll };
  if (w.app === "effects") return { effect: d.effect, paused: d.paused, frozen: d.frozen, camera: d.camera };
  return { ...d };
}
function saveSession() {
  if (disposed || !manager) return;
  try {
    const data = { version: 1, preferencesRevision, idleDefaultsRevision, settings, folders: [...folderPositions], pieces: Object.fromEntries(retainedPieces), windows: manager.ordered().map(w => ({ app: w.app, title: w.title, bounds: w.bounds, preferredBounds: manager.preferred(w), restoreBounds: w.restoreBounds, preferredRestoreBounds: w.preferredRestoreBounds, maximized: w.maximized, minimized: w.minimized || w.transition?.to === 0, data: serializeData(w) })) };
    const serialized = JSON.stringify(data);
    if (serialized.length > 1_500_000) throw new Error("Session is large. Save drawings and close unused windows.");
    localStorage.setItem(computerSessionKey, serialized);
  } catch (e) { message("Session could not be saved. " + e.message); }
}
function persist() { if(disposed)return; clearTimeout(saveTimer); saveTimer = setTimeout(saveSession, 450); }
function dockApp(win) { return win.app === "program" ? win.data.launcher ?? "code" : win.app; }
function iconRect(app) {
  const dock = dockLayout(), slot = dock.slots.find(s => s.app.id === app);
  return slot ? { x: slot.x, y: slot.y, width: slot.width, height: slot.iconHeight } : { x: dock.x + 2, y: screen.rows - 4, width: 4, height: 2 };
}
function dockApps() { const ids = [...new Set([...pinnedApps, ...manager.windows.map(dockApp)])]; return ids.map(id => applications.find(a => a.id === id)).filter(Boolean); }
function dockLayout() {
  const dock = dockGeometry(dockApps(), screen.cols, screen.rows, dockPage, dockHover, dockMotion); dockPage = dock.page; return dock;
}
function revealDock(app) { const list = dockApps(), index = list.findIndex(a => a.id === app); if (index >= 0) dockPage = Math.floor(index / dockGeometry(list, screen.cols, screen.rows).capacity); }
function freshDocument(app, extension, folder) {
  const created=Date.now(), name=documentFileName(app,extension,created);
  const occupied=path=>fs.stat(path)||manager?.windows.some(w=>w.data.path===path);
  let path=normalizePath(name,folder);if(occupied(path))path=normalizePath(uniqueName(name,n=>occupied(normalizePath(n,folder))),folder);
  return {path,documentCreated:created,fileId:null,fileVersion:null};
}
function defaultsFor(app, data = {}) {
  if (isCreative(app)) {
    const folder=fs.stat("/Home")?.type==="dir"?"/Home":"/", draft=data.path?{}:freshDocument(applications.find(a=>a.id===app).name,".piece.json",folder);
    // Host file metadata is outside the creative engine's bounded project data.
    const {documentCreated,fileId,fileVersion,externalChanged,...state}=data;
    return Object.assign(createCreative(app,Object.keys(state).length?state:undefined),draft,{fileId:fileId??null,fileVersion:fileVersion??null,documentCreated:documentCreated??draft.documentCreated??fs.stat(data.path)?.created??Date.now()});
  }
  if (app === "playroom") return createPlayroom(data);
  if (app === "photobooth") return createPhoto(data);
  const folder = fs.stat("/Projects")?.type === "dir" ? "/Projects" : fs.stat("/Home")?.type === "dir" ? "/Home" : "/";
  if (app === "chat") return { draft: String(data.draft ?? "").slice(0, 4096), scroll: 0, follow: true, pageStack: [] };
  if (app === "trash") return { path: fs.trashPath, scroll: 0, ...data };
  if (app === "files") return { path: fs.stat("/Home")?.type === "dir" ? "/Home" : "/", scroll: 0, ...data };
  if (["code", "notebook"].includes(app)) {
    const explicit=typeof data.path==="string"&&!!data.path, base=app==="notebook"?(fs.stat("/Home")?.type==="dir"?"/Home":"/"):folder;
    const draft=explicit?{}:freshDocument(app==="code"?"Code":"Notebook",app==="code"?".js":".txt",base),path=normalizePath(explicit?data.path:draft.path),entry=fs.stat(path),text=data.text??(explicit&&entry?.type==="file"?entry.content:"");
    if(typeof text!=="string"||text.length>128000)throw Error("Text files are limited to 128 KB.");
    return {...draft,...data,path,text,documentCreated:data.documentCreated??draft.documentCreated??entry?.created??Date.now(),fileId:Object.hasOwn(data,"fileId")?data.fileId:explicit?entry?.id??null:null,fileVersion:Object.hasOwn(data,"fileVersion")?data.fileVersion:explicit?entry?.version??null:null,dirty:!!data.dirty,output:Array.isArray(data.output)?data.output.map(String).slice(-100):[]};
  }
  if (app === "terminal") {
    const shell = new Shell(fs, { changed, open: openShellTarget, run: (path, source) => runProgram(path, { output: s => source.print(s), owner: data.windowId }), jobs: () => jobs.jobs, kill: id => jobs.kill(id) });
    if (typeof data.cwd === "string" && fs.stat(data.cwd)?.type === "dir") shell.cwd = data.cwd;
    shell.output = Array.isArray(data.output) ? data.output.slice(-100).map(String) : ["Type help for commands.", "Try: run /Examples/particles.js", ""];
    shell.history = Array.isArray(data.history) ? data.history.slice(-100).map(String) : [];
    return { shell, command: "", scroll: 0, ...data, historyIndex: shell.history.length };
  }
  if (app === "draw") { const draft=data.path?{}:freshDocument("Draw",".ascii.json",folder),d=createDrawing({...draft,...data});return Object.assign(d,{fileId:data.fileId??null,fileVersion:data.fileVersion??null,documentCreated:data.documentCreated??draft.documentCreated??fs.stat(d.path)?.created??Date.now()}); }
  if (app === "effects") return { effect: effects.some(e => e.id === data.effect) ? data.effect : "axes3d", paused: !!data.paused, frozen: data.frozen ?? 0, epoch: time, camera: restoreCamera(data.camera) };
  if (app === "calculator") return { expression: String(data.expression ?? "").slice(0, 512), result: String(data.result ?? "0").slice(0, 80), history: Array.isArray(data.history) ? data.history.map(String).slice(-10) : [], error: "", scroll: 0 };
  if (app === "graph") return { expression: String(data.expression ?? "sin(x)").slice(0, 512), source: String(data.source ?? "sin(x)").slice(0, 512), cx: Number.isFinite(data.cx) ? data.cx : 0, cy: Number.isFinite(data.cy) ? data.cy : 0, range: Number.isFinite(data.range) ? clamp(data.range, 0.00001, 1_000_000) : 10, error: "" };
  if (app === "calendar") return { year: Number.isInteger(data.year) ? clamp(data.year, 1900, 2200) : today.getFullYear(), month: Number.isInteger(data.month) ? clamp(data.month, 0, 11) : today.getMonth(), day: Number.isInteger(data.day) ? clamp(data.day, 1, 31) : today.getDate(), scroll: 0 };
  if (app === "launcher") return { query: String(data.query ?? "").slice(0, 80), page: 0 };
  if (app === "music") return { query: String(data.query ?? "ambient").slice(0, 80), url: String(data.url ?? "").slice(0, 2048), selected: 0, results: null, error: "", scroll: 0 };
  if (app === "clock") return { seconds: Number.isInteger(data.seconds) ? clamp(data.seconds, 1, 86400) : 300, remaining: Number.isFinite(data.remaining) ? Math.max(0, data.remaining) : null, deadline: Number.isFinite(data.deadline) ? data.deadline : null, watchStart: Number.isFinite(data.watchStart) ? data.watchStart : null, elapsed: Number.isFinite(data.elapsed) ? Math.max(0, data.elapsed) : 0, scroll: 0 };
  if (app === "program") return { ...data, layers: new Map((data.layers ?? []).map(([name, cells]) => [name, new Map(cells)])) };
  return { scroll: 0, ...data };
}
function openApp(app, data = {}, options = {}) {
  if (!applications.some(a => a.id === app) && app !== "program") throw new Error("Unknown application.");
  const title = options.title ?? applications.find(a => a.id === app)?.name ?? "Program";
  if (!options.bounds) {
    const [width, height] = ({ chat: [78, 29], calculator: [40, 25], graph: [80, 29], calendar: [36, 24], notebook: [78, 29], music: [64, 33], clock: [44, 26], launcher: [76, 28], playroom: [94, 33], photobooth: [100, 36] })[app] ?? (isCreative(app) ? [86, 32] : [76, 25]);
    const h = Math.min(height, Math.max(10, screen.rows - 7)), i = manager.windows.length % 4;
    options = { ...options, bounds: { x: 15 + i * 4, y: Math.max(2, Math.min(5 + i * 2, screen.rows - 5 - h)), width, height: h } };
  }
  const win = manager.create(app, defaultsFor(app, data), { ...options, title, source: options.source ?? iconRect(app) });
  if (fieldEdit) stopEditing();
  clockOpen = false; revealDock(dockApp(win));
  if (app === "terminal") {
    terminalFocus = win.id;
    win.data.shell.services.run = (path, source) => runProgram(path, { output: s => source.print(s), owner: win.id });
  }
  if (options.animate !== false && !manager.reducedMotion) launchEffects.push({ app, source: { ...win.source }, start: performance.now(), seed: manager.serial });
  changed(); persist(); return win;
}
function activateApp(app) {
  stopEditing(); const wins = manager.ordered().filter(w => dockApp(w) === app);
  const minimized = wins.filter(w => w.minimized || w.transition?.to === 0).at(-1), win = minimized ?? wins.at(-1);
  if (win) { if (minimized) manager.restore(win, iconRect(app), settings.minimize); else manager.focus(win); revealDock(app); clockOpen = false; if (app === "terminal") terminalFocus = win.id; changed(); persist(); return win; }
  return openApp(app);
}
function openPath(path) {
  const p = normalizePath(path), entry = fs.stat(p);
  if (!entry) throw new Error("Not found: " + p);
  if (entry.type === "dir") return openApp("files", { path: p });
  if (fs.isTrash(p)) throw new Error("Restore this item from Trash before opening it.");
  const fileRef = { fileId: entry.id, fileVersion: entry.version, documentCreated:entry.created, externalChanged: false };
  const shortcut=readShortcut(entry.content);
  if(shortcut || p.toLowerCase().endsWith(".shortcut.json")) {
    if(!shortcut)throw Error("Invalid desktop shortcut.");
    if(shortcut.app)return activateApp(shortcut.app);
    const target=fs.findById(shortcut.targetId);if(!target||fs.isTrash(target.path))throw Error("This shortcut's target is missing or in Trash.");
    if(target.path===p||target.type==="file"&&readShortcut(target.content))throw Error("A shortcut cannot open another shortcut.");
    return openPath(target.path);
  }
  if (p.toLowerCase().endsWith(".piece.json")) { const project = parseProject(entry.content); return openApp(project.app, { ...project.data, path: p, ...fileRef }); }
  const existing = manager.windows.find(w => w.data.path === p && ["code", "notebook", "draw"].includes(w.app));
  if (existing) { manager.restore(existing, iconRect(existing.app), settings.minimize); changed(); return existing; }
  if (p.toLowerCase().endsWith(".ascii.json")) {
    const data = JSON.parse(entry.content);
    if (data.version !== 1 || data.type !== "drawing") throw new Error("Invalid drawing file.");
    drawingLayers(data); return openApp("draw", { ...data, path: p, ...fileRef });
  }
  if (entry.content.length > 128_000) throw new Error("The editor supports files up to 128 KB.");
  return openApp(p.toLowerCase().endsWith(".js") || p.toLowerCase().endsWith(".json") ? "code" : "notebook", { path: p, text: entry.content, ...fileRef });
}
function openNote(path) {
  const folder = fs.stat("/Home")?.type === "dir" ? "/Home" : "/";
  if (path) { const p = normalizePath(fileName(path), folder), existing = manager.windows.find(w => w.app === "notebook" && w.data.path === p); if (existing) { manager.restore(existing, iconRect("notebook"), settings.minimize); clockOpen = false; changed(); return existing; } return openApp("notebook", { path: p, text: fs.stat(p)?.type === "file" ? fs.read(p) : "" }); }
  return openApp("notebook");
}
function focusInput(id) { const r = ui.regions.find(r => r.id === id && r.input); if (r) activateInput(r); }
function findInNote(win, text) {
  const at = win.data.text.toLowerCase().indexOf(text.toLowerCase());
  if (!text || at < 0) { message("Text not found."); return; }
  requestAnimationFrame(() => { if (!manager.windows.includes(win)) return; render(); focusInput(win.id + "-source"); editor.setSelectionRange(at, at + text.length); updateSelection(); });
}
function traceGraph(win) {
  const r = win.data.canvas; if (!pointer || !r) return;
  const x = win.data.cx - win.data.range + (pointer.fx - win.bounds.x - r.x) / Math.max(1, r.width - 1) * win.data.range * 2, y = win.data.fn?.(x);
  if (Number.isFinite(y)) win.data.probe = { x, y }; changed();
}
function openExternal(value) { const url = new URL(value); if (!["https:", "http:"].includes(url.protocol)) throw Error("Website address unavailable."); window.open(url.href, "_blank", "noopener,noreferrer"); }
function openShellTarget(target, cwd) { if (applications.some(a => a.id === target)) return activateApp(target); return openPath(normalizePath(target, cwd)); }
function menu(items, x = pointer?.x ?? 2, y = pointer?.y ?? 1, parent = null, input = menus.input) { stopEditing(); clockOpen = false; tooltips.dismiss(); menus.open(items, x, y, 0, parent, input); changed(); }
function showDialog(data) {
  const returnFocus = ui.focus;
  const returnInput = fieldEdit ? { id: fieldEdit.id, start: editor.selectionStart, end: editor.selectionEnd } : null;
  if (dialog?.kind === "file-picker" && dialog !== data) dialog.onDismiss?.(dialog);
  endGesture(); stopEditing(); menus.close(); clockOpen = false; terminalFocus = null;
  dialog = { id: ++modalSerial, returnFocus, returnInput, error: "", ...data };
  ui.focus = data.label ? "dialog-value" : data.saveClose ? "dialog-save" : "dialog-ok";
  changed();
}
function dismissDialog(current = dialog) {
  if (!current || dialog !== current) return;
  stopEditing(); dialog = null; current.onDismiss?.(current); render();
  const controls = ui.controls();
  ui.focus = controls.find(r => r.id === current.returnFocus)?.id ?? controls.find(r => r.win === manager.active)?.id ?? controls[0]?.id ?? null;
  const previousInput = current.returnInput && ui.regions.find(r => r.input && r.id === current.returnInput.id);
  if (previousInput) { activateInput(previousInput); editor.setSelectionRange(current.returnInput.start, current.returnInput.end); updateSelection(); }
  else stage.focus({ preventScroll: true });
  changed();
}
const searchActions = [
  { id: "fullscreen", name: "Toggle fullscreen", description: "Enter or leave fullscreen." },
  { id: "screensaver", name: "Start screensaver", description: "Play a dynamic effect until wake." },
];
function refreshSearch() {
  if (dialog?.kind !== "search") return;
  const previous = dialog.results?.[dialog.selected]?.key;
  dialog.results = desktopSearch(dialog.value, applications, new Map(fs.snapshot({ activeOnly: true })), searchActions);
  const index = dialog.results.findIndex(result => result.key === previous);
  dialog.selected = index >= 0 ? index : Math.max(0, Math.min(dialog.selected ?? 0, dialog.results.length - 1));
}
function openSearch() {
  if (composing || dialog && dialog.kind !== "search") return;
  if (dialog?.kind === "search") { dismissDialog(); return; }
  if (screen.cols < 25 || screen.rows < 21) { message("Enlarge the window to search."); return; }
  const returnInput = fieldEdit ? { id: fieldEdit.id, start: editor.selectionStart, end: editor.selectionEnd } : null;
  endGesture(); drawCaret = null;
  showDialog({ kind: "search", title: "Search", label: "Search apps and files", value: "", selected: 0, returnInput, apply: async () => {
    refreshSearch(); const current = dialog, result = current.results[current.selected];
    if (!result) throw new Error("No matching apps or files.");
    if (result.app) activateApp(result.app);
    else if (result.path) await openPath(result.path);
    else if (result.action === "fullscreen") await fullscreen();
    else if (result.action === "screensaver") { current.returnInput = null; dismissDialog(current); startSaver(); return; }
    current.returnInput = null; current.returnFocus = null;
  } });
  refreshSearch(); render();
  const input = ui.regions.find(r => r.id === "dialog-value"); if (input) activateInput(input);
}
function prompt(title, label, value, apply) { showDialog({ title, label, value: String(value), apply }); }
function confirm(title, text, apply) { showDialog({ title, text, apply }); }
function showHelp(title, text) {
  const saved = fieldEdit ? { id: fieldEdit.id, start: editor.selectionStart, end: editor.selectionEnd } : lastInput;
  const returnInput = saved && ui.regions.some(r => r.id === saved.id && r.input && r.win === manager.active) ? saved : null;
  endGesture(); tooltips.dismiss();
  const layout = helpLayout(text, screen.cols, screen.rows);
  showDialog({ kind: "help", title: title + " help", text, scroll: 0, helpPage: layout?.bodyHeight ?? 1, returnInput, apply: () => {} });
  live.textContent = title + " help. " + text;
}
function showAppHelp(win = manager.active) {
  const topic = win ? appHelp(win, applications) : interfaceHelp();
  showHelp(topic.title, topic.text);
}
function showAbout() {
  const saved=fieldEdit?{id:fieldEdit.id,start:editor.selectionStart,end:editor.selectionEnd}:lastInput;
  const returnInput=saved&&ui.regions.some(r=>r.id===saved.id&&r.input&&r.win===manager.active)?saved:null;
  const build=compiledBuildInfo,environment=browserEnvironment(),renderer=screen.rendererInfo.effective;
  endGesture();tooltips.dismiss();
  showDialog({kind:"help",about:true,title:"About This Computer",text:aboutText(build,environment,renderer),build,environment,scroll:0,returnInput});
  const current=dialog;live.textContent=current.title+". "+current.text;
  Promise.all([currentBuildInfo(),inspectBrowser()]).then(([build,environment])=>{
    if(disposed||dialog!==current)return;
    Object.assign(current,{build,environment,text:aboutText(build,environment,screen.rendererInfo.effective)});
    live.textContent=current.title+". "+current.text;changed();
  }).catch(()=>{});
}
function scrollHelp(delta) {
  if (dialog?.kind !== "help") return;
  const layout = helpLayout(dialog.text, screen.cols, screen.rows, dialog.scroll);
  if (layout) dialog.scroll = clamp(layout.scroll + delta, 0, layout.maxScroll);
  changed();
}
async function submitDialog() {
  const current = dialog; if (!current || current.busy) return;
  if (current.kind === "file-picker") return filePicker.submit(current);
  stopEditing(); current.busy = true; changed();
  try { await current.apply(current.value); dismissDialog(current); persist(); }
  catch (e) { current.error = e.message; }
  current.busy = false; changed();
  if (dialog === current && current.kind === "search") { render(); const input = ui.regions.find(r => r.id === "dialog-value"); if (input) activateInput(input); }
}
function download(name, text) {
  const a = document.createElement("a"), url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  a.href = url; a.download = name; a.className = "terminal-accessibility"; stage.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function importFiles(path, mode = "files") { importTarget = path; importTargetId=fs.stat(path)?.id; importMode = mode; fileInput.accept = mode === "backup" ? ".json" : ".txt,.js,.json,.asc,.rle,.md"; fileInput.multiple = mode !== "backup"; fileInput.value = ""; fileInput.click(); }
async function movePath(from, to) { await fs.copy(from, to, true); persist(); }
function documentRef(win) {
  const e=fs.stat(win.data.path); win.data.fileId=e?.id ?? null; win.data.fileVersion=e?.version ?? null; win.data.externalChanged=false;
}
function pickFile(options) { return filePicker.open(options); }
async function openFileDialog(options={}) { const path=await pickFile({ mode:"open", title:"Open file", folder:manager.active?.app === "files" ? manager.active.data.path : "/Home", ...options }); if(path)return openPath(path); }
async function saveDocument(win, content, { saveAs=false, path=win.data.path, extension, defaultExtension, title="Save file" }={}) {
  if(win.saveTask)return win.saveTask;
  const action=(async()=>{
  if(typeof content !== "string")throw Error("File contents must be text.");
  const d=win.data;
  let saved;
  if(!saveAs && d.fileId && !fs.isTrash(path)) {
    try {saved=await fs.write(path,content,{expectedId:d.fileId,expectedVersion:d.fileVersion});}
    catch(e) {if(!["CONFLICT","NO_PARENT"].includes(e.code))throw e; message("This document changed elsewhere. Choose a name and review any replacement.");}
  }
  if(!saved) saved=await pickFile({ mode:"save", title, path, extension, defaultExtension, content, createdAt:d.documentCreated });
  if(saved) { d.path=saved; documentRef(win); changed(); persist(); message("Saved "+saved); }
  return saved;
  })();
  win.saveTask=action;try{return await action;}finally{if(win.saveTask===action)delete win.saveTask;}
}
async function saveCode(win, saveAs=false) {
  const text=win.data.text, path=await saveDocument(win,text,{saveAs,defaultExtension:win.app === "code" ? ".js" : ".txt"});
  if(path && win.data.text===text)win.data.dirty=false;
  changed(); persist(); return path;
}
function saveCodeAs(win) { return saveCode(win,true); }
function runProgram(path, opts) { return jobs.run(path, opts); }
async function runCode(win) {
  if (!win.data.path.toLowerCase().endsWith(".js")) throw new Error("Save this program with a .js extension first.");
  if (!await saveCode(win)) return;
  if (!win.data.path.toLowerCase().endsWith(".js")) throw new Error("Save this program with a .js extension before running it.");
  if (win.data.jobId) {
    jobs.kill(win.data.jobId);
    for (const preview of [...manager.windows]) if (preview.app === "program" && preview.data.jobId === win.data.jobId) closeWindow(preview, true);
  }
  win.data.output = [];
  const job = runProgram(win.data.path, { owner: win.id, output: s => { win.data.output.push(...s.split("\n")); win.data.output = win.data.output.slice(-100); changed(); } });
  win.data.jobId = job.id; changed();
}
function stopFor(win) { for (const job of jobs.jobs) if (job.owner === win.id) jobs.kill(job.id); changed(); }
async function execute(win, command = win.data.command) {
  stopEditing(); win.data.command = ""; win.data.scroll = 0;
  await win.data.shell.execute(command); win.data.historyIndex = win.data.shell.history.length; changed(); persist();
  render(); const r = ui.regions.find(r => r.id === `${win.id}-command`); if (r && manager.active === win && !dialog && !menus.opened) { r.value = ""; activateInput(r); }
}
function rememberDrawing(win) { const d = win.data; d.undo.push(drawingSnapshot(d)); if (d.undo.length > 30) d.undo.shift(); d.redo = []; d.dirty = true; }
function undoDrawing(win) { const d = win.data, value = d.undo.pop(); if (value) { d.redo.push(drawingSnapshot(d)); restoreDrawing(d, value); d.dirty = true; changed(); persist(); } }
function redoDrawing(win) { const d = win.data, value = d.redo.pop(); if (value) { d.undo.push(drawingSnapshot(d)); restoreDrawing(d, value); d.dirty = true; changed(); persist(); } }
function drawingMenu(win) {
  const d = win.data;
  return [{ label: "New layer", disabled: d.layers.length >= 8, action: () => prompt("New drawing layer", "Name", "Layer " + (d.layers.length + 1), name => { if (!name.trim() || name.length > 40 || d.layers.some(l => l.name === name)) throw new Error("Choose a unique name up to 40 characters."); rememberDrawing(win); d.layers.push({ name, visible: true, cells: new Map() }); d.activeLayer = name; changed(); }) },
    ...d.layers.map(layer => ({ label: layer.name, checked: d.activeLayer === layer.name, children: [
      { label: "Draw here", action: () => { d.activeLayer = layer.name; changed(); persist(); } },
      { label: "Visible", checked: layer.visible, action: () => { rememberDrawing(win); layer.visible = !layer.visible; changed(); persist(); } },
      { label: "Clear layer", action: () => { rememberDrawing(win); layer.cells.clear(); changed(); persist(); } },
      { label: "Delete layer", disabled: d.layers.length === 1, action: () => { rememberDrawing(win); d.layers = d.layers.filter(l => l !== layer); if (d.activeLayer === layer.name) d.activeLayer = d.layers[0].name; changed(); persist(); } },
    ] }))];
}
async function saveDrawing(win, saveAs=false) {
  const content=JSON.stringify({ version:1, type:"drawing", ...drawingSnapshot(win.data), cells:[...win.data.cells] });
  const path=await saveDocument(win,content,{saveAs,extension:".ascii.json",title:"Save drawing"});
  if(path && content===JSON.stringify({version:1,type:"drawing",...drawingSnapshot(win.data),cells:[...win.data.cells]}))win.data.dirty=false;
  changed(); persist(); return path;
}
function closeWindow(win, force = false) {
  if (!win || !manager.windows.includes(win)) return;
  if (win.data.dirty && !force && ["code", "notebook", "draw"].includes(win.app)) {
    showDialog({ title: "Save changes?", text: fileName(win.data.path), saveClose: win }); return;
  }
  if (fieldEdit?.win === win) stopEditing(); stopFor(win);
  if (win.app === "program" && win.data.jobId) jobs.kill(win.data.jobId);
  if (isCreative(win.app)) { retainedPieces.set(win.app, creative.snapshot(win.app, win.data)); creative.close(win); }
  photoCameras.get(win.id)?.dispose(); photoCameras.delete(win.id);
  manager.close(win, { animate: true }); drawCaret = null; changed(); persist();
  if (win.app === "music" && !manager.windows.some(w => w.app === "music")) music.pause();
}
function quitApp(app) {
  const wins = manager.windows.filter(w => dockApp(w) === app);
  const next = () => {
    const w = wins.shift(); if (!w) return;
    if (w.data.dirty && ["code", "notebook", "draw"].includes(w.app)) { closeWindow(w); dialog.afterClose = next; }
    else { closeWindow(w, true); next(); }
  };
  next();
}
async function applyIdle(win) {
  const a = Number(win.data.idleSeconds ?? settings.idleSeconds), b = Number(win.data.countdownSeconds ?? settings.countdownSeconds);
  idle.configure({ idleSeconds: a, countdownSeconds: b, enabled: settings.idleEnabled }); settings.idleSeconds = a; settings.countdownSeconds = b; changed(); persist(); message("Screensaver timing saved.");
}
function accountDraft(win) {
  let draft = accountDrafts.get(win);
  if (!draft || draft.revision !== account.revision) {
    draft = { revision: account.revision, username: account.username, currentPassword: "", password: "", confirmation: "", busy: false, error: "", revealed: {}, visibilityEpoch: passwordVisibilityEpoch };
    accountDrafts.set(win, draft);
  }
  if (draft.visibilityEpoch !== passwordVisibilityEpoch) { draft.revealed = {}; draft.visibilityEpoch = passwordVisibilityEpoch; }
  return draft;
}
async function saveAccount(win, removePassword = false) {
  const draft = accountDraft(win);
  if (draft.busy || account.pending) return;
  if (!removePassword && draft.password !== draft.confirmation) { draft.error = "New passwords do not match."; changed(); return; }
  draft.busy = true; draft.error = "";
  if (fieldEdit?.account) stopEditing();
  changed();
  try {
    await account.change({ username: removePassword ? account.username : draft.username, currentPassword: draft.currentPassword, password: removePassword ? "" : draft.password, replacePassword: removePassword || draft.password.length > 0 });
    if (disposed) return;
    login.username = account.username; accountDrafts = new WeakMap();
    message(removePassword ? "Password removed. Next sign-in needs only your username." : "Account saved. Changes apply at the next sign-in.");
  } catch (error) { if (!disposed) { draft.error = error.message; live.textContent = draft.error; } }
  finally { draft.busy = false; draft.currentPassword = draft.password = draft.confirmation = ""; changed(); }
}
async function setSetting(key, value) {
  if (key === 'keyboardMode') {
    if (!keyboardModes.includes(value)) throw Error('Choose automatic, grid or system keyboard.');
    const request = ++keyboardModeRequest;
    if (composing) await screen.waitForComposition();
    if (disposed || request !== keyboardModeRequest) return;
  }
  if (["font", "characterSize", "fontWeight"].includes(key)) {
    const pending = screen.setTypography({ [{ font: "font", characterSize: "size", fontWeight: "weight" }[key]]: value }); changed();
    const result = await pending; if (result) { changed(); persist(); } return result;
  }
  if (key === "display") value = displaySettings(value, settings.display);
  if (key === "theme" && !themes[value]) throw new Error("Unknown theme.");
  if (["motion", "idleEnabled"].includes(key) && typeof value !== "boolean") throw new Error("This setting must be On or Off.");
  if (["idleSeconds", "countdownSeconds"].includes(key)) idle.configure({ [key]: value });
  if (key === "minimize" && !["genie", "scale"].includes(value)) throw new Error("Unknown minimize style.");
  if (!Object.hasOwn(settings, key)) throw new Error("Unknown setting.");
  settings[key] = value;
  if (key === 'keyboardMode') { syncKeyboard(); if (fieldEdit) { positionEditor(); editor.blur(); editor.focus({ preventScroll: true }); } }
  if (key === "display") { endGesture(); await screen.display.configure(value); recalculatePointer(); tooltips.reset(); if (screen.display.status) message(screen.display.status); }
  if (key === "theme") {
    const previous = theme; theme = applyTheme(stage, value);
    const tint = c => { for (const field of ["color", "backgroundColor"]) if (c[field]) { const slot = Object.keys(previous).find(key => previous[key] === c[field]); if (slot) c[field] = theme[slot]; } };
    for (const w of manager.windows) {
      if (w.app === "draw") for (const layer of w.data.layers) for (const c of layer.cells.values()) tint(c);
      if (w.app === "program") for (const layer of w.data.layers.values()) for (const c of layer.values()) tint(c);
    }
  }
  if (key === "motion") { manager.reducedMotion = !value; if (manager.reducedMotion) { for (const w of manager.ordered({ includeClosing: true })) if (w.transition) w.transition.start = -Infinity; manager.tick(); launchEffects = []; } }
  if (key === "idleEnabled") idle.configure({ enabled: value });
  changed(); persist();
}
async function fullscreen() {
  try { if (document.fullscreenElement) await document.exitFullscreen(); else if (stage.requestFullscreen) await stage.requestFullscreen(); else if (stage.webkitRequestFullscreen) stage.webkitRequestFullscreen(); else throw new Error("Use your browser's fullscreen control."); }
  catch (e) { message("Could not change fullscreen. " + e.message); }
}
function startSaver(effectId = null) {
  if (effectId !== null && !effects.some(e => e.id === effectId)) throw Error("Unknown screensaver effect.");
  if (login.active) return false;
  passwordVisibilityEpoch++;
  if (fieldEdit) suspendedInput = { id: fieldEdit.id, start: editor.selectionStart, end: editor.selectionEnd };
  endGesture(); stopEditing(); menus.close(); clockOpen = false; dialog = null;
  requestedSaverEffect = effectId;
  previousIdle = "active";
  idle.start(); changed();
}

async function programCommand(job, c) {
  const integer = v => Number.isFinite(v) && Math.abs(v) <= 1_000_000 ? Math.round(v) : (() => { throw new Error("Invalid drawing coordinates."); })();
  if (c.op === "createWindow") {
    if (job.windowIds.has(c.id) || !Number.isInteger(c.id)) throw new Error("Invalid program window.");
    const launcher = manager.windows.find(w => w.id === job.owner)?.app ?? job.launcher ?? "code";
    const win = openApp("program", { launcher }, { title: String(c.title).slice(0, 80), source: iconRect(launcher), bounds: { x: 22 + job.windowIds.size * 3, y: 5 + job.windowIds.size * 2, width: clamp(integer(c.width) + 2, 25, 120), height: clamp(integer(c.height) + 3, 10, 50) } });
    if (launchEffects.at(-1)?.app === "program") launchEffects.at(-1).app = launcher;
    Object.assign(win.data, { jobId: job.id, guestId: c.id, launcher: manager.windows.find(w => w.id === job.owner)?.app ?? job.launcher ?? "code", sourcePath: job.path }); job.windowIds.set(c.id, win.id); return;
  }
  const w = manager.windows.find(w => w.id === job.windowIds.get(c.id)); if (!w) return;
  if (typeof c.layer !== "string" || c.layer.length > 80) throw new Error("Invalid layer name.");
  if (!w.data.layers.has(c.layer)) { if (w.data.layers.size >= 12) throw new Error("At most 12 layers per program window."); w.data.layers.set(c.layer, new Map()); }
  const layer = w.data.layers.get(c.layer);
  const cellStyle = v => { const out = {}; for (const key of ["color", "backgroundColor"]) if (v?.[key] !== undefined) { const slot = Object.keys(job.palette).find(name => job.palette[name] === v[key] && name !== "name"); if (!slot) throw new Error("Use a color from palette."); out[key] = theme[slot]; } return out; };
  if (c.op === "clear") layer.clear();
  else if (c.op === "set") {
    const x = integer(c.x), y = integer(c.y), style = cellStyle(c.cell);
    if (typeof c.cell?.c !== "string" || !/^[\x20-\x7e]$/.test(c.cell.c)) throw new Error("set() needs one printable ASCII character.");
    if (x >= 0 && y >= 0 && x < 120 && y < 60) layer.set(x + "," + y, { c: c.cell.c, ...style });
  } else if (c.op === "writeText") {
    const x = integer(c.x), y = integer(c.y), style = cellStyle(c.style);
    if (typeof c.text !== "string" || c.text.length > 8192 || /[^\x20-\x7e\r\n]/.test(c.text)) throw new Error("Text writes accept up to 8 KB of printable ASCII and newlines.");
    c.text.replace(/\r\n?/g, "\n").split("\n").forEach((line, dy) => [...line].forEach((ch, dx) => { if (x + dx >= 0 && y + dy >= 0 && x + dx < 120 && y + dy < 60) layer.set(`${x + dx},${y + dy}`, { c: ch, ...style }); }));
  } else throw new Error("Unknown drawing command.");
  changed();
}

function paintEffect(target, r, id, seconds, view = null) {
  if (r.width <= 0 || r.height <= 0) return;
  const frame = effectFrame(id, { time: seconds, width: r.width, height: r.height, aspect: screen.cellWidth / screen.cellHeight, theme });
  const camera = view && new WorldCamera(view);
  camera?.setBounds({ x: 0, y: 0, width: r.width, height: r.height });
  for (let y = 0; y < r.height; y++) for (let x = 0; x < r.width; x++) {
    const p = camera?.screenToWorld(x + .5, y + .5);
    const c = frame(p ? p.x + r.width / 2 : x, p ? p.y + r.height / 2 : y) ?? {};
    target.set(r.x + x, r.y + y, c.c ?? " ", c.color ?? theme.foreground, c.backgroundColor ?? theme.background);
  }
}
const ctx = {
  get fs() { return fs; }, get jobs() { return jobs; }, get theme() { return theme; }, get time() { return time; }, settings,
  get manager() { return manager; }, screen, creative, photoCamera, startCamera, capturePhoto,
  displayMenu: () => displayEffectItems(settings.display, value => guard(() => setSetting("display", value)), screen.display.status),
  applications, files, guard, openFileDialog, saveDocument, music, activateApp, openNote, findInNote, focusInput, traceGraph, openExternal, openAudio: () => { audioInput.value = ""; audioInput.click(); },
  account, accountDraft, saveAccount, chat,
  focusChat: win => requestAnimationFrame(() => { if (manager.windows.includes(win) && !login.active) { render(); focusInput(win.id + "-chat-compose"); } }),
  changed, persist, menu, prompt, confirm, showHelp, showAppHelp, openPath, movePath, download, importFiles, saveCode, saveCodeAs, runCode, execute, stopFor, rememberDrawing, undoDrawing, redoDrawing, drawingMenu, saveDrawing, applyIdle, setSetting, startSaver, fullscreen, paintEffect,
};
function photoCamera(win) { if (!photoCameras.has(win.id)) photoCameras.set(win.id, new PhotoCamera(changed)); return photoCameras.get(win.id); }
async function startCamera(win) {
  for (const [id, camera] of photoCameras) if (id !== win.id) camera.stop();
  return photoCamera(win).start();
}
async function capturePhoto(win) {
  const camera = photoCamera(win), d = win.data; if (!camera.sample) throw Error("Start the camera or Demo first.");
  const size = d.captureSize ?? { width: 80, height: 28 }, lines = asciiPhoto(camera.sample, d.effect, size.width, size.height, { ...d, aspect: screen.cellWidth / screen.cellHeight, previous: camera.previous });
  const folder=fs.stat("/Pictures")?.type==="dir"?"/Pictures":fs.stat("/Home")?.type==="dir"?"/Home":"/",draft=freshDocument("Photo Booth",".asc",folder);
  const path=await pickFile({mode:"save",title:"Save ASCII photo",path:draft.path,createdAt:draft.documentCreated,defaultExtension:".asc",content:lines.join("\n")+"\n"});if(!path)return;
  d.captures=[...d.captures,{path,effect:d.effect}].slice(-6);message("Saved "+path);persist();
}
function suspendCreativeMedia() {
  creative.suspend();
  for (const w of manager?.windows ?? []) if (isCreative(w.app) && ["orchestra", "constellation", "postcards", "pads", "wires"].includes(w.app)) { w.data.paused = true; if (w.app === "pads") w.data.loop = w.data.recording = false; }
  for (const camera of photoCameras.values()) if (["camera", "pending"].includes(camera.mode)) camera.stop();
}

let desktopFolderCache={revision:-1,items:[]};
function desktopItems() {
  if(desktopFolderCache.revision===fs.revision)return desktopFolderCache.items;
  const order=["Home","Projects","Examples","Pictures","Playroom"];
  const items=fs.list(fs.desktopPath,{hidden:false}).map(entry=>{
    const shortcut=entry.type==="file"?readShortcut(entry.content):null,target=shortcut?.targetId?fs.findById(shortcut.targetId):null;
    const label=shortcut?entry.name.replace(/\.shortcut\.json$/i,""):entry.name;
    const app=shortcut?.app??(entry.type==="dir"||target?.type==="dir"?"files":/\.ascii\.json$/i.test(entry.name)?"draw":/\.(js|json)$/i.test(entry.name)?"code":"notebook");
    const regionId=shortcut?.app==="playroom"&&entry.name==="Playroom.shortcut.json"?"desktop-playroom":shortcut?.targetId&&target?.type==="dir"&&entry.name===fileName(target.path)+".shortcut.json"?"folder-"+fileName(target.path):"desktop-item-"+entry.id;
    return {...entry,label,shortcut,regionId,art:(applications.find(a=>a.id===app)??applications.find(a=>a.id==="notebook")).art.split("\n")};
  }).sort((a,b)=>{const rank=item=>item.shortcut&&order.includes(item.label)?order.indexOf(item.label):99;return rank(a)-rank(b)||a.label.localeCompare(b.label);});
  desktopFolderCache={revision:fs.revision,items};return items;
}
function desktopFileContext() {
  const data={get path(){return fs.desktopPath;},get selection(){return selectedFolder?[selectedFolder]:[];},set selection(ids){selectedFolder=ids.at(-1)??null;},get selected(){return fs.findById(selectedFolder)?.path;},set selected(path){selectedFolder=path?fs.stat(path)?.id??null:null;}};
  return {desktop:true,app:"files",data};
}
function desktopSlot(index) {const rows=Math.max(1,Math.floor((screen.rows-12)/5));return {x:3+Math.floor(index/rows)*13,y:4+(index%rows)*5};}
function paintFolders(now) {
  ui.region("desktop-background","Desktop",0,2,screen.cols,screen.rows-2,()=>{manager.focused=null;selectedFolder=null;changed();},{desktopBackground:true});
  const items=desktopItems(),capacity=Math.max(1,Math.floor((screen.cols-3)/13))*Math.max(1,Math.floor((screen.rows-12)/5)),visible=items.slice(0,items.length>capacity?Math.max(0,capacity-1):capacity);
  visible.forEach((item,i)=>{
    const saved=folderPositions.get(item.id),slot=desktopSlot(i),x=clamp(saved?.x??slot.x,0,Math.max(0,screen.cols-12)),y=clamp(saved?.y??slot.y,2,Math.max(2,screen.rows-8));
    const selected=selectedFolder===item.id,bg=selected?theme.panel:theme.background,fg=selected?theme.ink:theme.foreground;
    let jump=0;for(const launch of launchEffects)if(launch.folder===item.id)jump=-Math.round(Math.abs(Math.sin((now-launch.start)/50))*2*Math.max(0,1-(now-launch.start)/450));
    if(selected)ui.fill(x,y,10,3," ",fg,bg);
    item.art.forEach((line,j)=>ui.text(x+3,y+j+jump,line,fg,bg,7));
    const chars=Array.from(item.label),label=chars.length>10?chars.slice(0,9).join("")+"…":item.label;
    ui.text(x,y+2,label.padEnd(10),fg,bg,10);
    const open=()=>{const win=openPath(item.path);const effect=launchEffects.at(-1);if(effect)effect.folder=item.id;return win;};
    ui.region(item.regionId,item.label,x,y,10,3,()=>{selectedFolder=item.id;changed();},{open,folder:item.id,desktopItem:item,tooltipAnchor:"button",tooltip:item.name+" — double-click or Enter to open. Saved in "+fs.displayPath(fs.desktopPath)+"."});
    if(selected)ui.button("folder-open","Open",x,y+3,10,open,{tooltip:"Open the selected desktop item."});
  });
  if(items.length>visible.length){const slot=desktopSlot(visible.length);ui.button("desktop-more",(items.length-visible.length)+" more…",slot.x,slot.y+2,10,()=>openPath(fs.desktopPath),{tooltip:"Browse every desktop item in Files."});}
}
function renderWindow(win, now, hoverWindow) {
  if (win.closing) {
    const rect = win.bounds;
    compositeWindow(buffer, win.surface, rect, win.source, win.snapshotVisibility, win.snapshotStyle, workArea(), windowShadowOpacity, manager.value(win, now));
    ui.region(`${win.id}-transition`, "Closing " + win.title, Math.round(rect.x), Math.round(rect.y), Math.round(rect.width), Math.round(rect.height), null, { block: true });
    return;
  }
  if (win.minimized && !win.transition) return;
  if (win.app === "trash" || win.app === "files" && fs.isTrash(win.data.path)) win.title = fs.displayPath(win.data.path);
  else if (["files", "code", "notebook", "draw"].includes(win.app)) win.title = `${applications.find(a => a.id === win.app).name}: ${fileName(win.data.path)}`;
  const w = Math.round(win.bounds.width), h = Math.round(win.bounds.height);
  if (!win.surface) win.surface = new Buffer(w, h);
  else win.surface.resize(w, h);
  const local = win.surface; local.clearAll();
  local.cellAspect = buffer.cellAspect;
  const rect = manager.rect(win, now), x = Math.round(rect.x), y = Math.round(rect.y), full = !win.transition;
  const active = manager.active === win;
  const p = cursorVisible && pointer && full && active && hoverWindow === win && !windowResizeDirection({ x, y, width: w, height: h }, pointer, screen.cellHeight) ? { x: pointer.x - x, y: pointer.y - y } : null;
  const view = new ComputerUI(local); view.begin(theme, p); view.focus = active ? ui.focus : null; view.keyboardFocus = ui.keyboardFocus; view.edit = ui.edit;
  view.inputViews = win.inputViews ??= new Map(); view.invalidate = () => { changed(); persist(); };
  view.box(0, 0, w, h);
  view.region(`${win.id}-surface`, win.title, 0, 0, w, h, null, { block: true });
  view.clip = { x: 1, y: 2, width: w - 2, height: h - 3 };
  renderApplication(ctx, win, view, view.clip); view.clip = null;
  const title = view.titleBar(0, 0, w, (win.data.dirty ? "* " : "") + win.title, { leftInset: 13, background: manager.active === win ? theme.selected : theme.ink });
  view.region(`${win.id}-title`, "Move " + win.title, 1, 0, w - 2, title.height, null, { dragWindow: win, tooltip: win.title + ". Drag to move. Double-click to maximize or restore.", open: () => { manager.maximize(win); changed(); } });
  view.button(`${win.id}-close`, "x", 1, 0, 3, () => closeWindow(win), { hoverOnly: true, tooltip: "Close this window." });
  view.button(`${win.id}-minimize`, "-", 5, 0, 3, () => { stopEditing(); manager.minimize(win, iconRect(dockApp(win)), settings.minimize); changed(); persist(); }, { hoverOnly: true, tooltip: "Minimize to the Dock. The document stays open." });
  view.button(`${win.id}-maximize`, win.maximized ? "=" : "+", 9, 0, 3, () => { stopEditing(); manager.maximize(win); changed(); persist(); }, { hoverOnly: true, tooltip: "Maximize within the desktop, or restore the previous size." });
  view.text(w - 2, h - 1, "◢");
  if (["draw", "effects"].includes(win.app)) {
    const zoom = factor => { setViewportZoom(win, viewportZoom(win) * factor); changed(); persist(); };
    view.button(`${win.id}-zoom-out`, "-", 1, h - 1, 3, () => zoom(1 / 1.2), { tooltip: "Zoom out (-). Character size stays fixed." });
    view.button(`${win.id}-zoom-in`, "+", 5, h - 1, 3, () => zoom(1.2), { tooltip: "Zoom in (+). Character size stays fixed." });
    view.button(`${win.id}-zoom-home`, `${Math.round(viewportZoom(win) * 100)}%`, 9, h - 1, Math.min(8, w - 14), () => { setViewportZoom(win, 1); changed(); persist(); }, { tooltip: "Reset zoom to 100%. Home also centers the view." });
  }
  if (win.app === "program") {
    const running = jobs.jobs.some(j => j.id === win.data.jobId && j.status === "running");
    view.button(`${win.id}-run-program`, running ? "Stop" : "Run", 1, h - 1, 8, () => {
      if (running) jobs.kill(win.data.jobId);
      else {
        const path = win.data.sourcePath, launcher = dockApp(win), owner = manager.windows.find(w => w.app === launcher);
        const output = owner?.app === "code" ? s => { owner.data.output.push(...s.split("\n")); owner.data.output = owner.data.output.slice(-100); changed(); } : owner?.app === "terminal" ? s => owner.data.shell.print(s) : message;
        const job = runProgram(path, { launcher, owner: owner?.id, output });
        if (owner?.app === "code") owner.data.jobId = job.id;
        closeWindow(win, true);
      }
      changed();
    }, { disabled: !running && !win.data.sourcePath, tooltip: running ? "Stop this program's timers and input handlers." : "Run the saved source again in a fresh program window." });
  }
  view.region(`${win.id}-resize`, "Resize " + win.title, w - 3, h - 1, 3, 1, null, { resizeWindow: win, resizeDirection: "se", cursor: "resize-nwse", tooltip: "Drag any edge or corner to resize the window." });
  if (full) {
    // Cast depth into the destination: the local buffer ends at its frame.
    castWindowShadow(buffer, { x, y, width: w, height: h }, workArea());
    for (let sy = 0; sy < h; sy++) for (let sx = 0; sx < w; sx++) {
      const c = local.get(sx, sy); buffer.set(x + sx, y + sy, c.c, c.color, c.backgroundColor);
    }
    for (const r of view.regions) ui.region(r.id, r.label, x + r.x, y + r.y, r.width, r.height, r.action, { ...r, x: x + r.x, y: y + r.y, win, localX: r.x, localY: r.y });
  } else {
    const visibility = manager.value(win, now), source = win.source ?? iconRect(dockApp(win));
    compositeWindow(buffer, local, rect, source, visibility, win.transition.style ?? "scale", workArea(), windowShadowOpacity);
    ui.region(`${win.id}-transition`, "Opening " + win.title, x, y, w, h, null, { block: true });
  }
}
function paintDock(now) {
  const dock = dockLayout(); ui.box(dock.x, dock.y, dock.width, dock.height);
  ui.region("dock-surface", "Dock", dock.x, dock.y, dock.width, dock.height, null, { block: true });
  if (dock.pages > 1) {
    ui.button("dock-prev", "<", dock.x + 1, screen.rows - 3, 3, () => { dockHover = null; dockMotion.reset(); dockPage = (dockPage + dock.pages - 1) % dock.pages; changed(); }, { tooltip: "Previous applications." });
    ui.button("dock-next", ">", dock.x + dock.width - 4, screen.rows - 3, 3, () => { dockHover = null; dockMotion.reset(); dockPage = (dockPage + 1) % dock.pages; changed(); }, { tooltip: "More applications." });
  }
  dock.slots.forEach(({ app, x, y, width, height, iconHeight, captionY, expanded, progress, scale }) => {
    const active = manager.active && dockApp(manager.active) === app.id;
    let jump = 0;
    for (const fx of launchEffects) if (fx.app === app.id && !fx.folder) jump = -Math.round(Math.abs(Math.sin((now - fx.start) / 50)) * Math.max(0, 1 - (now - fx.start) / 450));
    const bg = active ? theme.selected : theme.panel, fg = active ? theme.panel : theme.ink;
    const iconTop = captionY - 4 * scale + jump;
    for (let py = Math.floor(iconTop); py < captionY + jump; py++) {
      ui.fill(x, py, width, 1, " ", fg, iconColor(theme.panel, bg, Math.min(1, py + 1 - iconTop)));
    }
    paintIcon(ui, appIcons[app.id], scale, x + (9 - 9 * scale) / 2, iconTop, fg, bg, { width: 9, height: 4 });
    if (app.id === "chat" && chat.unread) ui.text(x + width - 2, Math.floor(iconTop), "*", theme.ink, theme.highlightBackground);
    const caption = app.name.length <= width ? app.name : app.name.slice(0, width - 3) + "...";
    ui.text(x, captionY, caption.padStart(Math.floor((width + caption.length) / 2)).padEnd(width), fg, bg, width);
    const wins = manager.windows.filter(w => dockApp(w) === app.id), minimized = wins.filter(w => w.minimized || w.transition?.to === 0).length;
    if (wins.length) ui.text(x + Math.floor(width / 2), screen.rows - 1, minimized ? "_" : "*", theme.ink, theme.panel);
    ui.region(`dock-${app.id}`, app.name, x, y + jump, width, height - jump, () => activateApp(app.id), { appId: app.id, tooltipAnchor: "button", tooltip: `${app.name}: ${app.description} Right-click for windows.`, expanded, progress, scale });
  });
}
function menuGroups() {
  const active = manager.active;
  const editable = fieldEdit ? { id: fieldEdit.id, start: editor.selectionStart, end: editor.selectionEnd } : lastInput;
  const fileTarget=["files","trash"].includes(active?.app)?active:!active?desktopFileContext():null;
  const fileContext=!!fileTarget && !fieldEdit && !ui.regions.find(r=>r.id===ui.focus)?.input;
  const editRegion = !fileContext && editable && ui.regions.find(r => r.id === editable.id && r.input && r.win === active);
  const focusEditor = () => { if (!editRegion) return false; activateInput(editRegion); editor.setSelectionRange(editable.start, editable.end); updateSelection(); return true; };
  return [
    { name: "Computer", items: [
      { label: "About This Computer", action: showAbout, tooltip: "Software version, source revision, browser and operating system." },
      { separator: true },
      { label: "Search", action: openSearch, tooltip: "Search apps and files. " + searchShortcutLabel },
      { label: "Launcher", action: () => activateApp("launcher") },
      { label: "Playroom", action: () => activateApp("playroom") },
      { label: "Applications", children: applications.filter(a => a.launcher !== false).map(app => ({ label: app.name, action: () => activateApp(app.id) })) },
      { label: "Settings", action: () => activateApp("settings") },
      { label: "Start screensaver", action: startSaver },
      { label: "Fullscreen", shortcut: "Alt+Enter", action: fullscreen },
      { separator: true },
      { label: "Export virtual disk", action: () => download("computer-files.json", JSON.stringify({ version: 2, files: fs.snapshot() })) },
      { label: "Restore virtual disk", action: () => importFiles("/", "backup") },
    ] },
    { name: "File", items: [
      ...(fileTarget ? files.menu(fileTarget).filter(i=>["New","Open","Get info","Restore","Empty Trash…"].includes(i.label)) : []),
      { label: "Open file…", shortcut:"Ctrl+O", action:()=>guard(openFileDialog) },
      { label: "New window", shortcut: "Ctrl+N", action: () => openApp(active?.app === "program" ? "files" : active?.app ?? "files") },
      { label: "Open Desktop folder", action:()=>openPath(fs.desktopPath) },
      { label: "Save", shortcut: "Ctrl+S", disabled: !["code", "notebook", "draw"].includes(active?.app) && !isCreative(active?.app), action: () => isCreative(active.app) ? creative.save(active) : active.app !== "draw" ? guard(() => saveCode(active)) : guard(() => saveDrawing(active)) },
      { label: "Save as…", shortcut:"Ctrl+Shift+S", disabled: !["code","notebook","draw"].includes(active?.app) && !isCreative(active?.app), action:()=>guard(()=>isCreative(active.app)?creative.save(active,true):active.app==="draw"?saveDrawing(active,true):saveCode(active,true)) },
      { label: "Close window", disabled: !active, action: () => closeWindow(active) },
    ] },
    { name: "Edit", items: [
      ...(fileTarget && !editRegion ? files.menu(fileTarget).filter(i=>!["New","Open","Get info"].includes(i.label)) : []),
      { label: "Undo drawing", disabled: active?.app !== "draw" || !active.data.undo.length, action: () => undoDrawing(active) },
      { label: "Redo drawing", disabled: active?.app !== "draw" || !active.data.redo.length, action: () => redoDrawing(active) },
      { label: "Drawing layers", disabled: active?.app !== "draw", children: active?.app === "draw" ? drawingMenu(active) : [] },
      { label: "Select all", disabled: !editRegion, action: () => { if (focusEditor()) { editor.select(); updateSelection(); } } },
      { label: "Copy", disabled: !editRegion, action: () => guard(() => { if (focusEditor()) return navigator.clipboard.writeText(editor.value.slice(editor.selectionStart, editor.selectionEnd)); }) },
      { label: "Paste", disabled: !editRegion, action: () => guard(async () => { const text = await navigator.clipboard.readText(); if (focusEditor()) { editor.setRangeText(text, editor.selectionStart, editor.selectionEnd, "end"); editor.dispatchEvent(new Event("input")); } }) },
    ] },
    { name: "View", items: [
      { label: 'Keyboard', children: () => keyboardModes.map(id => ({ label: ({ auto: 'Automatic (grid on mobile)', grid: 'Grid keyboard', system: 'System keyboard' })[id], checked: settings.keyboardMode === id, action: () => guard(() => setSetting('keyboardMode', id)) })) },
      { label: "Theme", children: Object.entries(themes).map(([id, t]) => ({ label: t.name, checked: settings.theme === id, action: () => guard(() => setSetting("theme", id)) })) },
      { label: "Font", children: fonts.map(font => ({ label: font.name, checked: settings.font === font.id, tooltip: font.note, action: () => guard(() => setSetting("font", font.id)) })) },
      { label: "Character size", children: [10, 12, 14, 16, 18, 20, 24].map(n => ({ label: n + " px", checked: settings.characterSize === n, action: () => guard(() => setSetting("characterSize", n)) })) },
      { label: "Font weight", children: fontById(settings.font).weights.map(n => ({ label: `${fontWeights[n]} (${n})`, checked: settings.fontWeight === n, action: () => guard(() => setSetting("fontWeight", n)) })) },
      { label: "Display effects", children: () => ctx.displayMenu() },
      { label: "Renderer", children: () => ["webgl2", "html"].map(id => ({ label: id === "webgl2" ? "WebGL" : "HTML", checked: screen.rendererInfo.effective === id, action: () => guard(() => screen.setRenderer(id)), tooltip: screen.rendererInfo.fallbackReason || "Change presentation without resetting your work." })) },
      { separator: true },
      { label: "Zoom in", shortcut: "+", disabled: !viewportApps.includes(active?.app), action: () => changeZoom(active, viewportZoom(active) * 1.2) },
      { label: "Zoom out", shortcut: "-", disabled: !viewportApps.includes(active?.app), action: () => changeZoom(active, viewportZoom(active) / 1.2) },
      { label: "Zoom 100%", disabled: !viewportApps.includes(active?.app), action: () => changeZoom(active, 1) },
      { label: "Center view", shortcut: "Home", disabled: !viewportApps.includes(active?.app), action: () => { centerViewport(active); changed(); persist(); } },
      { separator: true },
      { label: "Animation", checked: settings.motion, action: () => setSetting("motion", !settings.motion) },
    ] },
    { name: "Window", items: [
      { label: "Minimize", disabled: !active, action: () => { manager.minimize(active, iconRect(dockApp(active)), settings.minimize); changed(); persist(); } },
      { label: active?.maximized ? "Restore size" : "Maximize", disabled: !active, action: () => { manager.maximize(active); changed(); persist(); } },
      { separator: true }, ...manager.ordered().map(w => ({ label: (w.minimized ? "_ " : "") + w.title, checked: w === active, action: () => { manager.restore(w, iconRect(dockApp(w)), settings.minimize); changed(); } })),
    ] },
    { name: "Help", items: [
      { label: (active ? appHelp(active, applications).title : interfaceHelp().title) + " help", action: () => showAppHelp(active) },
      ...(active ? [{ label: "Computer interface", action: () => { const topic = interfaceHelp(); showHelp(topic.title, topic.text); } }] : []),
    ] },
  ];
}
function paintMenuBar() {
  ui.fill(0, 0, screen.cols, 1);
  const groups = menuGroups(), right = menuRightLayout(screen.cols); let x = 0;
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i], width = g.name.length + 2;
    if (x + width > right.menuEnd - 3) { const start=x,id='bar-more',open=()=>menu(menuGroups().slice(i).map(g=>({label:g.name,children:g.items})),start,1,id);ui.button(id, ">", start, 0, 3, () => menus.stack[0]?.parent===id?menus.close():open(), { bare: true, tooltip: "More application menus.",menuRoot:{id,open} }); break; }
    const start = x;
    const id=`bar-${g.name}`,open=()=>menu(menuGroups().find(group=>group.name===g.name).items,start,1,id);
    ui.button(id, g.name, start, 0, width, () => menus.stack[0]?.parent===id?menus.close():open(), { bare: true, tooltip: `Open ${g.name} menu.`, menuRoot:{id,open} }); x += width;
  }
  ui.button("bar-clock", right.clock.text, right.clock.x, 0, right.clock.width, () => { stopEditing(); menus.close(); clockOpen = !clockOpen; if (clockOpen) { const now = new Date(); Object.assign(clockMonth, { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() }); } ui.focus = clockOpen ? "clock-popup-today" : "bar-clock"; changed(); }, { bare: true, tooltip: "Show the calendar and clock." });
  ui.button("bar-search", right.search.width > 3 ? "Search" : "/", right.search.x, 0, right.search.width, openSearch, { tooltip: "Search apps and files. " + searchShortcutLabel, description: "Search apps and files" });
}
function paintClockPopup() {
  const width = Math.min(35, screen.cols - 2), height = Math.min(24, screen.rows - 2), x = screen.cols - width - 1, y = 1;
  ui.region("clock-popup-surface", "Calendar and clock", x, y, width, height, null, { block: true });
  ui.box(x, y, width, height, "Date & time");
  ui.text(x + 2, y + 2, new Date().toLocaleTimeString("en-GB"), theme.ink, theme.accent, width - 4);
  const clip = ui.clip; ui.clip = { x: x + 1, y: y + 1, width: width - 2, height: height - 2 };
  paintCalendar(ui, { x: x + 2, y: y + 4, width: width - 4 }, clockMonth, { prefix: "clock-popup", changed, theme, showNote: key => openNote("/Home/" + key + ".txt") });
  if (height >= 24) ui.button("clock-popup-open", "Calendar", x + 2, y + 22, width - 4, () => activateApp("calendar"));
  ui.clip = clip;
}
function paintDialog() {
  if (dialog.kind === "file-picker") { filePicker.paint(dialog, ui, screen); return; }
  if (dialog.kind === "file-conflict") { paintFileConflict(); return; }
  if (dialog.kind === "search") { paintSearch(); return; }
  if (dialog.kind === "help") { paintHelp(); return; }
  const d = dialog, width = Math.min(62, screen.cols - 2), height = d.details ? Math.min(screen.rows - 2, Math.max(11, Math.ceil((d.text ?? "").length / Math.max(1, width - 4)) + 7)) : d.label ? 12 : 11, x = Math.max(0, Math.floor((screen.cols - width) / 2)), y = Math.max(1, Math.floor((screen.rows - height) / 2));
  ui.regions = [];
  ui.region("modal-backdrop", "Dialog", 0, 0, screen.cols, screen.rows, null, { block: true });
  ui.box(x, y, width, height, d.title);
  ui.wrap(x + 2, y + 2, d.label ?? d.text ?? "", width - 4, d.details ? height - 5 : 2);
  if (d.label) {
    const r = ui.input("dialog-value", d.label, d.value, x + 2, y + 4, width - 4, v => { d.value = v; d.error = ""; changed(); });
    if (r) Object.assign(r, { submit: submitDialog, dialogId: d.id, disabled: d.busy });
  }
  if (d.error) ui.wrap(x + 2, y + 6, d.error, width - 4, 2);
  const yy = y + height - 2;
  if (d.saveClose) {
    const w = d.saveClose, bw = Math.max(6, Math.floor((width - 5) / 3));
    ui.button("dialog-save", "Save", x + 1, yy, bw, () => guard(() => saveAndClose(d)), { disabled:d.busy, tooltip: "Save changes and close." });
    ui.button("dialog-discard", "Discard", x + 2 + bw, yy, bw, () => { closeWindow(w, true); dismissDialog(d); d.afterClose?.(); }, {disabled:d.busy});
    ui.button("dialog-cancel", "Cancel", x + 3 + bw * 2, yy, bw, () => dismissDialog(d), {disabled:d.busy});
  } else if (d.details) {
    ui.button("dialog-ok", "Close", x + 2, yy, Math.max(7, width - 4), () => guard(submitDialog));
  } else {
    ui.button("dialog-ok", d.busy ? "Saving" : "OK", x + 2, yy, Math.max(7, Math.floor((width - 5) / 2)), () => guard(submitDialog), { disabled: d.busy });
    ui.button("dialog-cancel", "Cancel", x + Math.floor(width / 2) + 1, yy, Math.max(7, Math.floor((width - 5) / 2)), () => dismissDialog(d), { disabled: d.busy });
  }
}
async function saveAndClose(d) {
  if(d.busy)return;d.busy=true;changed();
  try {const w=d.saveClose,path=w.app==="draw"?await saveDrawing(w):await saveCode(w);
    if(!path){showDialog({...d,busy:false,id:++modalSerial,onDismiss:null});return;}
    closeWindow(w,true);dismissDialog(d);d.afterClose?.();
  } catch(e) {d.error=e.message;}
  finally {d.busy=false;changed();}
}
function paintFileConflict() {
  const d=dialog,w=Math.min(66,screen.cols-2),h=13,x=Math.max(0,Math.floor((screen.cols-w)/2)),y=Math.max(1,Math.floor((screen.rows-h)/2));
  ui.regions=[]; ui.region("modal-backdrop","Duplicate names",0,0,screen.cols,screen.rows,null,{block:true});
  if(w<32 || screen.rows<14){ui.overlayText(1,2,"Enlarge to review duplicate names.",screen.cols-2);ui.button("dialog-cancel","Cancel",1,Math.max(0,screen.rows-2),Math.min(10,screen.cols-2),()=>dismissDialog(d));return;}
  ui.box(x,y,w,h,d.title);ui.wrap(x+2,y+2,d.error||d.text,w-4,6);
  const act=choice=>guard(async()=>{if(d.busy)return;d.busy=true;changed();try {await d.applyChoice(choice);dismissDialog(d);}catch(e){d.error=e.message;}finally{d.busy=false;changed();}});
  ui.button("dialog-keep-both","Keep both",x+2,y+h-(w<42?3:2),13,()=>act("keep-both"),{disabled:d.busy});
  ui.button("dialog-replace","Replace",x+16,y+h-(w<42?3:2),11,()=>act("replace"),{disabled:d.busy||!d.canReplace});
  ui.button("dialog-cancel","Cancel",x+w-13,y+h-2,11,()=>dismissDialog(d),{disabled:d.busy});
}
function paintHelp() {
  const d = dialog, layout = helpLayout(d.text, screen.cols, screen.rows, d.scroll);
  ui.regions = [];
  ui.region("modal-backdrop", d.about?d.title:"Help", 0, 0, screen.cols, screen.rows, null, { block: true });
  if (!layout) {
    ui.overlayText(0, 1, d.about?"Enlarge to read system information":"Enlarge to read help", screen.cols);
    ui.button("dialog-ok", "Close", 0, Math.max(0, screen.rows - 1), Math.min(9, screen.cols), () => dismissDialog(d)); return;
  }
  const { x, y, width, height } = layout;
  ui.region("dialog-help-surface", d.title, x, y, width, height, null, { block: true });
  ui.box(x, y, width, height, d.title);
  const pane = scrollPane(ui, "dialog-help-scroll", d.title, layout.paneRect, { primary: true, horizontal: false,
    measure: width => ({ width, height: wrapHelp(d.text, width).length }), get: () => d.scroll, set: (axis, value) => d.scroll = value,
  }, (view, offset) => {
    const lines = wrapHelp(d.text, view.width);
    lines.slice(offset.y, offset.y + view.height).forEach((line, i) => ui.text(view.x, view.y + i, line, undefined, undefined, view.width));
    ui.region("dialog-help-text", "Help text", view.x, view.y, view.width, view.height, null, { helpScroll: true });
    if(d.about)aboutRevisionFragments(d.build,d.text,view.width).forEach((part,i)=>{
      if(part.line<offset.y||part.line>=offset.y+view.height)return;
      ui.button("dialog-about-revision"+(i?"-"+i:""),part.text,view.x+part.x,view.y+part.line-offset.y,part.text.length,()=>{const url=revisionLink(d.build);if(url)openExternal(url);},{bare:true,description:"View revision #"+d.build.revision.slice(0,10)+" on GitHub",tooltip:"Open this exact software commit on GitHub."});
    });
  });
  d.helpMaxScroll = pane.maxY; d.helpPage = pane.rect.height;
  if (pane.maxY > 0 && !d.about) {
    const pages = Math.ceil(pane.content.height / pane.rect.height), page = d.scroll === pane.maxY ? pages : Math.floor(d.scroll / pane.rect.height) + 1;
    ui.text(x + 2, y + height - 2, `${page}/${pages}`, undefined, undefined, Math.max(1, width - 13));
  }
  if(d.about && width>=30) {
    const narrow=width<45,sourceWidth=narrow?9:12,copyWidth=narrow?8:12;
    ui.button("dialog-about-source","GitHub",x+2,y+height-2,sourceWidth,()=>{const url=sourceLink(d.build);if(url)openExternal(url);},{disabled:!sourceLink(d.build),tooltip:"Open the project's GitHub home page."});
    ui.button("dialog-about-copy",d.copied?"Copied":narrow?"Copy":"Copy info",x+3+sourceWidth,y+height-2,copyWidth,()=>guard(async()=>{
      try {await navigator.clipboard.writeText(copyableInfo(d.build,d.environment,screen.rendererInfo.effective));if(dialog===d){d.copied=true;live.textContent="System information copied.";changed();}}
      catch {if(dialog===d){d.text=aboutText(d.build,d.environment,screen.rendererInfo.effective)+"\n\nCopy unavailable. Your browser blocked clipboard access.";changed();}}
    }),{disabled:!navigator.clipboard?.writeText,tooltip:"Copy software and browser information for a bug report."});
  }
  ui.button("dialog-ok", "Close", width >= 23 ? x + width - 8 : x + 2, y + height - 2, width >= 23 ? 7 : width - 4, () => dismissDialog(d));
}
function paintSearch() {
  const d = dialog, width = Math.min(72, screen.cols - 2), height = Math.max(8, Math.min(19, screen.rows - 3));
  const x = Math.max(0, Math.floor((screen.cols - width) / 2)), y = Math.max(1, Math.min(5, Math.floor((screen.rows - height) / 3)));
  ui.regions = [];
  ui.region("modal-backdrop", "Search backdrop", 0, 0, screen.cols, screen.rows, null, { block: true });
  ui.box(x, y, width, height, "Search");
  ui.region("dialog-search-surface", "Search", x, y, width, height, null, { block: true });
  ui.button("dialog-search-close", "x", x + width - 4, y, 3, () => dismissDialog(d), { hoverOnly: true, tooltip: "Close search (Escape)." });
  const input = ui.input("dialog-value", "Search apps and files", d.value, x + 2, y + 2, width - 4, value => { d.value = value.slice(0, 128); d.error = ""; d.selected = 0; refreshSearch(); changed(); });
  if (input) Object.assign(input, { submit: submitDialog, dialogId: d.id, disabled: d.busy });
  const count = Math.max(1, Math.floor((height - 7) / 2)), offset = Math.max(0, Math.min(d.selected - count + 1, d.results.length - count));
  if (!d.results.length) ui.wrap(x + 2, y + 5, "No matching apps or files", width - 4, 2);
  d.results.slice(offset, offset + count).forEach((result, i) => {
    const index = offset + i, yy = y + 4 + i * 2, active = index === d.selected;
    ui.button("dialog-result-" + index, result.title + "  / " + result.kind, x + 2, yy, width - 4, () => { d.selected = index; guard(submitDialog); }, { bare: true, active, tooltip: result.detail });
    ui.text(x + 3, yy + 1, result.detail, theme.ink, theme.panel, width - 6);
  });
  ui.text(x + 2, y + height - 2, d.error || searchShortcutLabel, theme.ink, theme.panel, width - 4);
}
function paintSparks(now) {
  launchEffects = launchEffects.filter(f => now - f.start < 720);
  for (const f of launchEffects) {
    const age = (now - f.start) / 1000; if (age > 0.5) continue;
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6 + f.seed, radius = 1 + age * (8 + i % 3);
      const x = Math.round(f.source.x + f.source.width / 2 + Math.cos(angle) * radius * 1.6), y = Math.round(f.source.y + f.source.height / 2 + Math.sin(angle) * radius + age * age * 4);
      if (y > 1 && y < screen.rows - 1 && x >= 0 && x < screen.cols && !dialog && !menus.opened) { const c = buffer.get(x, y); buffer.set(x, y, age < 0.2 ? "+" : ".", theme.accent, c?.backgroundColor ?? theme.background); }
    }
  }
}
function renderPointer(now) {
  if (login.active || idle.state !== "active" || gesture || scrollbars?.active || fieldEdit || suspendedInput || dialog || menus.opened || clockOpen || tooltips.visible || dockHover || dockMotion.active || manager.animating || launchEffects.length || now < noticeUntil) return false;
  const before = presentedPointerRegion;
  const next = cursorVisible && pointer ? pointerRegion(pointer) : null;
  if (!passivePointerChange(before, next)) return false;
  pointerHighlight.move(buffer, cursorVisible ? pointer : null, theme.background, theme.accent);
  ui.pointer = cursorVisible ? pointer : null;
  cursor.set(next?.cursor ?? cursorForInteraction({ point: cursorVisible ? pointer : null, region: next, spaceHeld, tool: "interact", blocked: next?.block }));
  presentedPointerRegion = next;
  buffer.draw(); renderStats.pointerFrames++;
  dirty = false; pointerOnly = false;
  return true;
}
function render(now = performance.now()) {
  if (disposed || !manager) return;
  pointerHighlight.reset(); renderStats.fullFrames++;
  manager.tick(now);
  updateLogin(now);
  chat.setActive(!login.active && manager.windows.some(win => win.app === "chat"));
  if (!login.active && !document.hidden && manager.active?.app === "chat" && !manager.active.minimized) chat.markRead();
  idle.tick(now, login.active || account.pending || !!gesture || !!scrollbars?.active || composing);
  dockMotion.tick(!login.active && idle.state === "active" ? dockHover : null, dockApps().map(app => app.id), now, manager.reducedMotion || document.hidden || login.active || idle.state !== "active");
  if (idle.state !== previousIdle) {
    if (previousIdle === "saver" && idle.state === "active" && !login.active) showLogin(now);
    if (idle.state !== "active" && fieldEdit) suspendedInput = { id: fieldEdit.id, start: editor.selectionStart, end: editor.selectionEnd, active: editor.selectionDirection === "backward" ? editor.selectionStart : editor.selectionEnd };
    if (idle.state === "saver") { const candidates = effects.filter(e => e.id !== saverEffect); saverEffect = requestedSaverEffect ?? candidates[Math.floor(Math.random() * candidates.length)].id; requestedSaverEffect = null; saverStart = time; stopEditing(); menus.close(); }
    previousIdle = idle.state; tooltips.dismiss();
  }
  const orderedWindows = manager.ordered({ includeClosing: true });
  syncKeyboard(now);
  const hoverWindow = cursorVisible && pointer && !login.active && idle.state === "active" && !menus.opened && !dialog && !clockOpen && !inside(dockLayout(), pointer) ? topWindowAt(orderedWindows.filter(win => !win.minimized || win.transition), pointer, win => manager.rect(win, now)) : null;
  ui.begin(theme, cursorVisible ? pointer : null); ui.edit = fieldEdit ? { id: fieldEdit.id, start: editor.selectionStart, end: editor.selectionEnd, active: editor.selectionDirection === "backward" ? editor.selectionStart : editor.selectionEnd } : null;
  buffer.clearAll();
  for (let y = 0; y < screen.rows; y++) for (let x = 0; x < screen.cols; x++) buffer.set(x, y, " ", theme.foreground, theme.background);
  if (idle.state === "saver" || login.active) {
    paintEffect(buffer, { x: 0, y: 0, width: screen.cols, height: screen.rows }, saverEffect, time - saverStart);
    if (login.active) {
      for (let y = 0; y < screen.rows; y++) for (let x = 0; x < screen.cols; x++) {
        const c = buffer.get(x, y); buffer.set(x, y, c.c, shadowColor(c.color, .25), shadowColor(c.backgroundColor, .25));
      }
      login.paint(ui, now, submitLogin, returnToSaver);
    } else paintWakeHint(ui);
  } else {
    if (screen.cols >= 25 && (screen.rows >= 21 || fieldEdit)) {
      // The sliding keyboard covers/reveals the Dock progressively as it moves.
      paintFolders(now); for (const win of orderedWindows) renderWindow(win, now, hoverWindow); paintDock(now); paintSparks(now);
    } else ui.text(0, 2, "Enlarge the window", theme.foreground, theme.background, screen.cols);
    paintMenuBar();
    if (notice && now < noticeUntil) ui.overlayText(1, 1, notice, screen.cols - 2);
    if (idle.state === "warning") {
      for (let y = 0; y < screen.rows; y++) for (let x = 0; x < screen.cols; x++) { const c = buffer.get(x, y); buffer.set(x, y, c.c, theme.muted, theme.background); }
      ui.regions = []; const w = Math.min(48, screen.cols - 2), h = 8, x = Math.floor((screen.cols - w) / 2), y = Math.max(1, Math.floor((screen.rows - h) / 2));
      ui.box(x, y, w, h, "Screensaver"); ui.wrap(x + 2, y + 2, `Screensaver in ${idle.remaining(now)} seconds`, w - 4, 2);
      ui.button("stay-awake", "Stay awake", x + 2, y + 5, Math.min(16, w - 4), () => { idle.activity(); changed(); });
    } else {
      if (dialog) paintDialog(); else { menus.render(ui); if (clockOpen) paintClockPopup(); }
      tooltips.paint(ui);
      if (cursorVisible && pointer) pointerHighlight.capture(buffer, pointer, theme.background, theme.accent);
    }
  }
  if (fieldEdit) {
    const current = ui.regions.find(r => r.id === fieldEdit.id && r.input);
    if (current) {
      if (current.password) {
        const type = current.revealed ? "text" : "password";
        if (editor.type !== type) { const start = editor.selectionStart, end = editor.selectionEnd, direction = editor.selectionDirection; editor.type = type; editor.setSelectionRange(start, end, direction); }
      }
      if ((current.chatComposer || current.chatName) && !composing && editor.value !== current.value) {
        const at = Math.min(editor.selectionStart, current.value.length); editor.value = current.value; editor.setSelectionRange(at, at);
        ui.edit = { id: current.id, start: at, end: at, active: at }; changed();
      }
      fieldEdit = current;
    }
  }
  if (keyboard.visible) keyboard.paint(ui, fieldEdit, editor);
  if (!keyboard.open && fieldEdit && !editor.readOnly && coarsePointer.matches && idle.state === 'active' && (!login.active || login.state === 'ready')) keyboard.paintNative(ui, fieldEdit, editor, screen.cols, screen.rows);
  positionEditor();
  const region = pointerRegion(pointer);
  presentedPointerRegion = region;
  scrollbars?.refresh();
  cursor.set(scrollbars?.active || idle.state !== "active" ? "arrow" : gesture?.kind === "resize" ? gesture.cursor : gesture?.kind === "window" || gesture?.kind === "icon" || ["pan", "view-pan", "pinch"].includes(gesture?.kind) ? "grabbing" : region?.cursor ?? cursorForInteraction({ point: cursorVisible ? pointer : null, region, gesture, spaceHeld, tool: "interact", blocked: region?.block }));
  buffer.draw();
  ui.describe(semantics, stage, r => { if (r.virtualKeyboard) { guard(r.action ?? (() => {})); return; } if (login.active && (!r.login || login.state !== "ready" && !(r.loginBack && login.state === "checking"))) return; if (r.win) manager.focus(r.win); if (r.scrollbar) scrollbars.focus(r); else if (r.input) activateInput(r); else guard(() => (r.open ?? r.action)?.()); changed(); persist(); });
  dirty = false; pointerOnly = false;
  // Resize, paging, window changes and overlays can change the target even when
  // the physical pointer hasn't moved. Reconcile against this frame's regions.
  const nextDockHover = !login.active && !gesture && cursorVisible ? region?.appId ?? null : null;
  if (dockHover !== nextDockHover) { dockHover = nextDockHover; changed(); }
  if (terminalFocus && manager.active?.id !== terminalFocus) terminalFocus = null;
  if (terminalFocus && !login.active && !suspendedInput && idle.state === "active" && !dialog && !menus.opened && !clockOpen) {
    const r = ui.regions.find(r => r.id === terminalFocus + "-command");
    if (r) { terminalFocus = null; activateInput(r); }
  }
  if (!login.active && idle.state === "active" && suspendedInput) {
    const saved = suspendedInput; suspendedInput = null;
    const r = ui.regions.find(r => r.id === saved.id && r.input);
    if (r) { activateInput(r); editor.setSelectionRange(saved.start, saved.end); updateSelection(); }
  }
  if (login.state === "ready" && login.needsFocus && !composing) {
    const r = ui.regions.find(r => r.id === (account.hasPassword && login.passwordExpanded ? "login-password" : "login-user"));
    if (r) {
      login.needsFocus = false;
      if (r.input) activateInput(r);
      else { stopEditing(); ui.focus = r.id; stage.focus({ preventScroll: true }); changed(); }
    }
  }
  if (login.active && fieldEdit?.login && !ui.regions.some(r => r.id === fieldEdit.id)) { stopEditing(); login.needsFocus = true; }
}

function updateSelection() { if (fieldEdit) { ui.edit = { id: fieldEdit.id, start: editor.selectionStart, end: editor.selectionEnd, active: editor.selectionDirection === "backward" ? editor.selectionStart : editor.selectionEnd }; changed(); } }
function activateInput(region, point) {
  if (region.disabled) return;
  if (login.active && (!region.login || login.state !== "ready")) return;
  const same = fieldEdit?.id === region.id, previousCaret = editor.selectionStart;
  const nextEditor = region.password ? passwordEditor : textEditor;
  if (editor !== nextEditor) { editor.blur(); passwordEditor.value = ""; editor = nextEditor; }
  if (region.password) editor.type = region.revealed ? "text" : "password";
  fieldEdit = region; ui.focus = region.id; editor.value = region.value ?? "";
  if (region.maxLength) editor.maxLength = region.maxLength; else editor.removeAttribute("maxlength");
  editor.setAttribute("aria-label", region.label); editor.setAttribute("aria-multiline", String(!!region.multiline));
  syncKeyboard(); positionEditor(region);
  editor.focus({ preventScroll: true });
  let at = same || lastInput?.id === region.id ? previousCaret : editor.value.length;
  if (point && region.inline) at = clamp((point.y - region.y + region.firstLine) * region.width + point.x - region.x - region.prompt.length, 0, editor.value.length);
  else if (point && region.editorViewport) at = editorPointIndex(editor.value, region, point);
  else if (point) {
    const lines = editor.value.split("\n"), caretLine = same && ui.edit ? editor.value.slice(0, ui.edit.start).split("\n").length - 1 : 0;
    const firstLine = Math.max(0, caretLine - region.height + 1), lineIndex = clamp(point.y - region.y + firstLine, 0, lines.length - 1);
    const previous = same && ui.edit ? ui.edit.start - lines.slice(0, caretLine).reduce((n, s) => n + s.length + 1, 0) : 0;
    const offset = lineIndex === caretLine ? Math.max(0, previous - region.width + 3) : 0;
    at = lines.slice(0, lineIndex).reduce((n, s) => n + s.length + 1, 0) + clamp(point.x - region.x - 1 + offset, 0, lines[lineIndex].length);
  }
  if (!point && lastInput?.id === region.id) editor.setSelectionRange(lastInput.start, lastInput.end, lastInput.direction);
  else editor.setSelectionRange(at, at);
  updateSelection(); changed();
}
function selectionIndex(region, p) {
  if (region.inline) return clamp((Math.floor(p.fy) - region.y + region.firstLine) * region.width + Math.floor(p.fx) - region.x - region.prompt.length, 0, editor.value.length);
  if (region.editorViewport) return editorPointIndex(editor.value, region, p);
  const value = editor.value, lines = value.split("\n"), caretLine = value.slice(0, editor.selectionStart).split("\n").length - 1;
  const first = Math.max(0, caretLine - region.height + 1), line = clamp(Math.floor(p.fy - region.y) + first, 0, lines.length - 1);
  return lines.slice(0, line).reduce((n, s) => n + s.length + 1, 0) + clamp(Math.floor(p.fx - region.x - 1), 0, lines[line].length);
}
function stopEditing() {
  if (fieldEdit && !fieldEdit.login) lastInput = { id: fieldEdit.id, start: editor.selectionStart, end: editor.selectionEnd, direction: editor.selectionDirection, active: editor.selectionDirection === "backward" ? editor.selectionStart : editor.selectionEnd };
  fieldEdit = null; ui.edit = null;
  syncKeyboard();
  if (document.activeElement === editor) { editor.blur(); stage.focus({ preventScroll: true }); }
  passwordEditor.value = ""; passwordEditor.type = "password"; editor = textEditor;
}
for (const input of [textEditor, passwordEditor]) {
  listen(input, "input", () => { if (input === editor && fieldEdit) { try { fieldEdit.onInput(editor.value); fieldEdit.value = editor.value; } catch (e) { editor.value = fieldEdit.value; message(e.message); } updateSelection(); if (!fieldEdit.login) persist(); idle.activity(); } });
  for (const type of ["select", "keyup", "click"]) listen(input, type, updateSelection);
  listen(input, "compositionstart", () => { composing = true; idle.activity(); });
  listen(input, "compositionend", () => { composing = false; idle.activity(); changed(); });
  listen(input, 'paste', event => {
    if (!input.readOnly || input !== editor || !fieldEdit || !event.clipboardData) return;
    event.preventDefault(); const text = event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
    const allowed = fieldEdit.multiline ? text : text.replace(/\n/g, ' ');
    if (input.maxLength >= 0 && input.value.length - input.selectionEnd + input.selectionStart + allowed.length > input.maxLength) return;
    input.setRangeText(allowed, input.selectionStart, input.selectionEnd, 'end'); input.dispatchEvent(new Event('input'));
  });
  listen(input, 'cut', event => {
    if (!input.readOnly || input !== editor || !fieldEdit || !event.clipboardData || fieldEdit.password) return;
    event.preventDefault(); event.clipboardData.setData('text/plain', input.value.slice(input.selectionStart, input.selectionEnd));
    input.setRangeText('', input.selectionStart, input.selectionEnd, 'end'); input.dispatchEvent(new Event('input'));
  });
}
listen(fileInput, "change", () => guard(async () => {
  const inputFiles = [...fileInput.files];
  if (importMode === "backup") {
    const selected = inputFiles[0]; if (!selected) return;
    if (selected.size > diskLimits.bytes + 1024) throw new Error("Backup exceeds the 8 MiB virtual disk limit.");
    const value = JSON.parse(await selected.text()); if (![1, 2].includes(value.version)) throw new Error("Unsupported backup."); fs.validate(value.files);
    confirm("Restore virtual disk?", "Existing saved files will be replaced. Open unsaved editors are retained.", async () => { await fs.restore(value.files); message("Virtual disk restored."); }); return;
  }
  if(inputFiles.length>32)throw Error("Import up to 32 text files at once.");
  const contents=await Promise.all(inputFiles.map(async selected=>{if(selected.size>128000)throw Error("Import text files up to 128 KB each.");return {name:validateName(selected.name),content:await selected.text()};}));
  await files.collision(options=>fs.importFiles(contents,fs.findById(importTargetId)?.path??importTarget,{...options,collision:options.collision??"error",expectedParentId:importTargetId??undefined}));
  if (inputFiles.length) message(`Imported ${inputFiles.length} file${inputFiles.length === 1 ? "" : "s"}.`);
}));
listen(audioInput, "change", () => { const file = audioInput.files[0]; if (file) guard(() => music.openFile(file)); });
function drawingPoint(win, point) {
  const r = win.data.canvas; if (!point || !r) return null;
  const sx = point.fx - win.bounds.x - r.x, sy = point.fy - win.bounds.y - r.y;
  if (sx < 0 || sy < 0 || sx >= r.width || sy >= r.height) return null;
  return { x: Math.floor(win.data.camera.x + sx / win.data.camera.zoom), y: Math.floor(win.data.camera.y + sy / win.data.camera.zoom) };
}
function drawAt(win, p) {
  if (!p) return; const d = win.data;
  const count = d.layers.reduce((n, l) => n + l.cells.size, 0);
  if (count >= 60_000 && !d.cells.has(p.x + "," + p.y)) throw new Error("Drawing limit: 60,000 cells. Clear or save another document.");
  if (d.tool === "erase") d.cells.delete(p.x + "," + p.y);
  else if (d.tool === "stamp") {
    const sprite = sprites.find(s => s.id === d.sprite); if (!sprite) return;
    if (count + sprite.art.length > 60_000) throw new Error("Not enough room in this drawing for the sprite.");
    sprite.art.split("\n").forEach((line, y) => [...line].forEach((c, x) => { if (c !== " ") d.cells.set(`${p.x + x},${p.y + y}`, { c, color: theme.accent }); }));
  } else d.cells.set(p.x + "," + p.y, { c: d.brush, color: theme.accent });
  d.dirty = true; changed();
}
function drawLine(win, a, b) {
  const distance = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  for (let i = 0; i <= Math.min(distance, 500); i++) { const f = distance ? i / Math.min(distance, 500) : 0; drawAt(win, { x: Math.round(a.x + (b.x - a.x) * f), y: Math.round(a.y + (b.y - a.y) * f) }); }
}
function creativePoint(win, p) { const r = win.data.canvas; return p && r ? { x: (p.fx - win.bounds.x - r.x) / r.width, y: (p.fy - win.bounds.y - r.y) / r.height } : null; }
function endGesture() {
  scrollbars?.cancel();
  const previous = gesture, captures = new Set([...navigationTouches.keys(), previous?.id].filter(Number.isInteger));
  gesture = null; navigationTouches.clear();
  for (const id of captures) if (stage.hasPointerCapture(id)) stage.releasePointerCapture(id);
  if (previous?.kind === "creative") creative.pointer(previous.win, "up", null);
  if (previous) persist(); changed();
}
function changeZoom(win, value, anchor) { setViewportZoom(win, value, anchor); changed(); persist(); }
function viewportLocal(win, p) { return { x: p.fx - win.bounds.x - win.data.canvas.x, y: p.fy - win.bounds.y - win.data.canvas.y }; }
function viewSnapshot(win) { return win.app === "graph" ? { cx: win.data.cx, cy: win.data.cy, range: win.data.range } : { ...win.data.camera }; }
function restoreView(win, snapshot) { Object.assign(win.app === "graph" ? win.data : win.data.camera, snapshot); }
function pinchView(start = false) {
  const [a, b] = [...navigationTouches.values()]; if (!a || !b) return;
  const pa = screen.relative(a.x, a.y), pb = screen.relative(b.x, b.y);
  const p = screen.relative((a.x + b.x) / 2, (a.y + b.y) / 2), win = a.win;
  const local = viewportLocal(win, p), distance = Math.max(1, Math.hypot((pa.fx - pb.fx) * screen.cellWidth, (pa.fy - pb.fy) * screen.cellHeight));
  if (start) gesture = { kind: "pinch", win, distance, zoom: viewportZoom(win), anchor: viewportPoint(win, local.x, local.y) };
  else {
    setViewportZoom(win, gesture.zoom * distance / gesture.distance, local);
    const now = viewportPoint(win, local.x, local.y), d = win.app === "graph" ? win.data : win.data.camera;
    if (win.app === "graph") { d.cx += gesture.anchor.x - now.x; d.cy += gesture.anchor.y - now.y; }
    else { d.x += gesture.anchor.x - now.x; d.y += gesture.anchor.y - now.y; }
  }
  changed();
}
function scrollWindow(win, delta, page = false) {
  const model = ui.regions.find(r => r.win === win && r.scrollView?.primary && r.scrollView.models.y?.max > 0)?.scrollView.models.y;
  if (model) model.set(model.get() + delta * (page ? Math.max(1, model.viewport - 1) : 1));
  changed(); persist();
}
function showLogin(now = performance.now()) {
  passwordVisibilityEpoch++;
  if (fieldEdit && !fieldEdit.login) suspendedInput = { id: fieldEdit.id, start: editor.selectionStart, end: editor.selectionEnd };
  if (login.state !== "screensaver") loginReturnFocus = ui.focus;
  endGesture(); scrollbars?.cancel(); stopEditing(); composing = false;
  menus.close(); clockOpen = false; spaceHeld = spaceUsed = false;
  dockHover = null; dockMotion.reset(); launchEffects = [];
  if (hoverCreative) creative.pointer(hoverCreative, "hover", null);
  hoverCreative = null; tooltips.dismiss(); suspendCreativeMedia();
  login.open(now); ui.focus = null; stage.focus({ preventScroll: true }); changed();
}
async function submitLogin() {
  if (composing || login.state !== "ready") return;
  const pending = login.submit();
  const serial = login.serial;
  if (login.state !== "ready") { stopEditing(); ui.focus = null; }
  live.textContent = login.state === "checking" ? "Signing in" : "Enter password for " + account.username; changed();
  const valid = await pending;
  if (!disposed && serial === login.serial) { live.textContent = valid ? "Signing in" : login.error || (login.passwordExpanded ? "Enter password for " + account.username : ""); changed(); }
}
function returnToSaver() {
  if (!login.cancel(performance.now())) return;
  stopEditing(); endGesture(); menus.close(); tooltips.dismiss();
  ui.focus = null; composing = false; spaceHeld = spaceUsed = false;
  stage.focus({ preventScroll: true }); live.textContent = "Returning to screensaver"; changed();
}
function updateLogin(now) {
  if (!login.tick(now, manager.reducedMotion)) return;
  if (login.state === "screensaver") {
    stopEditing(); ui.focus = null; idle.start(); previousIdle = "saver"; requestedSaverEffect = null;
    live.textContent = "Screensaver";
  } else if (login.state === "signed-in") {
    stopEditing(); ui.focus = loginReturnFocus; loginReturnFocus = null;
    idle.activity(now); wakeGuardUntil = now + 180; live.textContent = "Signed in";
  }
}
function wake(event) {
  const fromSaver = idle.state === "saver";
  const consumed = idle.activity();
  if (consumed) {
    requestedSaverEffect = null;
    if (fieldEdit && !fieldEdit.login) suspendedInput = { id: fieldEdit.id, start: editor.selectionStart, end: editor.selectionEnd };
    stopEditing(); menus.close(); wakeGuardUntil = event?.type === "keydown" ? 0 : performance.now() + 280;
    event?.preventDefault(); tooltips.dismiss();
    if (event?.type === "keydown") blockedKeys.add(event.code || event.key);
    if (fromSaver) showLogin();
    changed();
  }
  return consumed;
}
listen(stage, "pointerdown", e => {
  ui.keyboardFocus = false;
  if (e.target === editor || e.target === fileInput) return;
  if (wake(e)) return;
  if (performance.now() < wakeGuardUntil) { e.preventDefault(); return; }
  e.preventDefault(); tooltips.dismiss(); cursorVisible = e.pointerType !== "touch";
  menus.input=e.pointerType==='touch'?'touch':'pointer';
  lastClient = { x: e.clientX, y: e.clientY }; recalculatePointer(); if (!pointer) { menus.close(); return; } if (e.button === 2) return;
  stage.focus({ preventScroll: true });
  const r = menus.hit(pointer.x,pointer.y,ui) ?? pointerRegion(pointer);
  if (r?.virtualKeyboard) {
    if (!fieldEdit || !keyboard.open && editor.readOnly) return;
    if (r.keyboardPreview) { const at = keyboard.previewIndex(pointer); if (at !== null) { editor.setSelectionRange(at, at); updateSelection(); editor.focus({ preventScroll: true }); } }
    else if (r.keyboardKey) { keyboard.start(r.keyboardKey, e.pointerId); try { stage.setPointerCapture(e.pointerId); } catch {} }
    if (fieldEdit) editor.focus({ preventScroll: true });
    idle.activity(); changed(); return;
  }
  if (login.active && (!r?.login || login.state !== "ready" && !(r.loginBack && login.state === "checking"))) return;
  if (gesture) {
    // A second finger may join the same canvas. Other pointers never steal a
    // window drag, selection, stroke or another application's gesture.
    if (e.pointerType === "touch" && r?.viewport === gesture.win && navigationTouches.size === 1 && !navigationTouches.has(e.pointerId) && ["view-pan", "touch-draw"].includes(gesture.kind)) {
      navigationTouches.set(e.pointerId, { x: e.clientX, y: e.clientY, win: r.viewport });
      try { stage.setPointerCapture(e.pointerId); } catch {}
      pinchView(true);
    }
    return;
  }
  if (clockOpen && !r?.id.startsWith("clock-popup-") && r?.id !== "bar-clock" && r?.id !== "bar-search") { clockOpen = false; changed(); return; }
  if (menus.opened && !menus.contains(pointer.x, pointer.y) && !r?.id.startsWith("bar-")) { menus.close(); changed(); return; }
  if (dialog?.kind === "search" && r?.id === "modal-backdrop") { dismissDialog(); return; }
  if (dialog && !r?.id.startsWith("dialog-")) return;
  if (dialog?.kind === "help" && r?.helpScroll && e.pointerType === "touch") {
    gesture = { kind: "help-scroll", id: e.pointerId, dialogId: dialog.id, y: pointer.fy, scroll: dialog.scroll };
    try { stage.setPointerCapture(e.pointerId); } catch {} return;
  }
  if (r?.win) manager.focus(r.win);
  const double = !!lastClick && lastClick.id === r?.id && performance.now() - lastClick.at < 360;
  lastClick = { id: r?.id, at: performance.now() };
  if (r?.input) { activateInput(r, pointer); if (e.pointerType !== "touch") { gesture = { kind: "selection", id: e.pointerId, region: r, anchor: editor.selectionStart }; try { stage.setPointerCapture(e.pointerId); } catch {} } persist(); return; }
  if (r?.inputToggle && !r.disabled && fieldEdit?.id === r.inputToggle) { guard(r.action); editor.focus({ preventScroll: true }); changed(); return; }
  stopEditing();
  if (r?.disabled) return;
  ui.focus = r?.id ?? null;
  if (r?.fileWin && r.fileEntry && (e.shiftKey || e.metaKey || e.ctrlKey)) { files.select(r.fileWin, r.fileEntry, e); changed(); return; }
  if (double && r?.open) { guard(r.open); lastClick = null; changed(); persist(); return; }
  if (e.pointerType === "touch" && r?.win && r.scrollParentId && !r.dragWindow && !r.resizeWindow) {
    gesture = { kind: "touch-scroll", id: e.pointerId, win: r.win, region: r, double, y: pointer.fy, model: ui.regions.find(v => v.id === r.scrollParentId + "-view")?.scrollView.models.y, scroll: ui.regions.find(v => v.id === r.scrollParentId + "-view")?.scrollView.models.y?.get() ?? 0, moved: false };
  } else if (r?.dragWindow) {
    const win = r.dragWindow;
    if (win.maximized) { manager.maximize(win); win.transition = null; }
    gesture = { kind: "window", id: e.pointerId, win, x: pointer.fx, y: pointer.fy, bounds: { ...win.bounds } };
  } else if (r?.resizeWindow) gesture = { kind: "resize", id: e.pointerId, win: r.resizeWindow, direction: r.resizeDirection ?? "se", cursor: r.cursor ?? "resize-nwse", x: pointer.fx, y: pointer.fy, bounds: { ...r.resizeWindow.bounds } };
  else if (r?.folder) { manager.focused = null; selectedFolder = r.folder; gesture = { kind: "icon", id: e.pointerId, folder: r.folder, x: pointer.fx, y: pointer.fy, origin: { x: r.x, y: r.y } }; }
  else if (r?.viewport && (r.viewport.app !== "draw" || e.pointerType === "touch" || spaceHeld || e.button === 1 || r.viewport.data.tool === "pan")) {
    const win = r.viewport, touching = e.pointerType === "touch";
    if (touching) navigationTouches.set(e.pointerId, { x: e.clientX, y: e.clientY, win });
    if (spaceHeld) spaceUsed = true;
    const drawing = win.app === "draw" && touching && !spaceHeld && win.data.tool !== "pan";
    gesture = { kind: drawing ? "touch-draw" : "view-pan", id: e.pointerId, win, x: pointer.fx, y: pointer.fy, view: viewSnapshot(win), moved: false, last: drawing ? drawingPoint(win, pointer) : null, tap: !spaceHeld && e.button === 0 ? r.action : null };
  }
  else if (r?.drawing) {
    const win = r.drawing, p = drawingPoint(win, pointer);
    if (win.data.tool === "pan" || spaceHeld || e.button === 1) gesture = { kind: "pan", id: e.pointerId, win, x: pointer.fx, y: pointer.fy, cx: win.data.camera.x, cy: win.data.camera.y };
    else if (win.data.tool === "text") { rememberDrawing(win); drawCaret = { win, ...p, startX: p.x }; }
    else { rememberDrawing(win); guard(() => drawAt(win, p)); if (win.data.tool !== "stamp") gesture = { kind: "draw", id: e.pointerId, win, last: p }; }
  } else if (r?.creative) { const w = r.creative; guard(() => creative.pointer(w, "down", creativePoint(w, pointer))); gesture = { kind: "creative", id: e.pointerId, win: w }; }
  else if (r?.program) { const w = r.program; jobs.pointer(w.data.jobId, w.data.guestId, pointer.x - r.x, pointer.y - r.y); }
  else if (r?.action) guard(r.action);
  else if (!r) { manager.focused = null; selectedFolder = null; }
  if (gesture) try { stage.setPointerCapture(e.pointerId); } catch {}
  changed(); persist();
});
listen(stage, "pointermove", e => {
  const woke = (e.movementX || e.movementY || !lastClient || lastClient.x !== e.clientX || lastClient.y !== e.clientY) && wake(e);
  cursorVisible = e.pointerType !== "touch";
  const old = pointer; lastClient = { x: e.clientX, y: e.clientY }; recalculatePointer();
  if (woke || login.active && gesture?.kind !== "selection") { if (old?.x !== pointer?.x || old?.y !== pointer?.y) changed(); return; }
  if (navigationTouches.has(e.pointerId)) {
    navigationTouches.set(e.pointerId, { x: e.clientX, y: e.clientY, win: gesture?.win });
    if (gesture?.kind === "pinch") { pinchView(); return; }
  }
  if (gesture && gesture.id === e.pointerId) {
    const p = pointer ?? screen.relative(e.clientX, e.clientY);
    if (gesture.kind === "help-scroll") {
      if (dialog?.id === gesture.dialogId) { dialog.scroll = clamp(Math.round(gesture.scroll + gesture.y - p.fy), 0, dialog.helpMaxScroll); changed(); }
      return;
    }
    const dx = p.fx - gesture.x, dy = p.fy - gesture.y;
    if (gesture.kind === "window") gesture.win.bounds = manager.fit({ ...gesture.bounds, x: gesture.bounds.x + dx, y: gesture.bounds.y + dy });
    else if (gesture.kind === "resize") { gesture.win.maximized = false; gesture.win.bounds = resizeWindowBounds(gesture.bounds, gesture.direction, dx, dy, manager.area); }
    else if (gesture.kind === "icon") folderPositions.set(gesture.folder, { x: Math.round(gesture.origin.x + dx), y: Math.round(gesture.origin.y + dy) });
    else if (gesture.kind === "pan") { const cam = gesture.win.data.camera; cam.x = gesture.cx - dx / cam.zoom; cam.y = gesture.cy - dy / cam.zoom; }
    else if (gesture.kind === "view-pan") {
      if (Math.hypot(dx, dy) > .35) gesture.moved = true;
      if (gesture.moved) { restoreView(gesture.win, gesture.view); panViewport(gesture.win, dx, dy); }
    }
    else if (gesture.kind === "touch-draw") {
      const g = gesture, win = g.win;
      if (!g.started && Math.hypot(dx, dy) > .35) {
        if (win.data.tool === "text") { g.kind = "view-pan"; g.moved = true; restoreView(win, g.view); panViewport(win, dx, dy); }
        else { rememberDrawing(win); drawAt(win, g.last); g.started = true; }
      }
      if (g.started && win.data.tool !== "stamp") {
        const to = pointer && ui.hit(pointer.x, pointer.y)?.drawing === win ? drawingPoint(win, pointer) : null;
        if (to) { guard(() => g.last ? drawLine(win, g.last, to) : drawAt(win, to)); g.last = to; }
        else g.last = null;
      }
    }
    else if (gesture.kind === "touch-scroll") { const delta = p.fy - gesture.y; if (Math.abs(delta) > 0.4) gesture.moved = true; if (gesture.moved) gesture.model?.set(Math.round(gesture.scroll - delta)); }
    else if (gesture.kind === "selection") { const to = selectionIndex(gesture.region, p); editor.setSelectionRange(Math.min(gesture.anchor, to), Math.max(gesture.anchor, to)); updateSelection(); }
    else if (gesture.kind === "creative") guard(() => creative.pointer(gesture.win, "move", creativePoint(gesture.win, p)));
    else if (gesture.kind === "draw") {
      const to = pointer && ui.hit(pointer.x, pointer.y)?.drawing === gesture.win ? drawingPoint(gesture.win, pointer) : null;
      if (to) { guard(() => gesture.last ? drawLine(gesture.win, gesture.last, to) : drawAt(gesture.win, to)); gesture.last = to; }
      else gesture.last = null;
    }
    changed(); return;
  }
  const creativeRegion = pointer ? ui.hit(pointer.x, pointer.y) : null;
  if (hoverCreative && creativeRegion?.creative !== hoverCreative) creative.pointer(hoverCreative, "hover", null);
  hoverCreative = creativeRegion?.creative ?? null;
  if (hoverCreative) creative.pointer(hoverCreative, "hover", creativePoint(hoverCreative, pointer));
  if(e.pointerType!=='touch')menus.hover(pointer,ui);
  if (old?.x !== pointer?.x || old?.y !== pointer?.y || pointerRegion(old)?.resizeDirection !== pointerRegion(pointer)?.resizeDirection) {
    const r = pointer ? ui.hit(pointer.x, pointer.y) : null;
    dockHover = r?.appId ?? null;
    changed("pointer");
  }
});
function release(e) {
  if (keyboard.pointerId === e.pointerId) keyboard.release();
  if (gesture?.id === e.pointerId || gesture?.kind === "pinch" && navigationTouches.has(e.pointerId)) {
    const g = gesture;
    if (e.type === "pointerup") {
      if (g.kind === "touch-scroll" && !g.moved) guard(g.double && g.region.open ? g.region.open : g.region.action ?? (() => {}));
      if (g.kind === "view-pan" && !g.moved && g.tap) guard(g.tap);
      if (g.kind === "touch-draw" && !g.started) {
        const win = g.win; rememberDrawing(win);
        if (win.data.tool === "text") drawCaret = { win, ...g.last, startX: g.last.x };
        else guard(() => drawAt(win, g.last));
      }
    }
    endGesture();
  }
  if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId);
}
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) listen(stage, type, release);
listen(stage, "pointerleave", () => { if (hoverCreative) creative.pointer(hoverCreative, "hover", null); hoverCreative = null; if (!gesture) { pointer = null; lastClient = null; dockHover = null; tooltips.dismiss(); changed(); } });
listen(stage, "contextmenu", e => {
  e.preventDefault(); if (wake(e) || login.active || performance.now() < wakeGuardUntil) return; menus.input='pointer';
  lastClient = { x: e.clientX, y: e.clientY }; recalculatePointer(); stage.focus();
  const r = pointer ? ui.hit(pointer.x, pointer.y) : null;
  if (dialog) return;
  if (r?.appId) {
    const app = r.appId, wins = manager.ordered().filter(w => dockApp(w) === app);
    menu([{ label: "New window", action: () => openApp(app) }, ...wins.map(w => ({ label: (w.minimized ? "_ " : "") + w.title, action: () => { manager.restore(w, iconRect(app), settings.minimize); changed(); } })), { label: "Quit " + applications.find(a => a.id === app).name, disabled: !wins.length, action: () => quitApp(app) }]);
  } else if (r?.win && ["files","trash"].includes(r.win.app)) { if (r.fileEntry && !files.selected(r.win).some(e=>e.id===r.fileEntry.id)) files.select(r.win,r.fileEntry); manager.focus(r.win); menu(files.menu(r.win)); }
  else if (r?.desktopItem || r?.desktopBackground) {manager.focused=null;if(r.desktopItem)selectedFolder=r.desktopItem.id;else selectedFolder=null;menu([{label:"Open Desktop folder",action:()=>openPath(fs.desktopPath)},...files.menu(desktopFileContext())]);}
  else if (r?.chatMessage) menu([{ label: "Copy message", action: () => guard(() => navigator.clipboard.writeText(r.chatMessage.body)) }]);
  else if (r?.win) menu([{ label: "Minimize", action: () => { manager.minimize(r.win, iconRect(dockApp(r.win)), settings.minimize); changed(); persist(); } }, { label: r.win.maximized ? "Restore" : "Maximize", action: () => { manager.maximize(r.win); changed(); persist(); } }, { label: "Close", action: () => closeWindow(r.win) }]);
  else menu(applications.map(app => ({ label: app.name, action: () => activateApp(app.id) })));
});
listen(stage, "wheel", e => {
  e.preventDefault(); if (wake(e) || login.active || performance.now() < wakeGuardUntil) return; tooltips.dismiss();
  lastClient = { x: e.clientX, y: e.clientY }; recalculatePointer();
  if (dialog?.kind === "help") {
    if (pointer && ui.hit(pointer.x, pointer.y)?.id.startsWith("dialog-")) scrollHelp(Math.sign(e.deltaY) * 3);
    return;
  }
  if (dialog?.kind === "search") {
    if (pointer && ui.hit(pointer.x, pointer.y)?.id.startsWith("dialog-")) { dialog.selected = clamp(dialog.selected + Math.sign(e.deltaY), 0, Math.max(0, dialog.results.length - 1)); changed(); }
    return;
  }
  if (dialog?.kind === "file-picker") return;
  if (!pointer || dialog || clockOpen || gesture) return;
  const delta = wheelPixels(e, stage.clientHeight);
  const r = ui.hit(pointer.x, pointer.y), win = r?.win;
  if (menus.opened) menus.scroll(delta.y,pointer,ui);
  else if (r?.viewport) {
    const view = r.viewport;
    if (e.ctrlKey || e.metaKey || e.altKey) setViewportZoom(view, viewportZoom(view) * wheelZoomFactor(delta.y), viewportLocal(view, pointer));
    else panViewport(view, -delta.x / screen.cellWidth, -delta.y / screen.cellHeight);
  } else if (win && scrollingApps.includes(win.app)) scrollWindow(win, Math.sign(delta.y) * 3);
  changed(); persist();
}, { passive: false });
listen(window, "blur", () => { keyboard.release(); blockedKeys.clear(); spaceHeld = false; spaceUsed = false; composing = false; endGesture(); menus.close(); pointer = null; lastClient = null; dockHover = null; cursorVisible = false; tooltips.dismiss(); changed(); });
listen(stage, "keydown", e => {
  if (e.key === "Tab") ui.keyboardFocus = true;
  if (blockedKeys.has(e.code || e.key)) { e.preventDefault(); return; }
  if (wake(e)) return;
  tooltips.dismiss(); changed();
  const key = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey, active = manager.active;
  if (login.active) {
    if (composing || e.isComposing || e.keyCode === 229) return;
    if (e.key === "Escape" && !mod && !e.altKey) {
      e.preventDefault();
      if (!e.repeat) { blockedKeys.add(e.code || e.key); returnToSaver(); }
      return;
    }
    if (!["ready", "checking"].includes(login.state) || !ui.controls().length) { e.preventDefault(); return; }
    const control = ui.controls().find(r => r.id === ui.focus);
    if (e.key === "Enter") {
      e.preventDefault();
      if (!e.repeat && !mod && !e.altKey) {
        blockedKeys.add(e.code || e.key);
        if (control?.inputToggle || control?.loginBack || control?.loginUser) guard(control.action); else submitLogin();
      }
    } else if (e.code === "Space" && !mod && !e.altKey && (control?.inputToggle || control?.loginBack || control?.loginUser)) {
      e.preventDefault(); if (!e.repeat) { blockedKeys.add(e.code || e.key); guard(control.action); }
    } else if (e.key === "Tab") {
      e.preventDefault(); const controls = ui.controls(), index = controls.findIndex(r => r.id === ui.focus);
      const next = controls[(index + (e.shiftKey ? -1 : 1) + controls.length) % controls.length];
      stopEditing(); ui.focus = next?.id; if (next?.input) activateInput(next);
    } else if (e.target !== editor || e.key === "F10" || e.altKey || mod && !["a", "c", "v", "x", "z", "y"].includes(key)) e.preventDefault();
    return;
  }
  if (isSearchShortcut(e)) { e.preventDefault(); openSearch(); return; }
  if (dialog) {
    if (composing || e.isComposing) return;
    if (dialog.kind === "file-picker" && filePicker.key(dialog, e, e.target === editor && !!fieldEdit)) return;
    if (dialog.busy) { e.preventDefault(); return; }
    if (dialog.kind === "help" && !mod && !e.altKey && ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(e.key)) {
      e.preventDefault();
      scrollHelp(e.key === "Home" ? -Infinity : e.key === "End" ? Infinity : (e.key.endsWith("Up") ? -1 : 1) * (e.key.startsWith("Page") ? dialog.helpPage : 1)); return;
    }
    if (dialog.kind === "search" && ["ArrowUp", "ArrowDown", "PageUp", "PageDown"].includes(e.key)) {
      e.preventDefault(); const step = e.key.startsWith("Page") ? 6 : 1, direction = e.key.endsWith("Up") ? -1 : 1;
      dialog.selected = clamp(dialog.selected + direction * step, 0, Math.max(0, dialog.results.length - 1));
      if (dialog.results.length && e.target !== editor) ui.focus = "dialog-result-" + dialog.selected;
      return;
    }
    if (dialog.kind === "search" && e.key === "Enter") {
      e.preventDefault(); if (mod || e.altKey) return;
      const focused = ui.controls().find(r => r.id === ui.focus);
      if (focused?.action) guard(focused.action);
      else if (dialog.results.length) guard(submitDialog);
      return;
    }
    if (e.key === "Escape") { e.preventDefault(); dismissDialog(); return; }
    if (e.key === "Tab") {
      e.preventDefault(); const controls = ui.controls(), i = controls.findIndex(r => r.id === ui.focus);
      const next = controls[(i + (e.shiftKey ? -1 : 1) + controls.length) % controls.length];
      stopEditing(); ui.focus = next?.id;
      if (dialog.kind === "search" && next?.id.startsWith("dialog-result-")) dialog.selected = Number(next.id.slice("dialog-result-".length));
      if (next?.input) activateInput(next); return;
    }
    if (e.key === "Enter") {
      e.preventDefault(); if (mod || e.altKey) return;
      if (e.target === editor && fieldEdit?.dialogId === dialog.id) { const submit = dialog.kind === "file-picker" ? fieldEdit.submit : submitDialog; stopEditing(); if(submit)guard(submit); }
      else { const r = ui.controls().find(r => r.id === ui.focus); if (r?.input) activateInput(r); else if (r?.action) guard(r.action); }
      return;
    }
    const editingDialog = e.target === editor && fieldEdit?.dialogId === dialog.id;
    if (!editingDialog || e.key === "F10" || e.altKey || mod && !["a", "c", "v", "x", "z", "y"].includes(key)) e.preventDefault();
    return;
  }
  if (clockOpen) {
    e.preventDefault();
    if (e.key === "Escape") { clockOpen = false; ui.focus = "bar-clock"; }
    else if (e.key === "Tab") { const controls = ui.controls().filter(r => r.id.startsWith("clock-popup-")), i = controls.findIndex(r => r.id === ui.focus); ui.focus = controls[(i + (e.shiftKey ? -1 : 1) + controls.length) % controls.length]?.id; }
    else if (e.key === "Enter") { const r = ui.controls().find(r => r.id === ui.focus && r.id.startsWith("clock-popup-")); if (r?.action) guard(r.action); }
    return;
  }
  if (e.code === "Space" && !mod && !e.altKey && ui.controls().find(r => r.id === ui.focus)?.inputToggle) { e.preventDefault(); if (!e.repeat) guard(ui.controls().find(r => r.id === ui.focus).action); return; }
  if (e.altKey && e.key === "Enter") { e.preventDefault(); if (!e.repeat) guard(fullscreen); return; }
  if (mod && key === "s") { e.preventDefault(); if (isCreative(active?.app)) guard(()=>creative.save(active,e.shiftKey)); else if (["code", "notebook"].includes(active?.app)) guard(() => saveCode(active,e.shiftKey)); else if (active?.app === "draw") guard(() => saveDrawing(active,e.shiftKey)); else saveSession(); return; }
  if (mod && key === "o") { e.preventDefault(); guard(openFileDialog); return; }
  if (mod && e.key === "Enter" && active?.app === "code") { e.preventDefault(); guard(() => runCode(active)); return; }
  if (e.key === "Escape") { e.preventDefault(); if (clockOpen) { clockOpen = false; ui.focus = "bar-clock"; } else if (menus.opened) menus.close(); else stopEditing(); drawCaret = null; return; }
  if (e.target === editor && fieldEdit) {
    if (e.key === "Tab") {
      e.preventDefault(); if (fieldEdit.code) { editor.setRangeText("  ", editor.selectionStart, editor.selectionEnd, "end"); editor.dispatchEvent(new Event("input")); }
      else if (fieldEdit.terminal) { editor.value = fieldEdit.terminal.data.shell.complete(editor.value); editor.setSelectionRange(editor.value.length, editor.value.length); editor.dispatchEvent(new Event("input")); }
      else {
        const controls = ui.controls(), i = controls.findIndex(r => r.id === fieldEdit.id);
        const next = controls[(i + (e.shiftKey ? -1 : 1) + controls.length) % controls.length];
        stopEditing(); ui.focus = next?.id; if (next?.input) activateInput(next);
      } return;
    }
    if (fieldEdit.terminal && ["ArrowUp", "ArrowDown"].includes(e.key)) {
      e.preventDefault(); const d = fieldEdit.terminal.data; d.historyIndex = clamp(d.historyIndex + (e.key === "ArrowUp" ? -1 : 1), 0, d.shell.history.length);
      editor.value = d.shell.history[d.historyIndex] ?? ""; fieldEdit.value = editor.value; d.command = editor.value; editor.setSelectionRange(editor.value.length, editor.value.length); updateSelection(); return;
    }
    if (e.ctrlKey && key === "c" && fieldEdit.terminal) { e.preventDefault(); stopFor(fieldEdit.terminal); fieldEdit.terminal.data.command = ""; editor.value = ""; updateSelection(); return; }
    if (e.key === "Enter" && fieldEdit.chatComposer && !e.shiftKey) { e.preventDefault(); if (fieldEdit.submit) guard(fieldEdit.submit); return; }
    if (e.key === "Enter" && !fieldEdit.multiline) { e.preventDefault(); const submit = fieldEdit.submit; stopEditing(); if (submit) guard(submit); persist(); return; }
    return;
  }
  if(!active && !menus.opened && (mod||["F2","Delete","Backspace"].includes(e.key)) && files.key(desktopFileContext(),e))return;
  if (["files","trash"].includes(active?.app) && !menus.opened && (e.key !== "Enter" || !ui.controls().find(r=>r.id===ui.focus)?.action || ui.controls().find(r=>r.id===ui.focus)?.fileEntry) && files.key(active,e)) return;
  if (menus.key(e.key, ui)) { e.preventDefault(); persist(); return; }
  if (menus.opened) return;
  if (e.key === "F10") { e.preventDefault(); menu(menuGroups()[0].items, 0, 1, 'bar-Computer', 'keyboard'); return; }
  if (mod && key === "n") { e.preventDefault(); guard(() => openApp(active?.app === "program" ? "files" : active?.app ?? "files")); return; }
  if (e.ctrlKey && key === "c" && active) { e.preventDefault(); stopFor(active); return; }
  if (mod && key === "z" && active?.app === "draw") { e.preventDefault(); if (e.shiftKey) redoDrawing(active); else undoDrawing(active); return; }
  if (["PageDown", "PageUp"].includes(e.key) && active && ui.regions.some(r => r.win === active && r.scrollView?.primary && r.scrollView.models.y?.max > 0)) { e.preventDefault(); scrollWindow(active, e.key === "PageDown" ? 1 : -1, true); return; }
  if (active?.app === "calculator" && !mod && !e.altKey) {
    if (/^[0-9.+*/%()^\-]$/.test(e.key) || e.key === "Backspace") { e.preventDefault(); active.data.expression = e.key === "Backspace" ? active.data.expression.slice(0, -1) : (active.data.expression + e.key).slice(0, 512); ui.focus = null; return; }
    if (e.key === "Enter" && !ui.focus) { e.preventDefault(); evaluateCalculator(active, changed); return; }
  }
  if (isCreative(active?.app) && !mod && !e.altKey) {
    if (creative.key(active, e.key)) { e.preventDefault(); persist(); return; }
    if (e.code === "Space" && ui.focus === active.id + "-field") { e.preventDefault(); if (!e.repeat) guard(() => creative.toggle(active)); return; }
  }
  if (e.key === "Tab") {
    e.preventDefault(); const controls = ui.controls(), i = controls.findIndex(r => r.id === ui.focus);
    const next = controls[(i + (e.shiftKey ? -1 : 1) + controls.length) % controls.length];
    ui.focus = next?.id; if (next?.win) manager.focus(next.win); if (next?.input) activateInput(next); return;
  }
  if (drawCaret?.win === active && active?.app === "draw" && active.data.tool === "text") {
    if (e.key === "Enter") { e.preventDefault(); drawCaret.x = drawCaret.startX; drawCaret.y++; }
    else if (e.key === "Backspace") { e.preventDefault(); active.data.cells.delete(`${--drawCaret.x},${drawCaret.y}`); }
    else if (e.key.startsWith("Arrow")) { e.preventDefault(); drawCaret.x += e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; drawCaret.y += e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0; }
    else if (e.key.length === 1 && !mod) { e.preventDefault(); if (/^[\x20-\x7e]$/.test(e.key)) active.data.cells.set(`${drawCaret.x++},${drawCaret.y}`, { c: e.key, color: theme.accent }); }
    active.data.dirty = true; changed(); persist(); return;
  }
  if (viewportApps.includes(active?.app) && active.data.canvas && !mod && !e.altKey) {
    if (["+", "=", "-", "_"].includes(e.key)) { e.preventDefault(); changeZoom(active, viewportZoom(active) * (["+", "="].includes(e.key) ? 1.2 : 1 / 1.2)); return; }
    if (e.key === "Home") { e.preventDefault(); centerViewport(active); changed(); persist(); return; }
    if (e.key.startsWith("Arrow")) { e.preventDefault(); panViewport(active, e.key === "ArrowRight" ? -5 : e.key === "ArrowLeft" ? 5 : 0, e.key === "ArrowDown" ? -3 : e.key === "ArrowUp" ? 3 : 0); changed(); persist(); return; }
  }
  if (e.key === "Enter") {
    e.preventDefault(); const r = ui.regions.find(r => r.id === ui.focus);
    if (r?.input) activateInput(r); else if (r) guard(r.open ?? r.action ?? (() => {})); else if (selectedFolder) guard(() => openPath(fs.findById(selectedFolder).path)); persist(); return;
  }
  if (e.code === "Space") { if (!e.repeat) spaceUsed = false; spaceHeld = true; e.preventDefault(); }
  if (active?.app === "draw" && ["b", "e", "s", "t", "v"].includes(key)) { active.data.tool = { b: "brush", e: "erase", s: "stamp", t: "text", v: "pan" }[key]; persist(); }
  if (!active && ["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.key)) {e.preventDefault();const items=desktopItems(),index=items.findIndex(i=>i.id===selectedFolder),delta=e.key==="ArrowUp"||e.key==="ArrowLeft"?-1:1,item=items[(index+delta+items.length)%items.length];if(item){selectedFolder=item.id;ui.focus=item.regionId;}}

});
// Read-only native inputs suppress the OS keyboard. Apply their normal editing
// defaults here, after the application's existing shortcut/submit handlers.
listen(stage, 'keydown', e => {
  if (e.defaultPrevented || e.target !== editor || !editor.readOnly || !fieldEdit || fieldEdit.disabled || composing || e.isComposing || idle.state !== 'active' || login.active && login.state !== 'ready') return;
  const edit = keyboardEdit(editor.value, editor.selectionStart, editor.selectionEnd, editor.selectionDirection, e.key, { shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, multiline: fieldEdit.multiline, maxLength: editor.maxLength });
  if (!edit) return;
  e.preventDefault(); const previous = editor.value; editor.value = edit.value; editor.setSelectionRange(edit.start, edit.end, edit.direction);
  if (previous !== edit.value) editor.dispatchEvent(new Event('input'));
  updateSelection(); idle.activity();
});
listen(stage, "keyup", e => {
  blockedKeys.delete(e.code || e.key);
  if (login.active) return;
  if (e.code !== "Space") return;
  if (spaceHeld && !spaceUsed && !fieldEdit && !menus.opened && !dialog && manager.active?.app === "effects") {
    const d = manager.active.data; d.paused = !d.paused;
    if (d.paused) d.frozen = time - d.epoch; else d.epoch = time - (d.frozen ?? 0);
    changed(); persist();
  }
  spaceHeld = false; spaceUsed = false;
});
listen(stage, "paste", e => {
  if (login.active && (login.state !== "ready" || e.target !== editor)) { e.preventDefault(); return; }
  if (dialog && e.target !== editor) { e.preventDefault(); return; }
  if (e.target === editor || !drawCaret || manager.active !== drawCaret.win) return;
  e.preventDefault(); const w = drawCaret.win, text = e.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n").replace(/\t/g, "  ");
  if (text.length > 8192 || /[^\x20-\x7e\n]/.test(text) || text.length + w.data.layers.reduce((n, l) => n + l.cells.size, 0) > 60_000) { message("Paste up to 8 KB of printable ASCII within the drawing limit."); return; }
  rememberDrawing(w);
  text.split("\n").forEach((line, dy) => [...line].slice(0, 512).forEach((c, dx) => w.data.cells.set(`${drawCaret.x + dx},${drawCaret.y + dy}`, { c, color: theme.accent })));
  changed(); persist();
});
for (const type of ["fullscreenchange", "webkitfullscreenchange"]) listen(document, type, resize);
listen(document, "visibilitychange", () => { lastNow = performance.now(); if (document.hidden) { keyboard.release(); dockHover = null; dockMotion.reset(); suspendCreativeMedia(); } else if (idle.state !== "saver") idle.activity(); changed(); });
listen(window, "pagehide", saveSession);
listen(window, "storage", e => {
  if (e.key !== accountStorageKey && e.key !== null) return;
  try {
    account.reload(e.key === null ? null : e.newValue); accountDrafts = new WeakMap();
    if (fieldEdit?.account) stopEditing();
    if (login.active) showLogin();
    else { login.username = account.username; message("Account updated in another page."); }
    changed();
  } catch { message("Account update could not be read. Existing account retained."); }
});
function animate(now) {
  raf = 0;
  if (disposed) return;
  screen.refreshDpr();
  const elapsed = document.hidden ? 0 : Math.min(0.1, (now - lastNow) / 1000); lastNow = now; if (!login.active || !manager.reducedMotion) time += elapsed;
  if (!document.hidden) {
    const old = idle.state; idle.tick(now, login.active || account.pending || !!gesture || !!scrollbars?.active || composing);
    if (old === "active" && idle.state !== "active") suspendCreativeMedia();
    for (const w of manager.windows) {
      if (isCreative(w.app)) {
        if (w.minimized || w.transition?.to === 0) { creative.audio.silence(w.id); if (["orchestra", "constellation", "postcards", "pads", "wires"].includes(w.app)) w.data.paused = true; if (w.app === "pads") w.data.loop = w.data.recording = false; }
        else if (!login.active && idle.state === "active") creative.tick(w, elapsed);
      }
      if (w.app === "photobooth") {
        const camera = photoCameras.get(w.id);
        if (camera && (w.minimized || w.transition?.to === 0) && ["camera", "pending"].includes(camera.mode)) camera.stop();
        else if (camera && !w.minimized && !login.active && idle.state === "active" && camera.update(now, time)) { dirty = true; pointerOnly = false; }
      }
    }
    if (old !== idle.state || idle.state === "warning" && Math.floor(now / 1000) !== Math.floor((now - elapsed * 1000) / 1000)) { dirty = true; pointerOnly = false; }
    if (tooltips.update(ui, cursorVisible ? pointer : null, now, !!gesture || !!scrollbars?.active || !!fieldEdit || login.active || idle.state !== "active" || !!dialog)) { dirty = true; pointerOnly = false; }
    const dynamic = idle.state === "saver" || login.active && !manager.reducedMotion || !login.active && manager.windows.some(w => !w.minimized && (w.app === "effects" && !w.data.paused || idle.state === "active" && isCreative(w.app) && creative.needsAnimation(w) || idle.state === "active" && w.app === "photobooth" && ["camera", "demo"].includes(photoCameras.get(w.id)?.mode)));
    if (keyboard.animating || login.animating || dockMotion.active || manager.animating || launchEffects.length || dynamic && Math.floor(now / 33) !== Math.floor((now - elapsed * 1000) / 33) || Math.floor(now / 1000) !== Math.floor((now - elapsed * 1000) / 1000)) { dirty = true; pointerOnly = false; }
    if (dirty && (!pointerOnly || dynamic || !renderPointer(now))) render(now);
  }
  if (document.hidden) return;
  const continuous = keyboard.animating || login.animating || login.active && !manager.reducedMotion || manager.animating || idle.state === "saver" || !login.active && (dockMotion.active || launchEffects.length || manager.windows.some(w => !w.minimized && (w.app === "effects" && !w.data.paused || idle.state === "active" && isCreative(w.app) && creative.needsAnimation(w) || idle.state === "active" && w.app === "photobooth" && ["camera", "demo"].includes(photoCameras.get(w.id)?.mode))));
  if (!raf && continuous) raf = requestAnimationFrame(animate);
  else if (!raf) {
    let wait = 1000 - Date.now() % 1000;
    if (idle.enabled && !login.active && idle.state === "active") wait = Math.min(wait, idle.lastActivity + idle.idleSeconds * 1000 - now);
    if (tooltips.current && !tooltips.visible && tooltips.suppressed !== tooltips.current.key) wait = Math.min(wait, tooltips.current.readyAt - now);
    wakeTimer = setTimeout(changed, Math.max(10, wait));
  }
}
function dispose() { if (disposed) return; saveSession(); disposed = true; dialog?.onDismiss?.(dialog); dialog=null; cancelAnimationFrame(raf); clearTimeout(wakeTimer); clearTimeout(saveTimer); events.abort(); keyboard.dispose(); mobileViewport.dispose(); chat.dispose(); music.dispose(); creative.dispose(); for (const camera of photoCameras.values()) camera.dispose(); photoCameras.clear(); jobs?.dispose(); fs?.dispose(); for (const w of manager?.windows ?? []) w.surface?.dispose(); manager?.finishClosing(); scrollbars?.dispose(); screen.dispose(); cursor.dispose(); login.dispose(); account.dispose(); accountDrafts = new WeakMap(); textEditor.remove(); passwordEditor.remove(); semantics.remove(); live.remove(); fileInput.remove(); audioInput.remove(); }

function filesChanged(change) {
  refreshSearch();
  const remap=path=>{if(typeof path!=="string")return path;for(const move of change?.moves??[])if(path===move.from||path.startsWith(move.from+"/"))return move.to+path.slice(move.from.length);return path;};
  if(selectedFolder && parentPath(fs.findById(selectedFolder)?.path??"/")!==fs.desktopPath)selectedFolder=null;
  for(const id of folderPositions.keys())if(!fs.findById(id))folderPositions.delete(id);
  for (const w of manager?.windows ?? []) {
    const d=w.data, document=["code","notebook","draw"].includes(w.app)||isCreative(w.app), oldPath=d.path;
    if(document) {
      const byId=d.fileId&&fs.findById(d.fileId), moved=remap(oldPath);
      if(byId && !fs.isTrash(byId.path))d.path=byId.path;
      else if(moved && !fs.isTrash(moved))d.path=moved;
      const e=fs.stat(d.path), valid=e?.type==="file"&&!fs.isTrash(d.path);
      if(d.fileId && (!valid || e.id!==d.fileId || e.version!==d.fileVersion)) {
        if(!d.dirty && valid && ["code","notebook"].includes(w.app) && e.content.length<=128000) {
          d.text=e.content;documentRef(w);
          if(fieldEdit?.win===w) {editor.value=d.text;fieldEdit.value=d.text;}
        } else {d.externalChanged=true;if(["code","notebook","draw"].includes(w.app))d.dirty=true;}
      }
    } else if(d.path) {d.path=remap(d.path);if(["files","trash"].includes(w.app)){while(d.path!=="/" && fs.stat(d.path)?.type!=="dir")d.path=parentPath(d.path);if(oldPath!==d.path){d.location=d.path;d.history=[d.path];d.historyIndex=0;}}}
    d.sourcePath=remap(d.sourcePath); if(d.folder)d.folder=remap(d.folder);
    if(d.captures)d.captures=d.captures.map(c=>({...c,path:remap(c.path)})).filter(c=>fs.stat(c.path)&&!fs.isTrash(c.path));
    if(w.app==="terminal") {d.shell.cwd=remap(d.shell.cwd);while(d.shell.cwd!=="/"&&(fs.stat(d.shell.cwd)?.type!=="dir"||fs.isTrash(d.shell.cwd)))d.shell.cwd=parentPath(d.shell.cwd);}
  }
  if(dialog?.kind==="file-picker") {const oldFolder=dialog.folder;dialog.folder=remap(dialog.folder);if(fs.stat(dialog.folder)?.type!=="dir"||fs.isTrash(dialog.folder)){dialog.folder="/";dialog.selected=null;dialog.scroll=0;}if(oldFolder!==dialog.folder)dialog.location=dialog.folder;}
  const paths=change?.paths?.filter(path=>fs.stat(path)?.type==="file"&&!fs.isTrash(path));
  const full=(change?.removed?.length??0)>0 || (change?.moves?.length??0)>0 || !paths;
  const update=full?{type:"files",files:Object.fromEntries(fs.snapshot({activeOnly:true}).filter(([,e])=>e.type==="file").map(([path,e])=>[path,e.content]))}:{type:"file-updates",files:paths.map(path=>[path,fs.read(path)])};
  for(const job of jobs?.jobs??[])if(job.status==="running")job.worker.postMessage(update);
  changed();persist();
}
listen(window,"focus",()=>{ if(fs&&!disposed)guard(()=>fs.refresh()); });
listen(document,"visibilitychange",()=>{if(!document.hidden&&fs&&!disposed)guard(()=>fs.refresh());});
try { fs = new VirtualFileSystem({ onChange: filesChanged }); await fs.ready; }
catch (error) { fs?.dispose(); fs = new VirtualFileSystem({ adapter: new MemoryFiles(), onChange: filesChanged }); await fs.ready; message("Temporary session: browser storage could not open. Export files before leaving. " + error.message); }
scrollbars = new GridScrollbars({ stage, ui: () => ui, point: (x, y, event) => {
  lastClient = { x, y }; cursorVisible = event?.pointerType !== "touch"; recalculatePointer(); idle.activity(); return pointer ?? screen.relative(x, y);
}, changed, cellWidth: () => screen.cellWidth, cellHeight: () => screen.cellHeight,
blocked: () => disposed || login.active || !!gesture || menus.opened || clockOpen || idle.state !== "active" || composing,
beforeScroll: () => tooltips.dismiss(),
beforeStart: region => { endGesture(); stopEditing(); tooltips.dismiss(); if (region.win) manager.focus(region.win); } });
ui.invalidate = () => { changed(); persist(); };
manager = new WindowManager(workArea(), { reducedMotion: !settings.motion });
jobs = new ProgramJobs({ fs, palette: () => theme, command: programCommand, changed });
try { await screen.setTypography({ font: settings.font, size: settings.characterSize, weight: settings.fontWeight }); }
catch (error) { message(error.message); try { await screen.setTypography(defaultTypography); } catch { /* Keep a usable system-monospace display if all bundled files are unavailable. */ } }
await screen.display.configure(settings.display);
if (screen.display.status) message(screen.display.status);
if (stored?.version === 1 && Array.isArray(stored.windows)) {
  for (const entry of stored.windows.slice(0, restoredWindowLimit)) try {
    if (!entry.bounds || !["x", "y", "width", "height"].every(k => Number.isFinite(entry.bounds[k])) || entry.bounds.width <= 0 || entry.bounds.height <= 0) continue;
    const data={...entry.data}; if(data.dirty && !data.fileId){data.fileId=null;data.fileVersion=null;}
    if(entry.app==="draw" && !data.dirty && fs.stat(data.path)?.type==="file") {try {const e=fs.stat(data.path),saved=JSON.parse(e.content);if(saved.version!==1||saved.type!=="drawing")throw Error("Invalid drawing");drawingLayers(saved);Object.assign(data,saved,{path:data.path,fileId:e.id,fileVersion:e.version});}catch {data.dirty=true;}}
    if(["code","notebook"].includes(entry.app) && !data.dirty && fs.stat(data.path)?.type === "file") {const e=fs.stat(data.path);data.text=e.content;data.fileId=e.id;data.fileVersion=e.version;}
    const win = openApp(entry.app, data, { bounds: entry.bounds, animate: false, title: entry.title });
    win.maximized = !!entry.maximized; if (win.maximized) win.bounds = { ...workArea() };
    if (entry.restoreBounds && ["x", "y", "width", "height"].every(k => Number.isFinite(entry.restoreBounds[k]))) win.restoreBounds = manager.fit(entry.restoreBounds);
    for (const key of ["preferredBounds", "preferredRestoreBounds"]) if (entry[key] && ["x", "y", "width", "height"].every(k => Number.isFinite(entry[key][k]) && Math.abs(entry[key][k]) <= 1e6) && entry[key].width > 0 && entry[key].height > 0) win[key] = { ...entry[key] };
    if (!win.maximized) win.bounds = manager.fit(win.preferredBounds);
    win.layoutBounds = { ...win.bounds }; if (win.restoreBounds) win.layoutRestoreBounds = { ...win.restoreBounds };
    win.minimized = !!entry.minimized; win.visibility = win.minimized ? 0 : 1;
  } catch {}
  for(const entry of Array.isArray(stored.folders)?stored.folders:[])if(Array.isArray(entry)&&typeof entry[0]==="string"&&Number.isFinite(entry[1]?.x)&&Number.isFinite(entry[1]?.y)){const item=fs.findById(entry[0])??desktopItems().find(i=>i.shortcut&&i.label===entry[0]);if(item)folderPositions.set(item.id,entry[1]);}
} else {
  if (!initialApp) {
    openApp("files", { path: "/" }, { bounds: screen.cols >= 90 ? { x: 23, y: 5, width: 72, height: 24 } : undefined, animate: false });
    if (screen.cols >= 90) openApp("terminal", {}, { bounds: { x: 55, y: 20, width: 70, height: 16 }, animate: false });
  }
}
if (initialApp) {
  const existing = manager.ordered().filter(win => win.app === initialApp).at(-1);
  if (existing) { existing.minimized = false; existing.visibility = 1; manager.focus(existing); }
  else openApp(initialApp, {}, { animate: false });
}
if (manager.active?.minimized) manager.nextFocus(manager.active);
saverEffect = effects[Math.floor(Math.random() * effects.length)].id; saverStart = time;
if (account.error) message(account.error);
login.open(performance.now()); stage.focus({ preventScroll: true });
render();
if (upgradingPreferences || migratedSession || promotingIdleDefaults) saveSession();
window.bufferComputer = { settings, chat, keyboard, mobileViewport, fs, files, desktopItems, desktopFileContext, filePicker, pickFile, openFileDialog, saveDocument, saveCode, saveCodeAs, saveDrawing, manager, jobs, music, creative, photoCameras, photoCamera, capturePhoto, applications, idle, account, login, screen, buffer, renderStats, ui, dockMotion, scrollbars, menus, tooltips, cursor, openApp, openPath, activateApp, openSearch, render, setSetting, saveSession, startSaver, fullscreen, runCode, closeWindow, dispose, get pointer() { return pointer; }, get idleState() { return idle.state; }, get screensaverEffect() { return idle.state === "saver" || login.active ? saverEffect : null; }, get dialog() { return dialog; } };
if (!raf) raf = requestAnimationFrame(animate);
if (import.meta.hot) import.meta.hot.dispose(dispose);
