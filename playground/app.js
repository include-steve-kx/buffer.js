import "./style.css";
import {
  LayerStack,
  History,
  Automaton,
  patterns,
  rules,
  parseRLE,
  parseRLEDocument,
  parseAsciiAsset,
  decodeAsciiFile,
  machines,
  machineReferences,
  sprites,
  themes,
  applyTheme,
} from "../src/index.js";
import { effectFrame, effects } from "../src/effects.js";
import { WorldCamera } from "../src/camera2d.js";
import { TerminalScreen, fontWeights } from "../src/terminal.js";
import { fonts, fontById, defaultTypography, resolveTypography, restoredTypography } from "../src/fonts.js";
import { TextUI, arrowBitmap } from "./text-ui.js";
import { DesktopCursor, cursorForInteraction } from "./cursor.js";
import { GridMenus } from "./menus.js";
import { GridTooltips } from "./tooltips.js";
import { wrapHelp } from "../src/help.js";
import { workspaceHelp, helpPanels } from "./help-topics.js";
import { GridScrollbars, scrollPane } from "./scrollbars.js";
import { editorPointIndex } from "../src/text-viewport.js";
import { displayDefaults, displaySettings } from "../src/display-model.js";
import { displayEffectItems } from "./display-controls.js";
import { preferenceDefaults, preferencesRevision, upgradePreferences, menuPaddingPx } from "../src/preferences.js";
import { wheelPixels, wheelZoomFactor } from "../src/view-gestures.js";
import { windowShadowRadius } from "../src/shadows.js";
import { topWindowAt, windowPointerRegion, windowResizeDirection, resizeWindowBounds } from "../src/window-interaction.js";
const stage = document.getElementById("stage");
const cursor = new DesktopCursor();
const events = new AbortController();
const listen = (target, type, callback, options = {}) =>
  target.addEventListener(type, callback, {
    ...options,
    signal: events.signal,
  });
const state = {
  mode: "effects",
  effect: "interference",
  theme: preferenceDefaults.theme,
  tool: "interact",
  paused: false,
  speed: 8,
  effectSpeed: 1,
  text: "0123456789",
  brush: "#",
  sprite: "robot",
  pattern: "glider",
  rotation: 0,
  flipX: false,
  grid: true,
  activeLayer: "Drawing",
  inspector: true,
  wheelZoom: false,
  characterSize: preferenceDefaults.characterSize,
  font: preferenceDefaults.font,
  fontWeight: preferenceDefaults.fontWeight,
  effectEnabled: true,
  simulationEnabled: true,
  display: { ...displayDefaults },
};
let dirty = true,
  time = 0,
  lastTime = performance.now(),
  lastScene = 0,
  stepClock = 0,
  raf = 0,
  disposed = false,
  frameCount = 0,
  renderMs = 0,
  simulationMs = 0,
  saveTimer,
  notice = null,
  noticeUntil = 0;
let cursorVisible = false;
let pointer = null,
  lastClient = null,
  gesture = null,
  spaceHeld = false,
  spaceUsed = false,
  fieldEdit = null,
  caret = null,
  activeWindow = null;
const pointers = new Map(),
  windows = new Map();
let windowSerial = 0;
let scrollbars;
const camera = new WorldCamera();
const screen = new TerminalScreen(stage, { menuPadding: menuPaddingPx, onResize: () => (dirty = true), onDisplayChange: () => { endGesture(); recalculatePointer(); tooltips.reset(); dirty = true; } });
const buffer = screen.buffer,
  ui = new TextUI(buffer),
  menus = new GridMenus(() => (dirty = true), { beforeOpen: cancelMenuGesture }),
  tooltips = new GridTooltips();
screen.onRendererChange = info => { if (info.fallbackReason) message("WebGL unavailable; using HTML. " + info.fallbackReason); };
const editor = document.createElement("textarea");
editor.className = "terminal-input";
editor.setAttribute("aria-label", "Edit selected text field");
editor.spellcheck = false;
stage.append(editor);
const controlTree = document.createElement("div");
controlTree.className = "terminal-accessibility";
controlTree.setAttribute("role", "group");
controlTree.setAttribute("aria-label", "Application controls");
stage.append(controlTree);
const accessible = document.createElement("div");
accessible.className = "terminal-accessibility";
accessible.setAttribute("aria-live", "polite");
stage.append(accessible);
const layers = new LayerStack(),
  automaton = new Automaton();
const background = layers.add("Background", { zIndex: 0 }),
  field = layers.add("Dynamic effect", { zIndex: 10 }),
  life = layers.add("Automaton", { zIndex: 10 }),
  art = layers.add("Sprites", { zIndex: 20 }),
  drawing = layers.add("Drawing", { zIndex: 30 }),
  reaction = layers.add("Click waves", { zIndex: 40 }),
  preview = layers.add("Stamp preview", { zIndex: 50 });
let theme = applyTheme(stage, state.theme);
const pulses = [];
const history = new History(
  () => ({
    art: art.snapshot(),
    drawing: drawing.snapshot(),
    simulation: automaton.snapshot(),
    effectEnabled: state.effectEnabled,
    simulationEnabled: state.simulationEnabled,
    visibility: [field.visible, life.visible],
    pulses: pulses.map((p) => ({ ...p })),
    extraLayers: layers.layers.filter((l) => ![art, drawing, preview].includes(l))
      .map((l) => [l.name, l.snapshot()]),
  }),
  (s) => {
    state.paused = true;
    art.restore(s.art);
    drawing.restore(s.drawing);
    automaton.restore(s.simulation);
    state.effectEnabled = s.effectEnabled;
    state.simulationEnabled = s.simulationEnabled;
    pulses.splice(0, pulses.length, ...s.pulses.map((p) => ({ ...p })));
    for (const [name, cells] of s.extraLayers) layers.get(name)?.restore(cells);
    [field.visible, life.visible] = s.visibility;
    persist();
    dirty = true;
  },
);
const bounds = () => ({
  x: 0,
  y: 1,
  width: screen.cols,
  height: Math.max(1, screen.rows - 1),
});
function resize() {
  tooltips.reset();
  screen.measure();
  camera.setBounds(bounds());
  recalculatePointer();
  dirty = true;
}
function recalculatePointer() {
  pointer = lastClient ? screen.point(lastClient.x, lastClient.y) : null;
}
function worldAt(point = pointer) {
  if (!point) return null;
  const p = camera.screenToWorld(
    point.fx ?? point.x + 0.5,
    point.fy ?? point.y + 0.5,
  );
  return {
    x: Math.floor(p.x),
    y: Math.floor(p.y),
    fx: p.x,
    fy: p.y,
    sx: point.x,
    sy: point.y,
  };
}
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem("buffer-js-desktop-v4", JSON.stringify(project()));
    } catch {
      message("Storage full. Export a JSON copy.");
    }
  }, 450);
}
function message(text) {
  notice = String(text);
  noticeUntil = performance.now() + 4500;
  accessible.textContent = notice;
  dirty = true;
}
function guard(fn) {
  try {
    const result = fn();
    return result?.catch ? result.catch(e => { message(e.message ?? String(e)); return null; }) : result;
  } catch (e) {
    state.paused = true;
    message(e.message ?? String(e));
  }
}
function edit(fn) {
  history.begin();
  guard(fn);
  history.commit();
  persist();
  dirty = true;
}
function setTheme(id) {
  if (!themes[id]) return;
  theme = applyTheme(stage, id);
  state.theme = id;
  persist();
  dirty = true;
}
function setMode(mode) {
  if (!["effects", "automata"].includes(mode)) return;
  state.mode = mode;
  syncExperiments();
  inspector.scroll = 0;
  state.tool = mode === "automata" ? "stamp" : "interact";
  stepClock = 0;
  if (mode === "automata" && state.simulationEnabled && !automaton.cells.size) seedWorld();
  persist();
  dirty = true;
}
function setEffect(id) {
  if (!effects.some((e) => e.id === id)) return;
  state.effect = id;
  state.effectEnabled = true;
  setMode("effects");
}
function syncExperiments() {
  field.visible = state.mode === "effects" && state.effectEnabled;
  life.visible = state.mode === "automata" && state.simulationEnabled;
}
function enableSimulation() {
  state.simulationEnabled = true;
  syncExperiments();
}
function clearContent(kind) {
  edit(() => {
    if (kind === "drawing" || kind === "all") drawing.clear();
    if (kind === "sprites" || kind === "all") art.clear();
    if (kind === "machines" || kind === "all") {
      automaton.clear();
      state.simulationEnabled = false;
      life.visible = false;
      stepClock = 0;
    }
    if (kind === "effect" || kind === "all") {
      state.effectEnabled = false;
      field.visible = false;
    }
    if (kind === "waves" || kind === "all") pulses.length = 0;
    if (kind === "all") {
      for (const layer of layers.layers) layer.clear();
      // A stamp preview is a tool affordance; leave the cleared stage empty.
      setTool("interact");
    }
  });
}
const isFullscreen = () => !!(document.fullscreenElement ?? document.webkitFullscreenElement);
async function toggleFullscreen() {
  tooltips.dismiss();
  try {
    if (isFullscreen()) {
      const exit = document.exitFullscreen ?? document.webkitExitFullscreen;
      if (!exit) throw new Error("Fullscreen is unavailable in this browser.");
      await exit.call(document);
    } else {
      const enter = stage.requestFullscreen ?? stage.webkitRequestFullscreen;
      if (!enter) throw new Error("Fullscreen is unavailable in this browser.");
      await enter.call(stage);
    }
  } catch (error) {
    message("Could not change fullscreen. " + (error.message ?? "Try the browser's fullscreen control."));
  }
  dirty = true;
}
for (const event of ["fullscreenchange", "webkitfullscreenchange"])
  listen(document, event, () => {
    endGesture();
    menus.close();
    resize();
  });
function setTool(tool) {
  state.tool = tool;
  caret = null;
  dirty = true;
}
function pause() {
  state.paused = !state.paused;
  stepClock = 0;
  persist();
  dirty = true;
}
function setRule(id) {
  edit(() => {
    enableSimulation();
    automaton.clear();
    automaton.setRule(id);
    seedWorld();
  });
  state.pattern =
    automaton.rule.kind === "wire"
      ? "wire"
      : automaton.rule.kind === "elementary"
        ? "single"
        : "glider";
  dirty = true;
}
function seedWorld() {
  enableSimulation();
  if (automaton.rule.kind === "wire")
    automaton.stamp(patterns.find((p) => p.id === "wire").cells, -14, -4);
  else if (automaton.rule.kind === "elementary") automaton.set(0, -12);
  else if (automaton.rule.kind !== "ant") {
    for (const [id, x, y] of [
      ["gun", -42, -9],
      ["pulsar", 2, -7],
      ["glider", -16, 12],
    ])
      automaton.stamp(patterns.find((p) => p.id === id).cells, x, y);
  }
}
function selectSprite(id) {
  state.sprite = id;
  setMode("effects");
  setTool("stamp");
  persist();
}
function rotate() {
  state.rotation = (state.rotation + 1) % 4;
  dirty = true;
}
function transformedPattern() {
  return (
    patterns.find((p) => p.id === state.pattern) ?? patterns[0]
  ).cells.map(([x, y, s]) => {
    if (state.flipX) x = -x;
    for (let i = 0; i < state.rotation; i++) [x, y] = [-y, x];
    return [x, y, s];
  });
}
function stampAt(p) {
  if (state.mode === "automata") {
    const selected = patterns.find((p) => p.id === state.pattern);
    if (
      selected?.rule &&
      new Automaton(selected.rule).rule.rule !== automaton.rule.rule
    )
      throw new Error("Choose the pattern rule before stamping.");
    enableSimulation();
    automaton.stamp(
      (patterns.find((p) => p.id === state.pattern) ?? patterns[0]).cells,
      p.x,
      p.y,
      { rotation: state.rotation, flipX: state.flipX },
    );
  } else
    art.sprite(
      p.x,
      p.y,
      sprites.find((s) => s.id === state.sprite),
      { rotation: state.rotation, flipX: state.flipX, color: theme.accent },
    );
}
function drawAt(p) {
  if (state.mode === "automata") {
    if (state.tool !== "erase") enableSimulation();
    automaton.set(p.x, p.y, state.tool === "erase" ? 0 : 1);
  } else {
    const layer = layers.get(state.activeLayer) ?? drawing;
    if (state.tool === "erase") layer.clearCell(p.x, p.y);
    else layer.set(p.x, p.y, { c: state.brush, color: theme.accent });
  }
}
function interpolate(a, b, fn) {
  let x = a.x,
    y = a.y,
    dx = Math.abs(b.x - x),
    dy = -Math.abs(b.y - y),
    sx = x < b.x ? 1 : -1,
    sy = y < b.y ? 1 : -1,
    e = dx + dy;
  for (let n = 0; n < 20000; n++) {
    fn({ x, y });
    if (x === b.x && y === b.y) break;
    const e2 = 2 * e;
    if (e2 >= dy) {
      e += dy;
      x += sx;
    }
    if (e2 <= dx) {
      e += dx;
      y += sy;
    }
  }
}
function zoom(value, point = null) {
  camera.zoomAt(value, point?.fx, point?.fy);
  recalculatePointer();
  persist();
  dirty = true;
}
function setCharacterSize(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 10 || n > 24)
    throw new Error("Use a character size from 10 to 24 pixels.");
  return setTypography({ size: n });
}
function setTypography(patch) { const pending = screen.setTypography(patch); dirty = true; return pending.then(result => { dirty = true; if (result) persist(); return result; }); }
function setFont(font) { return setTypography({ font }); }
async function setDisplayEffects(value) {
  const next = displaySettings(value, state.display);
  endGesture(); tooltips.reset();
  state.display = next; await screen.display.configure(next);
  recalculatePointer(); dirty = true; persist();
  if (screen.display.status) message(screen.display.status);
}
function setFontWeight(value) {
  const weight = Number(value);
  return setTypography({ weight });
}
function loadMachine(id) {
  const machine = machines.find((m) => m.id === id);
  if (!machine) return;
  edit(() => {
    setMode("automata");
    automaton.clear();
    automaton.setRule(machine.rule);
    enableSimulation();
    automaton.stamp(machine.cells, 0, 0);
    state.paused = true;
    state.tool = "interact";
    state.pattern = machine.rule === "wireworld" ? "wire" : "glider";
  });
  const xs = machine.cells.map((c) => c[0]),
    ys = machine.cells.map((c) => c[1]);
  camera.x = (Math.min(...xs) + Math.max(...xs) + 1) / 2;
  camera.y = (Math.min(...ys) + Math.max(...ys) + 1) / 2;
  camera.zoom = Math.max(
    0.25,
    Math.min(
      2,
      camera.bounds.width / (Math.max(...xs) - Math.min(...xs) + 12),
      camera.bounds.height / (Math.max(...ys) - Math.min(...ys) + 10),
    ),
  );
  windows.delete("machines");
  recalculatePointer();
  message(machine.name + " loaded. Space runs / pauses.");
  persist();
  dirty = true;
}
function addAsciiAsset(text, options = {}) {
  if (sprites.filter((s) => s.imported).length >= 50)
    throw new Error("At most 50 imported artworks are supported.");
  const asset = parseAsciiAsset(text, {
    ...options,
    id: "imported-" + crypto.randomUUID(),
  });
  sprites.push(asset);
  selectSprite(asset.id);
  persist();
  dirty = true;
  message(
    asset.ansiStripped
      ? "Artwork added; terminal control/color codes were removed."
      : "Artwork added. Click the world to stamp.",
  );
  return asset;
}
function artworkFile(win) {
  const file = document.createElement("input");
  file.type = "file";
  file.hidden = true;
  file.accept = ".txt,.asc,.nfo,.ans,text/plain";
  stage.append(file);
  file.onchange = async () => {
    try {
      const f = file.files?.[0];
      if (!f) return;
      win.art = decodeAsciiFile(await f.arrayBuffer());
      win.name = f.name.replace(/\.[^.]+$/, "");
      dirty = true;
    } catch (e) {
      message(e.message);
    } finally {
      file.remove();
    }
  };
  file.addEventListener("cancel", () => file.remove(), { once: true });
  file.click();
}
function home() {
  camera.home();
  persist();
  dirty = true;
}
function randomSeed() {
  edit(() => {
    enableSimulation();
    let seed = 1337 + automaton.generation;
    for (let y = -12; y <= 12; y++)
      for (let x = -24; x <= 24; x++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        if (seed / 4294967296 < 0.28)
          automaton.set(Math.floor(camera.x) + x, Math.floor(camera.y) + y, 1);
      }
  });
}
function project() {
  return {
    version: 4,
    preferencesRevision,
    state: { ...state, display: { ...state.display } },
    view: { x: camera.x, y: camera.y, zoom: camera.zoom },
    layers: { art: art.snapshot(), drawing: drawing.snapshot() },
    automaton: automaton.snapshot(),
    customPatterns: patterns.filter((p) => p.id.startsWith("custom-")),
    customSprites: sprites.filter((s) => s.imported),
  };
}
function importProject(data) {
  if (
    ![1, 2, 3, 4].includes(data?.version) ||
    !data.state ||
    !data.layers ||
    !data.view
  )
    throw new Error("Choose a valid desktop JSON project.");
  const s = data.state;
  const fontSize = s.characterSize ?? 16;
  if (!Number.isInteger(fontSize) || fontSize < 10 || fontSize > 24)
    throw new Error("Character size must be from 10 to 24 pixels.");
  const fontWeight = s.fontWeight ?? fontById(s.font ?? defaultTypography.font)?.defaultWeight ?? 300;
  const display = displaySettings(s.display);
  const typography = resolveTypography({ font: s.font ?? defaultTypography.font, size: fontSize, weight: fontWeight });
  const customSprites = data.customSprites ?? [];
  if (!Array.isArray(customSprites) || customSprites.length > 50)
    throw new Error("At most 50 imported artworks are supported.");
  const validatedSprites = customSprites.map((asset, i) => {
    if (!asset?.id?.startsWith("imported-") || typeof asset.art !== "string")
      throw new Error("Invalid artwork data.");
    return parseAsciiAsset(asset.art, { ...asset, id: asset.id });
  });
  if (
    new Set(validatedSprites.map((s) => s.id)).size !== validatedSprites.length
  )
    throw new Error("Duplicate artwork identifiers.");
  if (
    !themes[s.theme] ||
    !effects.some((e) => e.id === s.effect) ||
    !["effects", "automata"].includes(s.mode)
  )
    throw new Error("Project settings are invalid.");
  if (
    ![data.view.x, data.view.y, data.view.zoom].every(Number.isFinite) ||
    Math.abs(data.view.x) > 1e12 ||
    Math.abs(data.view.y) > 1e12 ||
    data.view.zoom < 0.25 ||
    data.view.zoom > 8
  )
    throw new Error("Project view is invalid.");
  for (const entries of [data.layers.art, data.layers.drawing]) {
    if (!Array.isArray(entries) || entries.length > 60000)
      throw new Error("Layer exceeds 60,000 cells.");
    for (const [id, cell] of entries) {
      if (
        typeof id !== "string" ||
        !/^(-?\d+),(-?\d+)$/.test(id) ||
        !cell ||
        typeof cell !== "object"
      )
        throw new Error("Invalid authored cell.");
      for (const key of ["c", "color", "backgroundColor"])
        if (
          cell[key] != null &&
          (typeof cell[key] !== "string" || cell[key].length > 120)
        )
          throw new Error("Invalid cell value.");
    }
  }
  const check = new Automaton();
  check.restore(data.automaton);
  const custom = data.customPatterns ?? [];
  if (!Array.isArray(custom) || custom.length > 50)
    throw new Error("Too many imported patterns.");
  for (const p of custom)
    if (
      !p.id?.startsWith("custom-") ||
      !Array.isArray(p.cells) ||
      p.cells.length > 60000 ||
      !p.cells.every(
        (c) =>
          Array.isArray(c) && c.length === 3 && c.every(Number.isSafeInteger),
      )
    )
      throw new Error("Invalid custom pattern.");
  for (const p of custom) if (p.rule) new Automaton(p.rule);
  Object.assign(state, {
    mode: s.mode,
    effect: s.effect,
    theme: s.theme,
    tool: ["interact", "brush", "erase", "stamp", "text", "pan"].includes(
      s.tool,
    )
      ? s.tool
      : "interact",
    paused: !!s.paused,
    speed: Math.max(1, Math.min(30, Number(s.speed) || 8)),
    effectSpeed: Math.max(0.1, Math.min(3, Number(s.effectSpeed) || 1)),
    text: String(s.text ?? "0123456789").slice(0, 120),
    brush: [...String(s.brush ?? "#")][0] ?? "#",
    sprite: [...sprites.filter((s) => !s.imported), ...validatedSprites].some(
      (p) => p.id === s.sprite,
    )
      ? s.sprite
      : "robot",
    pattern: s.pattern,
    rotation: ((Math.floor(Number(s.rotation) || 0) % 4) + 4) % 4,
    flipX: !!s.flipX,
    grid: !!s.grid,
    activeLayer: ["Drawing", "Sprites"].includes(s.activeLayer)
      ? s.activeLayer
      : s.activeLayer === "art"
        ? "Sprites"
        : "Drawing",
    inspector: s.inspector !== false,
    wheelZoom: !!s.wheelZoom,
    display,
    effectEnabled: s.effectEnabled !== false,
    simulationEnabled: s.simulationEnabled !== false,
  });
  for (let i = sprites.length - 1; i >= 0; i--)
    if (sprites[i].imported) sprites.splice(i, 1);
  sprites.push(...validatedSprites);
  if (data.version < 4 && state.text === "BUFFER.JS") state.text = "0123456789";
  for (let i = patterns.length - 1; i >= 0; i--)
    if (patterns[i].id.startsWith("custom-")) patterns.splice(i, 1);
  patterns.push(
    ...custom.map((p) => ({
      ...p,
      name: String(p.name ?? "Imported RLE").slice(0, 60),
      group: "Imported",
    })),
  );
  if (!patterns.some((p) => p.id === state.pattern)) state.pattern = "glider";
  art.restore(data.layers.art);
  drawing.restore(data.layers.drawing);
  automaton.restore(data.automaton);
  camera.x = data.view.x;
  camera.y = data.view.y;
  camera.zoom = data.view.zoom;
  screen.display.configure(state.display);
  camera.setBounds(bounds());
  recalculatePointer();
  theme = applyTheme(stage, state.theme);
  syncExperiments();
  dirty = true;
  return setTypography(typography).catch(error => { message("Project loaded. " + error.message); return null; });
}
function exportProject() {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(project(), null, 2)], {
      type: "application/json",
    }),
  );
  const a = document.createElement("a");
  a.hidden = true;
  a.href = url;
  a.download = "character-desktop.json";
  stage.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function importFile() {
  const file = document.createElement("input");
  file.type = "file";
  file.hidden = true;
  file.accept = ".json,application/json";
  stage.append(file);
  file.onchange = async () => {
    try {
      const f = file.files?.[0];
      if (!f) return;
      if (f.size > 8e6)
        throw new Error("Choose a JSON file smaller than 8 MB.");
      const importedFont = await importProject(JSON.parse(await f.text()));
      history.undoStack = [];
      history.redoStack = [];
      persist();
      if (importedFont) message("Imported.");
    } catch (e) {
      message(e.message);
    } finally {
      file.remove();
    }
  };
  file.click();
}
const themeItems = () =>
  Object.entries(themes).map(([id, t]) => ({
    label: t.name,
    checked: () => state.theme === id,
    action: () => setTheme(id),
  }));
const effectItems = () =>
  effects.map((e) => ({
    label: e.name,
    checked: () => state.effect === e.id,
    action: () => setEffect(e.id),
  }));
const ruleItems = () =>
  rules.map((r) => ({
    label: r.name,
    checked: () => automaton.rule.id === r.id,
    action: () => {
      setMode("automata");
      setRule(r.id);
    },
  }));
const patternItems = () =>
  patterns.map((p) => ({
    label: p.name,
    checked: () => state.pattern === p.id,
    action: () => {
      if (p.rule && new Automaton(p.rule).rule.rule !== automaton.rule.rule)
        edit(() => {
          automaton.clear();
          automaton.setRule(p.rule);
        });
      state.pattern = p.id;
      setTool("stamp");
      persist();
    },
  }));
const fontWeightItems = () => fontById(state.font).weights.map(value => ({
  label: `${fontWeights[value]} (${value})`,
  checked: () => state.fontWeight === value,
  action: () => setFontWeight(value),
}));
const fontItems = () => fonts.map(font => ({ label: font.name, tooltip: font.note, checked: () => state.font === font.id, action: () => setFont(font.id) }));
const sep = { separator: true };
const clearItems = () => [
  { label: "Clear drawing", tooltip: "Erase the Drawing layer. Undo restores it.", action: () => clearContent("drawing") },
  { label: "Clear sprites", tooltip: "Remove placed sprites; keep the sprite library. Undo restores placements.", action: () => clearContent("sprites") },
  { label: "Clear machines & circuits", tooltip: "Clear all cellular automata, machines and circuits, including cells outside the view. Undo restores them.", action: () => clearContent("machines") },
  { label: "Clear dynamic effect", tooltip: "Remove the current text or 3D effect. Choose an effect or Restart to bring it back.", action: () => clearContent("effect") },
  { label: "Clear click waves", tooltip: "Remove click ripples without changing your drawing or experiment.", action: () => clearContent("waves") },
  sep,
  { label: "Clear all", tooltip: "Clear drawing, placed sprites, machines, circuits, effects and click waves. Keep settings and libraries. Undo restores the content.", action: () => clearContent("all") },
];
const menuGroups = [
  {
    label: "File",
    items: () => [
      {
        label: "New drawing",
        action: () =>
          edit(() => {
            art.clear();
            drawing.clear();
          }),
      },
      {
        label: "Save",
        shortcut: "Ctrl S",
        action: () => {
          persist();
          message("Saved.");
        },
      },
      { label: "Export JSON", action: exportProject },
      { label: "Import JSON", action: importFile },
      sep,
      {
        label: "Original 3D example",
        action: () => window.open(`${import.meta.env.BASE_URL}classic.html`, "_blank", "noopener"),
      },
    ],
  },
  {
    label: "Edit",
    items: () => [
      {
        label: "Undo",
        disabled: () => !history.undoStack.length,
        action: () => history.undo(),
      },
      {
        label: "Redo",
        disabled: () => !history.redoStack.length,
        action: () => history.redo(),
      },
      sep,
      { label: "Insert text", action: () => openWindow("text") },
      ...clearItems(),
    ],
  },
  {
    label: "View",
    items: () => [
      {
        label: "Controls",
        checked: () => state.inspector,
        action: () => {
          state.inspector = !state.inspector;
          persist();
        },
      },
      { label: "Layers", action: () => openWindow("layers") },
      { label: "Diagnostics", action: () => openWindow("debug") },
      {
        label: "Character size",
        children: () => [
          ...[10, 12, 13, 14, 16, 18, 20, 24].map((n) => ({
            label: n + " px",
            checked: () => state.characterSize === n,
            action: () => setCharacterSize(n),
          })),
          sep,
          { label: "Display settings", action: () => openWindow("display") },
        ],
      },
      { label: "Font", children: fontItems },
      { label: "Font weight", children: fontWeightItems },
      { label: "Renderer", children: () => ["webgl2", "html"].map(id => ({ label: id === "webgl2" ? "WebGL" : "HTML", checked: screen.rendererInfo.effective === id, action: () => guard(() => screen.setRenderer(id)), tooltip: screen.rendererInfo.fallbackReason || "Change presentation without resetting your work." })) },
      { label: "Display effects", children: () => displayEffectItems(state.display, value => guard(() => setDisplayEffects(value)), screen.display.status) },
      { label: "Display settings", action: () => openWindow("display") },
      sep,
      { label: "Zoom in", action: () => zoom(camera.zoom * 1.2) },
      { label: "Zoom out", action: () => zoom(camera.zoom / 1.2) },
      { label: "Zoom 100%", action: () => zoom(1) },
      { label: "Center world", action: home },
      { label: "Fullscreen", shortcut: "Alt Enter", checked: isFullscreen, action: toggleFullscreen,
        tooltip: "Toggle fullscreen. Shortcut: Alt / Option + Enter. Escape also exits fullscreen." },
      {
        label: "Wheel zooms",
        checked: () => state.wheelZoom,
        action: () => {
          state.wheelZoom = !state.wheelZoom;
          persist();
        },
      },
      {
        label: "Grid landmarks",
        checked: () => state.grid,
        action: () => {
          state.grid = !state.grid;
          persist();
        },
      },
    ],
  },
  {
    label: "Experiments",
    items: () => [
      { label: "Dynamic effects", children: effectItems },
      { label: "Cellular automata", children: ruleItems },
      { label: "Machines and circuits", action: () => openWindow("machines") },
    ],
  },
  {
    label: "Sprites",
    items: () => [
      { label: "Sprite library", action: () => openWindow("sprites") },
      { label: "Import ASCII artwork", action: () => openWindow("art-import") },
      sep,
      ...[...new Set(sprites.map((s) => s.category))].map((category) => ({
        label: category,
        children: () =>
          sprites
            .filter((s) => s.category === category)
            .map((s) => ({ label: s.name, action: () => selectSprite(s.id) })),
      })),
    ],
  },
  { label: "Theme", items: themeItems },
  {
    label: "Help",
    items: () => [
      { label: workspaceHelp(state).title + " help", action: () => openWorkspaceHelp() },
      { label: "Tools & panels", children: helpPanels.map(topic => ({ label: topic.title + " help", action: () => openWorkspaceHelp(topic.id) })) },
      { label: "Drawing API", action: () => openWindow("code") },
    ],
  },
];
function openWorkspaceHelp(panel = null) {
  stopEditing(); tooltips.dismiss(); endGesture(); openWindow("help");
  const win = windows.get("help");
  win.helpTopic = panel; win.title = workspaceHelp(state, panel).title + " help"; win.scroll = 0;
  accessible.textContent = win.title + ". " + workspaceHelp(state, panel).text;
}
function popup(id, items, r) {
  menus.open(items, r.x, r.y + 1);
  dirty = true;
}
function openWindow(id) {
  if (id === "controls") {
    state.inspector = true;
    dirty = true;
    return;
  }
  let win = windows.get(id);
  if (!win) {
    const titles = {
      sprites: "Sprites",
      layers: "Layers",
      debug: "Diagnostics",
      rule: "Rule / RLE",
      text: "Insert text",
      help: "Help",
      code: "Drawing API",
      display: "Display settings",
      "art-import": "Import ASCII artwork",
      machines: "Machines and circuits",
    };
    win = {
      id,
      title: titles[id] ?? id,
      x: Math.max(2, Math.floor(screen.cols * 0.12)),
      y: 5,
      w:
        id === "sprites"
          ? 64
          : id === "code"
            ? 70
            : id === "art-import"
              ? 68
              : id === "machines"
                ? 76
                : 54,
      h:
        id === "sprites"
          ? 35
          : id === "help"
            ? 28
            : id === "machines"
              ? 35
              : id === "art-import"
                ? 29
                : id === "display"
                  ? 26
                  : 22,
      scroll: 0,
      page: 0,
      z: ++windowSerial,
    };
    windows.set(id, win);
  }
  win.z = ++windowSerial;
  activeWindow = id;
  dirty = true;
  return win;
}
const inspector = {
  id: "controls",
  title: "Controls",
  x: null,
  y: 4,
  w: 36,
  h: 44,
  z: 0,
  scroll: 0,
};
let windowRects = [];
function windowGeometry(win) {
  const contentHeight = win.id === "controls" ? (state.mode === "effects" ? 33 : 44) : win.contentHeight;
  const w = Math.min(
      win.id === "controls" && !win.resized
        ? Math.max(24, Math.min(36, screen.cols - 12))
        : win.w,
      screen.cols - (win.resized ? 0 : 2),
    ),
    h = Math.min(
      win.id === "controls" && !win.resized ? (contentHeight ?? 32) + 7 : win.h,
      screen.rows - (win.resized ? 4 : 6),
    );
  if (w < 8 || h < 5) return;
  if (win.id === "help") {
    const topic = workspaceHelp(state, win.helpTopic);
    win.title = topic.title + " help"; win.helpLines = wrapHelp(topic.text, w - 4); win.contentHeight = win.helpLines.length;
  }
  const x = Math.max(
      0,
      Math.min(Math.round(win.x ?? screen.cols - w - 3), screen.cols - w),
    ),
    y = Math.max(2, Math.min(Math.round(win.y), screen.rows - h - 2));
  return { x, y, width: w, height: h, win };
}
function pointerRegion(point) {
  const region = point && ui.hit(point.x, point.y), win = region?.window ?? region?.dragWindow;
  const rect = win && windowGeometry(win);
  return rect ? windowPointerRegion(region, rect, win, point, screen.cellHeight) : region;
}
function drawWindow(win, paint, hoverWindow, active) {
  const rect = windowGeometry(win);
  if (!rect) return;
  const { x, y, width: w, height: h } = rect;
  const savedPointer = ui.pointer, savedFocus = ui.focus, savedOwner = ui.scrollOwner;
  ui.pointer = cursorVisible && hoverWindow === win && active === win && !windowResizeDirection(rect, pointer, screen.cellHeight) ? pointer : null;
  if (active !== win) ui.focus = null;
  ui.scrollOwner = win;
  if (win.id === "controls") win.contentHeight = state.mode === "effects" ? 33 : 44;
  windowRects.push(rect);
  ui.box(x, y, w, h);
  const title = ui.titleBar(x, y, w, win.title, { rightInset: 6 });
  ui.region("surface-" + win.id, win.title, x, y, w, h, null, {
    block: true,
    window: win,
  });
  ui.region("window-" + win.id, win.title, x + 1, y, w - 2, title.height, null, {
    dragWindow: win,
  });
  ui.button(
    "close-" + win.id,
    "[x]",
    x + w - 5,
    y,
    4,
    () => {
      if (win.id === "controls") state.inspector = false;
      else windows.delete(win.id);
      persist();
      dirty = true;
    },
    { bare: true, hoverOnly: true },
  );
  let top = y + 2;
  if (win.id === "controls") {
    const half = Math.floor((w - 4) / 2);
    ui.button(
      "effects-tab",
      "Effects",
      x + 2,
      top,
      half,
      () => setMode("effects"),
      { active: state.mode === "effects" },
    );
    ui.button(
      "automata-tab",
      "Automata",
      x + 2 + half,
      top,
      w - 4 - half,
      () => setMode("automata"),
      { active: state.mode === "automata" },
    );
    top += 3;
  }
  const pane = scrollPane(ui, "panel-" + win.id + "-scroll", win.title, { x: x + 1, y: top, width: w - 2, height: Math.max(1, y + h - 2 - top) }, {
    owner: win, primary: true, horizontal: win.id === "code",
    measure: width => {
      if (win.id === "help") { win.helpLines = wrapHelp(workspaceHelp(state, win.helpTopic).text, Math.max(1, width - 2)); win.contentHeight = win.helpLines.length; }
      else if (win.id === "controls") win.contentHeight = state.mode === "effects" ? 33 : 44;
      else if (win.id === "display") win.contentHeight = 22;
      else if (win.id === "art-import") win.contentHeight = 25;
      else if (win.id === "machines") win.contentHeight = machines.length * 4 + machineReferences.length * 3 + 5;
      else if (win.id === "sprites") {
        const columns = width - 2 >= 48 ? 3 : 2;
        const count = sprites.filter(s => (s.name + " " + s.category).toLowerCase().includes((win.query ?? "").toLowerCase())).length;
        win.contentHeight = 7 + Math.ceil(count / columns) * 8;
      }
      else if (win.id === "code") win.contentHeight = drawingApiExample.split("\n").length;
      else if (win.id === "layers") win.contentHeight = layers.layers.length * 2;
      else if (win.id === "rule") win.contentHeight = 14;
      else win.contentHeight ??= 17;
      return { width: win.id === "code" ? Math.max(...drawingApiExample.split("\n").map(l => l.length)) + 2 : width, height: win.contentHeight };
    }, get: axis => axis === "x" ? win.scrollX ?? 0 : win.scroll ?? 0,
    set: (axis, value) => { if (axis === "x") win.scrollX = value; else win.scroll = value; },
  }, (view, offset) => {
    rect.contentTop = view.y; rect.contentHeight = view.height;
    paint(view.x + 1 - offset.x, view.y - offset.y, Math.max(1, view.width - 2), view.height, rect);
  });
  rect.scrollView = pane.descriptor;
  ui.pointer = savedPointer; ui.focus = savedFocus; ui.scrollOwner = savedOwner;
}

function button(id, label, x, y, w, fn) {
  return ui.button(id, label, x, y, w, () => {
    guard(fn);
    dirty = true;
  });
}
function paintControls(x, y, w, h) {
  const start = y,
    half = Math.floor((w - 1) / 2);
  const pair = (id1, label1, fn1, id2, label2, fn2) => {
    button(id1, label1, x, y, half, fn1);
    button(id2, label2, x + half + 1, y, w - half - 1, fn2);
    y += 2;
  };
  const select = (id, label, items) => {
    let r;
    r = button(id, label + "  ▾", x, y++, w, () => popup(id, items(), r));
    y++;
  };
  const line = () => {
    ui.text(x, y++, "─".repeat(w));
    y++;
  };
  if (state.mode === "effects") {
    ui.text(x, y++, "Effect");
    select(
      "effect-choice",
      effects.find((e) => e.id === state.effect)?.name ?? "",
      effectItems,
    );
    ui.text(x, y++, "Text");
    ui.input("effect-text", "Effect text", state.text, x, y++, w, (v) => {
      state.text = v.slice(0, 120);
      persist();
      dirty = true;
    });
    y++;
    ui.text(x, y++, `Speed ${state.effectSpeed.toFixed(1)}x`);
    ui.slider(
      "effect-speed",
      "Effect speed",
      state.effectSpeed,
      0.1,
      3,
      x,
      y++,
      w,
      (v) => {
        state.effectSpeed = Math.round(v * 10) / 10;
        persist();
        dirty = true;
      },
    );
    y++;
    pair(
      "pause",
      state.paused ? "Resume" : "Ⅱ Pause",
      pause,
      "restart",
      "Restart",
      () => {
        time = 0;
        pulses.length = 0;
        state.effectEnabled = true;
        syncExperiments();
        persist();
      },
    );
    pair("clear-effect", "Clear effect", () => clearContent("effect"),
      "clear-all", "Clear all", () => clearContent("all"));
  } else {
    ui.text(x, y++, "Rule");
    select(
      "rule-choice",
      automaton.rule.name ?? automaton.rule.rule,
      ruleItems,
    );
    pair(
      "pause",
      state.paused ? "Run" : "Ⅱ Pause",
      pause,
      "step",
      "Step ▸",
      () => {
        state.paused = true;
        enableSimulation();
        automaton.step();
        persist();
      },
    );
    ui.text(
      x,
      y++,
      `Gen ${automaton.generation} · ${automaton.cells.size} cells`,
      theme.ink,
      theme.panel,
      w,
    );
    y++;
    ui.text(x, y++, `Steps / second ${state.speed}`);
    ui.slider(
      "step-rate",
      "Steps per second",
      state.speed,
      1,
      30,
      x,
      y++,
      w,
      (v) => {
        state.speed = Math.round(v);
        persist();
        dirty = true;
      },
    );
    y++;
    ui.text(x, y++, "Pattern");
    select(
      "pattern-choice",
      patterns.find((p) => p.id === state.pattern)?.name ?? "Glider",
      patternItems,
    );
    const pattern = transformedPattern();
    const minX = Math.min(...pattern.map((c) => c[0])),
      minY = Math.min(...pattern.map((c) => c[1]));
    ui.fill(x, y, w, 4, " ", theme.panel, theme.selected);
    for (const [px, py] of pattern)
      if (px - minX < w - 2 && py - minY < 4)
        ui.text(
          x + 1 + px - minX,
          y + py - minY,
          "@",
          theme.panel,
          theme.selected,
        );
    y += 5;
    pair(
      "rotate",
      `Rotate ${state.rotation * 90}°`,
      rotate,
      "flip",
      state.flipX ? "[x] Flip" : "Flip",
      () => (state.flipX = !state.flipX),
    );
    pair("random", "Random seed", randomSeed, "clear-life", "Clear machine", () =>
      clearContent("machines"),
    );
    button("custom-rule", "Rule / import RLE", x, y++, w, () =>
      openWindow("rule"),
    );
    y++;
  }
  line();
  ui.text(x, y++, "Drawing");
  y++;
  pair(
    "choose-sprites",
    w < 28 ? "Sprites" : `Sprites (${sprites.length})`,
    () => openWindow("sprites"),
    "show-layers",
    "Layers",
    () => openWindow("layers"),
  );
  ui.text(x, y++, "Brush character");
  ui.input("brush", "Brush character", state.brush, x, y++, w, (v) => {
    state.brush = [...v][0] ?? "#";
    persist();
  });
  y++;
  ui.text(
    x,
    y++,
    "Left: draw / stamp. Right: menu.",
    theme.ink,
    theme.panel,
    w,
  );
  ui.text(x, y++, "Wheel: pan. Ctrl + wheel: zoom.", theme.ink, theme.panel, w);
  ui.text(x, y++, "Space + drag: pan.", theme.ink, theme.panel, w);
  y++;
  line();
  ui.text(x, y++, "Palette");
  select("theme-choice", theme.name, themeItems);
  button(
    "switch-mode",
    state.mode === "effects"
      ? "Open cellular automata ▸"
      : "Open text effects ▸",
    x,
    y++,
    w,
    () => setMode(state.mode === "effects" ? "automata" : "effects"),
  );
  inspector.contentHeight = y - start + 1;
}
function paintExtra(win, x, y, w, h) {
  if (win.id === "display") {
    win.contentHeight = 22;
    ui.text(x, y, "Character size (font pixels)");
    button("character-smaller", "[-]", x, y + 2, 5, () =>
      setCharacterSize(Math.max(10, state.characterSize - 1)),
    );
    ui.text(x + 7, y + 2, String(state.characterSize) + " px");
    button("character-larger", "[+]", x + w - 5, y + 2, 5, () =>
      setCharacterSize(Math.min(24, state.characterSize + 1)),
    );
    win.size ??= String(state.characterSize);
    ui.input(
      "character-size",
      "Character size",
      win.size,
      x,
      y + 4,
      8,
      (v) => (win.size = v),
    );
    button(
      "character-apply",
      "Apply",
      x + 10,
      y + 4,
      Math.min(15, w - 10),
      () => setCharacterSize(Number(win.size)),
    );
    ui.text(x, y + 6, "Font");
    let fontChoice;
    fontChoice = button("font-family", fontById(state.font).name + "  ▾", x, y + 7, w,
      () => popup("font-family", fontItems(), fontChoice));
    ui.text(x, y + 9, "Font weight");
    let weightChoice;
    weightChoice = button(
      "font-weight",
      `${fontWeights[state.fontWeight]} (${state.fontWeight})  ▾`,
      x, y + 10, w,
      () => popup("font-weight", fontWeightItems(), weightChoice),
    );
    ui.text(
      x,
      y + 12,
      `Grid ${screen.cols} × ${screen.rows} cells`,
      theme.ink,
      theme.panel,
      w,
    );
    ui.text(
      x,
      y + 13,
      `Cell ${screen.cellWidth.toFixed(2)} × ${screen.cellHeight} px`,
      theme.ink,
      theme.panel,
      w,
    );
    ui.text(
      x,
      y + 14,
      `World zoom ${Math.round(camera.zoom * 100)}%`,
      theme.ink,
      theme.panel,
      w,
    );
    ui.wrap(
      x,
      y + 16,
      screen.typographyStatus || fontById(state.font).note,
      w,
      2,
    );
    button("display-effects", "Display effects", x, y + 18, w, () => popup("display-effects", displayEffectItems(state.display, value => guard(() => setDisplayEffects(value)), screen.display.status), ui.regions.find(r => r.id === "display-effects")));
    button("character-default", "Reset typography", x, y + 20, w, () => {
      win.size = "16";
      return setTypography(defaultTypography);
    });
  } else if (win.id === "art-import") {
    win.contentHeight = 25;
    win.name ??= "Imported artwork";
    win.source ??= "";
    win.art ??= "";
    ui.text(x, y, "Name");
    ui.input(
      "ascii-name",
      "Artwork name",
      win.name,
      x,
      y + 1,
      w,
      (v) => (win.name = v),
    );
    ui.text(x, y + 3, "Author / source credit");
    ui.input(
      "ascii-source",
      "Artwork source",
      win.source,
      x,
      y + 4,
      w,
      (v) => (win.source = v),
    );
    ui.text(x, y + 6, "Artwork (spaces and tabs are preserved)");
    ui.input(
      "ascii-art",
      "ASCII artwork",
      win.art,
      x,
      y + 7,
      w,
      (v) => (win.art = v),
      { multiline: true, height: 6 },
    );
    button("ascii-file", "Open .txt / .asc / .nfo", x, y + 14, w, () =>
      artworkFile(win),
    );
    button("ascii-add", "Add to sprite library", x, y + 16, w, () => {
      addAsciiAsset(win.art, { name: win.name, source: win.source });
      windows.delete(win.id);
    });
    button("ascii-archive", "Browse TEXTFILES archive", x, y + 18, w, () =>
      window.open(
        "http://artscene.textfiles.com/asciiart/",
        "_blank",
        "noopener",
      ),
    );
    ui.wrap(
      x,
      y + 20,
      "UTF-8 and CP437 text. ANSI control/color codes are removed. Keep source credits with imported artwork.",
      w,
      4,
    );
  } else {
    win.contentHeight = machines.length * 4 + machineReferences.length * 3 + 5;
    ui.text(x, y, "Runnable demonstrations");
    machines.forEach((machine, i) => {
      const sy = y + 2 + i * 4;
      button("machine-" + machine.id, machine.name, x, sy, w, () =>
        loadMachine(machine.id),
      );
      ui.text(
        x,
        sy + 1,
        machine.rule === "life" ? "B3/S23" : "Wireworld",
        theme.ink,
        theme.panel,
        w,
      );
      ui.text(x, sy + 2, machine.note, theme.ink, theme.panel, w);
    });
    const top = y + 3 + machines.length * 4;
    ui.text(x, top, "Large constructions: source / engine");
    machineReferences.forEach((ref, i) => {
      button("reference-" + i, ref.name + " ↗", x, top + 2 + i * 3, w, () =>
        window.open(ref.url, "_blank", "noopener"),
      );
      ui.text(x, top + 3 + i * 3, ref.requirement, theme.ink, theme.panel, w);
    });
  }
}
const drawingApiExample = "buffer.set(2, 3, '@', 'cyan');\nbuffer.draw();\n\nconst layer = layers.add('Notes',\n  { zIndex: 35 });\nlayer.writeText(4, 5, 'HELLO');\nlayer.sprite(10, 8, sprites[0]);\n\nlayer.clearCell(10, 8);\n\n// window.bufferDesktop";
function paintOther(win, x, y, w, h) {
  if (win.id === "help") {
    win.helpLines.forEach((line, i) => ui.text(x, y + i, line, undefined, undefined, w)); return;
  }
  if (["display", "art-import", "machines"].includes(win.id))
    return paintExtra(win, x, y, w, h);
  if (win.id === "sprites") {
    win.query ??= "";
    const matches = sprites.filter((s) =>
      (s.name + " " + s.category)
        .toLowerCase()
        .includes(win.query.toLowerCase()),
    );
    const columns = w >= 48 ? 3 : 2;
    ui.text(x, y, `${matches.length} sprites`, theme.ink, theme.panel, w);
    ui.text(x, y + 2, "Find");
    ui.input(
      "sprite-search",
      "Find sprites",
      win.query,
      x + 5,
      y + 2,
      w - 5,
      (v) => {
        win.query = v;
        win.page = 0; win.scroll = 0;
        dirty = true;
      },
    );
    const slot = Math.floor(w / columns);
    matches.forEach((sprite, i) => {
      const sx = x + (i % columns) * slot,
        sy = y + 4 + Math.floor(i / columns) * 8;
      if (ui.clip && (sy + 7 <= ui.clip.y || sy >= ui.clip.y + ui.clip.height)) return;
      const active = state.sprite === sprite.id,
        bg = active ? theme.selected : theme.panel,
        fg = active ? theme.panel : theme.ink;
      ui.fill(sx, sy, slot - 1, 7, " ", fg, bg);
      sprite.art
        .split("\n")
        .slice(0, 5)
        .forEach((line, j) => ui.text(sx, sy + j, line, fg, bg, slot - 1));
      ui.text(sx, sy + 5, sprite.name, fg, bg, slot - 1);
      const width =
          sprite.width ??
          Math.max(...sprite.art.split("\n").map((l) => l.length)),
        height = sprite.height ?? sprite.art.split("\n").length;
      ui.text(
        sx,
        sy + 6,
        `${width}×${height} ${sprite.category}`,
        fg,
        bg,
        slot - 1,
      );
      ui.region("sprite-" + sprite.id, sprite.name, sx, sy, slot - 1, 7, () =>
        selectSprite(sprite.id),
      );
    });
    const footer = y + 6 + Math.ceil(matches.length / columns) * 8;
    button("sprite-import", "Import ASCII", x, footer, Math.min(18, w), () =>
      openWindow("art-import"),
    );
    if (!matches.length)
      ui.text(x, y + 5, "No matching sprites.", theme.ink, theme.panel, w);
    const selected = sprites.find((p) => p.id === state.sprite);
    if (selected?.source)
      ui.text(
        x + 19,
        footer,
        selected.source,
        theme.ink,
        theme.panel,
        Math.max(0, w - 19),
      );
  } else if (win.id === "layers") {
    [...layers.layers].reverse().forEach((layer, i) => {
      const row = y + i * 2;
      button(
        "layer-" + layer.name,
        (layer.visible ? "[x] " : "[ ] ") + layer.name,
        x,
        row,
        w - 11,
        () => {
          layer.visible = !layer.visible;
        },
      );
      if (layer === drawing || layer === art)
        button(
          "active-" + layer.name,
          state.activeLayer === layer.name ? "Active" : "Edit",
          x + w - 10,
          row,
          10,
          () => {
            state.activeLayer = layer.name;
            setTool("brush");
          },
        );
    });
  } else if (win.id === "debug") {
    const lines = [
      `Cells      ${screen.cols} x ${screen.rows}`,
      `Spans      ${buffer.stats.spans}`,
      `Render     ${renderMs.toFixed(2)} ms`,
      `Simulation ${simulationMs.toFixed(2)} ms`,
      `Frames     ${frameCount}`,
      `Zoom       ${camera.zoom.toFixed(4)}`,
      `Center X   ${camera.x.toFixed(3)}`,
      `Center Y   ${camera.y.toFixed(3)}`,
      `Pointer    ${pointer ? `${pointer.x}, ${pointer.y}` : "-"}`,
      `World      ${worldAt() ? `${worldAt().x}, ${worldAt().y}` : "-"}`,
    ];
    lines.forEach((s, i) => ui.text(x, y + i, s, theme.ink, theme.panel, w));
  } else if (win.id === "text") {
    win.value ??= "HELLO, WORLD.";
    ui.text(x, y, "Text (newlines supported)");
    ui.input(
      "place-text",
      "Text to insert",
      win.value,
      x,
      y + 2,
      w,
      (v) => {
        win.value = v;
        dirty = true;
      },
      { multiline: true },
    );
    button("apply-text", "Insert on drawing layer", x, y + 5, w, () => {
      const p = caret ?? { x: Math.floor(camera.x), y: Math.floor(camera.y) };
      edit(() =>
        drawing.writeText(p.x, p.y, win.value, { color: theme.accent }),
      );
      windows.delete(win.id);
    });
  } else if (win.id === "rule") {
    win.rule ??= automaton.rule.rule;
    win.rle ??= "";
    ui.text(x, y, "B/S/C rule");
    ui.input(
      "custom-rule-value",
      "Custom rule",
      win.rule,
      x,
      y + 1,
      w,
      (v) => (win.rule = v),
    );
    button("apply-rule", "Apply rule", x, y + 3, w, () => {
      const check = new Automaton(win.rule.trim());
      edit(() => {
        enableSimulation();
        automaton.setRule(check.rule.rule);
      });
      setMode("automata");
    });
    ui.text(x, y + 6, "Life RLE pattern");
    ui.input("rle", "RLE pattern", win.rle, x, y + 7, w, (v) => (win.rle = v), {
      multiline: true,
    });
    ui.text(
      x,
      y + 10,
      "Header rule applies when different.",
      theme.ink,
      theme.panel,
      w,
    );
    button("apply-rle", "Load rule / stamp", x, y + 11, w, () => {
      const document = parseRLEDocument(win.rle);
      const cells = document.cells;
      const parsedRule = document.rule ? new Automaton(document.rule) : null;
      if (
        parsedRule &&
        cells.some(
          (c) =>
            c[2] >=
            (parsedRule.rule.kind === "wire"
              ? 4
              : (parsedRule.rule.states ?? 2)),
        )
      )
        throw new Error("Pattern contains states outside its declared rule.");
      if (!cells.length) throw new Error("Pattern has no live cells.");
      if (patterns.filter((p) => p.id.startsWith("custom-")).length >= 50)
        throw new Error("Maximum 50 imported patterns.");
      const p = {
        id: `custom-${Date.now()}`,
        name: document.name,
        group: "Imported",
        cells,
        rule: document.rule,
      };
      patterns.push(p);
      setMode("automata");
      if (document.rule && parsedRule.rule.rule !== automaton.rule.rule)
        edit(() => {
          automaton.clear();
          automaton.setRule(document.rule);
        });
      state.pattern = p.id;
      setTool("stamp");
      windows.delete(win.id);
      persist();
    });
  } else {
    const text = drawingApiExample;
    text.split("\n").forEach((line, i) => ui.text(x, y + i, line));
  }
}
const controlHints = {
  "bar-File": "New drawing, save, or import and export a JSON project.",
  "bar-Edit": "Undo, redo, insert text and clear individual content types or everything.",
  "bar-View": "Display settings, character size and weight, world zoom, panels and fullscreen.",
  "bar-Experiments": "Choose a dynamic text / 3D effect, cellular rule, machine or circuit.",
  "bar-Sprites": "Browse, import and place ASCII sprites.",
  "bar-Theme": "Change the terminal palette.",
  "bar-Help": "Help for this workspace, its tools and the drawing API.",
  "bar-more": "More application menus.",
  "panel-toggle": "Show or hide the Controls panel.",
  "tool-interact": "Interact (I). Click the scene to create a wave without editing cells.",
  "tool-brush": "Draw (B). Drag to paint the brush character, or live cells in Automata.",
  "tool-erase": "Erase (E). Drag to remove cells from the active drawing layer or automaton.",
  "tool-stamp": "Stamp (S). Place the selected sprite or automaton pattern. R rotates; F mirrors.",
  "tool-text": "Type (T). Click a cell, then type. Enter starts a new line. Escape stops typing.",
  "tool-pan": "Pan (V). Drag to move the world. Space + drag also pans with any tool.",
  "effect-choice": "Choose a dynamic text or software 3D effect. Drawing and sprites stay on top.",
  "effect-text": "Characters / text used by the dynamic effect. Some 3D effects use their own shading ramp.",
  "effect-speed": "Change animation speed without changing character size or zoom.",
  "restart": "Restore the current effect and restart its animation from the beginning.",
  "rule-choice": "Choose a cellular rule and load its starting configuration. Undo restores the previous cells.",
  "pattern-choice": "Choose a pattern to stamp into the world. R rotates; F mirrors.",
  "rotate": "Rotate the next stamp 90 degrees (R). Existing placements stay as they are.",
  "flip": "Mirror the next stamp horizontally (F).",
  "step": "Pause and advance the cellular simulation by one generation.",
  "step-rate": "Set simulation generations per second.",
  "random": "Add a starting scatter near the view center. Existing cells remain. Undo restores the previous simulation.",
  "show-layers": "Show layer visibility and choose which authored layer the Draw tool edits.",
  "brush": "The single character painted by the Draw tool.",
  "clear-effect": "Remove the current text or 3D effect. Restart restores it; Undo restores the cleared content.",
  "clear-life": "Clear all cellular machines and circuits, including cells outside the view. Undo restores them.",
  "clear-all": "Clear all scene content. Keep settings and sprite / pattern libraries. Undo restores the content.",
  "character-size": "Actual character size, from 10 to 24 font pixels. Larger characters mean fewer stage cells. World zoom is separate.",
  "character-smaller": "Make stage characters smaller to fit more cells. World zoom stays the same.",
  "character-larger": "Make stage characters larger to show fewer cells. World zoom stays the same.",
  "font-weight": "Change stroke thickness for the entire stage. Light (300) is the default; character size and world zoom stay the same.",
  "character-default": "Reset the display to 16 px characters and Light (300) weight. World zoom and authored cells stay the same.",
  "zoom-out": "Zoom the world out (-). Character size and controls stay fixed.",
  "zoom-in": "Zoom the world in (+). Character size and controls stay fixed.",
  "zoom-home": "Reset world zoom to 100%. Character size stays the same.",
  "ascii-file": "Read a text, ASCII or NFO file into the import preview; add it to the library when ready.",
  "ascii-add": "Keep the preview as a reusable sprite. Credit and source information are saved with it.",
  "apply-rle": "Import the pattern, then click the scene to stamp it. A different header rule clears existing simulation cells; Undo restores them.",
};
function paintDesktop() {
  const underlayPointer = menus.opened && pointer?.y !== 0 ? null : pointer;
  ui.begin(theme, underlayPointer);
  const floatingWindows = [...(state.inspector ? [inspector] : []), ...windows.values()].sort((a,b) => a.z-b.z);
  const hoverWindow = !menus.opened ? topWindowAt(floatingWindows, pointer, windowGeometry) : null;
  const active = floatingWindows.find(win => win.id === activeWindow) ?? floatingWindows.at(-1);
  ui.edit = fieldEdit
    ? {
        id: fieldEdit.id,
        start: editor.selectionStart,
        end: editor.selectionEnd,
      active: editor.selectionDirection === "backward" ? editor.selectionStart : editor.selectionEnd,
      }
    : null;
  windowRects = [];
  ui.fill(0, 0, screen.cols, 1);
  ui.region("menubar", "Application menu", 0, 0, screen.cols, 1, null, {
    block: true,
  });
  let x = 0;
  for (let index = 0; index < menuGroups.length; index++) {
    const group = menuGroups[index],
      width = group.label.length + 4;
    if (x + width > screen.cols - 7) {
      const start=x,id='bar-more',open=()=>menus.open(menuGroups.slice(index).map(g=>({label:g.label,children:g.items,tooltip:controlHints['bar-'+g.label]})),start,1,0,id);
      ui.button(id,"»",start,0,3,()=>menus.stack[0]?.parent===id?menus.close():open(),{bare:true,menuRoot:{id,open},tooltip:controlHints[id]});
      break;
    }
    const gx = x;
    ui.button(
      "bar-" + group.label,
      " " + group.label,
      x,
      0,
      width,
      () => menus.stack[0]?.parent === "bar-" + group.label ? menus.close() : menus.open(group.items, gx, 1, 0, "bar-" + group.label),
      { bare: true,menuRoot:{id:"bar-"+group.label,open:()=>menus.open(group.items,gx,1,0,"bar-"+group.label)} },
    );
    x += width;
  }
  ui.button(
    "panel-toggle",
    state.inspector ? "[−]" : "[+] ",
    screen.cols - 5,
    0,
    5,
    () => {
      state.inspector = !state.inspector;
      persist();
      dirty = true;
    },
    { bare: true },
  );
  const tools = [
    ["interact", "+", "Interact"],
    ["brush", "#", "Draw"],
    ["erase", "/_/", "Erase"],
    ["stamp", "[S]", "Stamp"],
    ["text", "T_", "Type"],
    ["pan", "<+>", "Pan"],
  ];
  const tx = screen.cols < 80 ? 1 : 3,
    ty = screen.cols < 80 ? 5 : 6;
  if (screen.cols >= 38 || !state.inspector) {
    ui.pointer = hoverWindow || menus.opened ? null : pointer;
    ui.box(tx, ty, 6, 14);
    ui.region("tool-palette", "Drawing tools", tx, ty, 6, 14, null, {
      block: true,
    });
    tools.forEach(([id, label, name], i) =>
      ui.button(
        "tool-" + id,
        label,
        tx + 1,
        ty + 1 + i * 2,
        4,
        () => setTool(id),
        { bare: true, height: 2, active: state.tool === id, description: name },
      ),
    );
    ui.pointer = underlayPointer;
  }
  for (const win of floatingWindows)
    drawWindow(
      win,
      win.id === "controls"
        ? paintControls
        : (...args) => paintOther(win, ...args),
      hoverWindow,
      active,
    );
  const row = screen.rows - 1;
  const compact = screen.cols < 26;
  ui.button("status-pause", compact ? (state.paused ? "[P]" : "[R]") : state.paused ? "[PAUSED]" : "[RUNNING]", 0, row, compact ? 3 : 9, pause, {
    bare: true, overlay: true,
    description: state.paused ? "Resume animation" : "Pause animation",
    tooltip: state.paused ? "Resume the scene and simulation (Space)." : "Pause the scene and simulation (Space).",
  });
  const target = worldAt();
  let status =
    state.mode === "automata"
      ? `Gen ${automaton.generation} / ${automaton.cells.size} cells`
      : target
        ? `x ${target.x} / y ${target.y}`
        : "";
  const zx = Math.max(compact ? 4 : 10, screen.cols - 16);
  if (!compact) ui.overlayText(9, row, "  " + status + " ", Math.max(0, zx - 10));
  ui.overlayText(zx - 1, row, " ");
  ui.overlayText(screen.cols - 5, row, " ");
  ui.button("zoom-out", "[-]", zx, row, 3, () => zoom(camera.zoom / 1.2), {
    bare: true, overlay: true,
  });
  ui.button(
    "zoom-home",
    `${Math.round(camera.zoom * 100)}%`,
    zx + 3,
    row,
    5,
    () => zoom(1),
    { bare: true, overlay: true },
  );
  ui.button("zoom-in", "[+]", zx + 8, row, 3, () => zoom(camera.zoom * 1.2), {
    bare: true, overlay: true,
  });
  ui.button("fullscreen", isFullscreen() ? "[><]" : "[FS]", screen.cols - 4, row, 4, toggleFullscreen, {
    bare: true, overlay: true,
    description: isFullscreen() ? "Exit fullscreen" : "Enter fullscreen",
    tooltip: (isFullscreen() ? "Exit" : "Enter") + " fullscreen (Alt / Option + Enter). Escape also exits fullscreen.",
  });
  if (notice && performance.now() < noticeUntil) {
    const msg = notice.slice(0, screen.cols - 4);
    ui.text(2, screen.rows - 4, " " + msg + " ", theme.panel, theme.selected);
    ui.region("notice", notice, 2, screen.rows - 4, msg.length + 2, 1, null, {
      block: true,
    });
  }
  ui.pointer = pointer;
  menus.render(ui);
  for (const region of ui.regions) {
    region.tooltip ??= controlHints[region.id];
    if (region.dragWindow) region.tooltip = "Drag this title to move the window.";
  }
  tooltips.paint(ui);
}
function visibleLife() {
  const map = new Map(),
    b = camera.bounds;
  for (const cell of automaton.cells.values()) {
    const a = camera.worldToScreen(cell.x, cell.y),
      z = camera.worldToScreen(cell.x + 1, cell.y + 1);
    if (z.x < 0 || a.x >= screen.cols || z.y < b.y || a.y >= b.y + b.height)
      continue;
    const x0 = Math.max(
        0,
        camera.zoom < 1 ? Math.floor((a.x + z.x) / 2) : Math.ceil(a.x - 0.5),
      ),
      x1 = Math.min(
        screen.cols - 1,
        camera.zoom < 1 ? x0 : Math.ceil(z.x - 0.5) - 1,
      );
    const y0 = Math.max(
        b.y,
        camera.zoom < 1 ? Math.floor((a.y + z.y) / 2) : Math.ceil(a.y - 0.5),
      ),
      y1 = Math.min(
        b.y + b.height - 1,
        camera.zoom < 1 ? y0 : Math.ceil(z.y - 0.5) - 1,
      );
    const value = {
      c:
        automaton.rule.kind === "wire"
          ? cell.state === 1
            ? "="
            : cell.state === 2
              ? "@"
              : "-"
          : cell.state === 1
            ? "@"
            : cell.state === 2
              ? "+"
              : ".",
      color:
        cell.state === 1
          ? theme.live
          : cell.state === 2
            ? theme.accent
            : theme.trail,
      rank:
        automaton.rule.kind === "wire"
          ? cell.state === 2
            ? 4
            : cell.state === 3
              ? 3
              : 1
          : cell.state === 1
            ? 2
            : 1,
    };
    for (let sy = y0; sy <= y1; sy++)
      for (let sx = x0; sx <= x1; sx++) {
        const id = sy * screen.cols + sx;
        if (!map.has(id) || map.get(id).rank < value.rank) map.set(id, value);
      }
  }
  if (automaton.rule.kind === "ant") {
    const p = camera.worldToScreen(automaton.ant.x, automaton.ant.y);
    map.set(Math.floor(p.y) * screen.cols + Math.floor(p.x), {
      c: "@",
      color: theme.accent,
      rank: 3,
    });
  }
  return map;
}
function buildPreview() {
  preview.clear();
  if (!pointer || state.tool !== "stamp" || overlayAt(pointer)) return;
  const p = worldAt();
  if (state.mode === "automata")
    for (const [x, y] of transformedPattern())
      preview.set(p.x + x, p.y + y, { c: "+", color: theme.accent });
  else
    preview.sprite(
      p.x,
      p.y,
      sprites.find((s) => s.id === state.sprite),
      { color: theme.accent, rotation: state.rotation, flipX: state.flipX },
    );
}
function overlayAt(p) {
  return !!(
    ui.hit(p.x, p.y) ||
    windowRects.some(
      (r) =>
        p.x >= r.x && p.x < r.x + r.width && p.y >= r.y && p.y < r.y + r.height,
    ) ||
    menus.contains(p.x, p.y)
  );
}
function render() {
  const start = performance.now();
  camera.setBounds(bounds());
  buildPreview();
  const lifeCells = state.mode === "automata" && state.simulationEnabled ? visibleLife() : null;
  const frame = field.visible ? effectFrame(state.effect, {
    time: time * state.effectSpeed,
    width: screen.cols,
    height: camera.bounds.height,
    aspect: screen.cellWidth / screen.cellHeight,
    pointer: worldAt()
      ? {
          sx: worldAt().fx + screen.cols / 2,
          sy: worldAt().fy + camera.bounds.height / 2,
        }
      : null,
    theme,
    text: state.text,
    labelExclusions: effectLabelExclusions(),
  }) : null;
  field.sample = (x, y) =>
    frame
      ? frame(x + screen.cols / 2, y + camera.bounds.height / 2)
      : null;
  const ordered = layers.ordered();
  for (let sy = 0; sy < screen.rows; sy++)
    for (let sx = 0; sx < screen.cols; sx++) {
      const point = camera.screenToWorld(sx + 0.5, sy + 0.5),
        x = Math.floor(point.x),
        y = Math.floor(point.y);
      let c = " ",
        color = theme.foreground,
        bg = theme.background;
      if (
        state.mode === "automata" &&
        state.grid &&
        x % 8 === 0 &&
        y % 4 === 0
      ) {
        c = ".";
        color = theme.muted;
      }
      for (const layer of ordered) {
        let value;
        if (layer === field) value = field.sample(point.x, point.y);
        else if (layer === life) value = lifeCells?.get(sy * screen.cols + sx);
        else if (layer === reaction) {
          for (const p of pulses) {
            const age = time - p.time;
            if (
              age >= 0 &&
              age < 3 &&
              Math.abs(
                Math.hypot((point.x - p.x) * 0.6, point.y - p.y) - age * 13,
              ) < 0.6
            ) {
              value = { c: "*", color: theme.accent };
              break;
            }
          }
        } else {
          const lx = layer.space === "screen" ? sx : x,
            ly = layer.space === "screen" ? sy : y;
          value = layer.get(lx, ly) ?? layer.sample?.(lx, ly, sx, sy);
        }
        if (value) {
          c = value.c ?? c;
          color = value.color ?? color;
          bg = value.backgroundColor ?? bg;
        }
      }
      buffer.set(sx, sy, c, color, bg);
    }
  paintDesktop();
  if (cursorVisible && pointer) {
    const p = buffer.get(pointer.x, pointer.y);
    if (p)
      buffer.set(pointer.x, pointer.y, p.c, theme.background, theme.accent);
  }
  scrollbars?.refresh();
  cursor.set(scrollbars?.active ? "arrow" : cursorForInteraction({
    point: cursorVisible ? pointer : null,
    region: pointerRegion(pointer),
    gesture: cursorVisible ? gesture : null,
    spaceHeld,
    tool: state.tool,
    blocked: pointer ? overlayAt(pointer) : false,
  }));
  buffer.draw();
  ui.describe(controlTree, stage, (region) => {
    if (region.window) { region.window.z = ++windowSerial; activeWindow = region.window.id; }
    if (region.scrollbar) scrollbars.focus(region);
    else if (region.input) activateInput(region);
    else guard(() => region.action?.());
    dirty = true;
  });
  frameCount++;
  renderMs = performance.now() - start;
  dirty = false;
}
function effectLabelExclusions() {
  const padX = Math.ceil(windowShadowRadius * screen.cellHeight / screen.cellWidth), padY = Math.ceil(windowShadowRadius);
  const rectangles = [
    ...(state.inspector ? [inspector] : []), ...windows.values(),
  ].map(windowGeometry).filter(Boolean).map((r) => ({
    x: r.x, y: r.y, width: r.width, height: r.height,
  }));
  if (screen.cols >= 38 || !state.inspector)
    rectangles.push({ x: screen.cols < 80 ? 1 : 3, y: screen.cols < 80 ? 5 : 6, width: 7, height: 15 });
  return rectangles.map((r) => {
    const a = camera.screenToWorld(r.x - padX, r.y - padY);
    const b = camera.screenToWorld(r.x + r.width + padX, r.y + r.height + padY);
    return {
      x: a.x + screen.cols / 2, y: a.y + camera.bounds.height / 2,
      width: b.x - a.x, height: b.y - a.y,
    };
  });
}
function activateInput(region, point = null) {
  tooltips.dismiss();
  fieldEdit = {
    id: region.id,
    onInput: region.onInput,
    multiline: region.multiline,
  };
  ui.focus = region.id;
  editor.setAttribute("aria-label", region.label);
  editor.value = region.value;
  editor.focus({ preventScroll: true });
  const at = point && region.editorViewport ? editorPointIndex(editor.value, region, point) : editor.value.length;
  editor.setSelectionRange(at, at);
  accessible.textContent = region.label;
  dirty = true;
}
listen(editor, "input", () => {
  if (fieldEdit) {
    const value = (
      fieldEdit.multiline
        ? editor.value
        : editor.value.replace(/[\x00-\x1f\x7f]/g, " ")
    ).slice(
      0,
      fieldEdit.id === "rle"
        ? 200000
        : fieldEdit.id === "ascii-art"
          ? 60000
          : fieldEdit.multiline
            ? 4000
            : 500,
    );
    fieldEdit.onInput(value);
    dirty = true;
  }
});
listen(editor, "select", () => {
  dirty = true;
});
listen(editor, "keyup", () => {
  dirty = true;
});
function stopEditing() {
  fieldEdit = null;
  ui.focus = null;
  stage.focus({ preventScroll: true });
  dirty = true;
}
function closeActive() {
  if (menus.opened) menus.close();
  else if (fieldEdit) stopEditing();
  else if (activeWindow && windows.has(activeWindow)) {
    windows.delete(activeWindow);
    activeWindow = null;
    dirty = true;
  } else {
    caret = null;
    ui.focus = null;
    dirty = true;
  }
}
function contextItems(p) {
  return [
    {
      label:
        state.mode === "automata"
          ? `Stamp ${patterns.find((s) => s.id === state.pattern)?.name}`
          : `Place ${sprites.find((s) => s.id === state.sprite)?.name}`,
      action: () => edit(() => stampAt(p)),
    },
    {
      label: "Sprites",
      children: () =>
        sprites.slice(0, 12).map((s) => ({
          label: s.name,
          action: () =>
            edit(() => art.sprite(p.x, p.y, s, { color: theme.accent })),
        })),
    },
    {
      label: "Insert text here",
      action: () => {
        caret = { ...p, startX: p.x };
        openWindow("text");
      },
    },
    sep,
    {
      label: "Experiments",
      children: () => menuGroups.find((g) => g.label === "Experiments").items(),
    },
    { label: "Theme", children: themeItems },
    { label: "Layers", action: () => openWindow("layers") },
    { label: "Clear", children: clearItems },
    sep,
    { label: state.paused ? "Resume" : "Pause", action: pause },
    {
      label: "Center here",
      action: () => {
        camera.x = p.x;
        camera.y = p.y;
        persist();
        dirty = true;
      },
    },
  ];
}
function endGesture() {
  scrollbars?.cancel();
  if (gesture?.kind === "draw") history.commit();
  if (gesture) persist();
  gesture = null;
  dirty = true;
}
function cancelMenuGesture() {
  const captures = new Set([...pointers.keys(), gesture?.id].filter(Number.isInteger));
  endGesture(); pointers.clear();
  if (spaceHeld) spaceUsed = true;
  for (const id of captures) if (stage.hasPointerCapture(id)) stage.releasePointerCapture(id);
}
function pinch() {
  const [a, b] = [...pointers.values()];
  if (!a || !b) return;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    pa = screen.relative(a.x, a.y), pb = screen.relative(b.x, b.y),
    distance = Math.hypot((pa.fx - pb.fx) * screen.cellWidth, (pa.fy - pb.fy) * screen.cellHeight),
    point = screen.point(mid.x, mid.y);
  if (!point) return;
  if (gesture?.kind !== "pinch") {
    endGesture();
    gesture = {
      kind: "pinch",
      distance,
      zoom: camera.zoom,
      anchor: camera.screenToWorld(point.fx, point.fy),
    };
  } else {
    camera.zoom = Math.max(
      0.25,
      Math.min(8, (gesture.zoom * distance) / Math.max(1, gesture.distance)),
    );
    const now = camera.screenToWorld(point.fx, point.fy);
    camera.x += gesture.anchor.x - now.x;
    camera.y += gesture.anchor.y - now.y;
    dirty = true;
  }
}
listen(stage, "pointerdown", (e) => {
  ui.keyboardFocus = false;
  menus.input=e.pointerType==='touch'?'touch':'pointer';
  if (e.target === editor) return;
  tooltips.dismiss();
  dirty = true;
  cursorVisible = e.pointerType !== "touch";
  e.preventDefault();
  lastClient = { x: e.clientX, y: e.clientY };
  recalculatePointer();
  if (!pointer) { menus.close(); return; }
  if (e.button === 2) return;
  if (["window", "resize"].includes(gesture?.kind) && gesture.id !== e.pointerId) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try {
    stage.setPointerCapture(e.pointerId);
  } catch {}
  if (pointers.size >= 2) {
    pinch();
    return;
  }
  if (e.button === 2) return;
  stage.focus({ preventScroll: true });
  if (e.button === 1 || spaceHeld) {
    spaceUsed = spaceHeld;
    endGesture();
    gesture = {
      kind: "pan",
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      cx: camera.x,
      cy: camera.y,
      zoom: camera.zoom,
    };
    return;
  }
  if (
    menus.opened &&
    !menus.contains(pointer.x, pointer.y) &&
    !ui.hit(pointer.x, pointer.y)?.id.startsWith("bar-")
  ) {
    menus.close();
    return;
  }
  const region = menus.hit(pointer.x,pointer.y,ui) ?? pointerRegion(pointer);
  const frontWindow = [...windowRects]
    .reverse()
    .find(
      (r) =>
        pointer.x >= r.x &&
        pointer.y >= r.y &&
        pointer.x < r.x + r.width &&
        pointer.y < r.y + r.height,
    );
  if (e.pointerType === "touch" && frontWindow && !menus.opened) {
    frontWindow.win.z = ++windowSerial;
    activeWindow = frontWindow.win.id;
  }
  if (
    e.pointerType === "touch" &&
    region &&
    !region.drag &&
    !region.dragWindow &&
    !region.resizeWindow
  ) {
    gesture = {
      kind: "press",
      id: e.pointerId,
      region,
      frontWindow,
      x: e.clientX,
      y: e.clientY,
      scroll: frontWindow?.win.scroll ?? 0,
      moved: false,
    };
    dirty = true;
    return;
  }
  if (!menus.opened) {
    const front = [...windowRects]
      .reverse()
      .find(
        (r) =>
          pointer.x >= r.x &&
          pointer.y >= r.y &&
          pointer.x < r.x + r.width &&
          pointer.y < r.y + r.height,
      );
    if (front) {
      front.win.z = ++windowSerial;
      activeWindow = front.win.id;
      dirty = true;
    }
  }
  if (region) {
    if (region.disabled) return;
    if (region.input) {
      activateInput(region, pointer);
      return;
    }
    stopEditing();
    ui.focus = region.id;
    if (region.dragWindow) {
      const r = windowRects.find((r) => r.win === region.dragWindow);
      region.dragWindow.x = r.x;
      region.dragWindow.y = r.y;
      region.dragWindow.z = ++windowSerial;
      gesture = {
        kind: "window",
        id: e.pointerId,
        win: region.dragWindow,
        x: pointer.fx,
        y: pointer.fy,
        wx: r.x,
        wy: r.y,
      };
    } else if (region.resizeWindow) {
      const r = windowGeometry(region.resizeWindow);
      gesture = { kind: "resize", id: e.pointerId, win: region.resizeWindow, direction: region.resizeDirection, cursor: region.cursor, x: pointer.fx, y: pointer.fy, bounds: { x: r.x, y: r.y, width: r.width, height: r.height } };
    } else if (region.drag) {
      region.drag(pointer.fx);
      gesture = { kind: "slider", id: e.pointerId, region };
    } else {
      guard(() => region.action?.());
      dirty = true;
    }
    return;
  }
  if (overlayAt(pointer)) return;
  stopEditing();
  const p = worldAt();
  if (state.tool === "pan") {
    gesture = {
      kind: "pan",
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      cx: camera.x,
      cy: camera.y,
      zoom: camera.zoom,
    };
  } else if (state.tool === "brush" || state.tool === "erase") {
    history.begin();
    guard(() => drawAt(p));
    gesture = { kind: "draw", id: e.pointerId, last: p };
  } else if (state.tool === "stamp") edit(() => stampAt(p));
  else if (state.tool === "text") {
    caret = { x: p.x, y: p.y, startX: p.x };
    dirty = true;
  } else {
    pulses.push({ x: p.x, y: p.y, time });
    if (pulses.length > 6) pulses.shift();
    dirty = true;
  }
});
listen(stage, "pointermove", (e) => {
  cursorVisible = e.pointerType !== "touch";
  lastClient = { x: e.clientX, y: e.clientY };
  recalculatePointer();
  if (pointers.has(e.pointerId))
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size >= 2) {
    pinch();
    return;
  }
  if (gesture && gesture.id === e.pointerId) {
    if (gesture.kind === "press") {
      const dy = (screen.relative(e.clientX, e.clientY).fy - screen.relative(gesture.x, gesture.y).fy) * screen.cellHeight;
      if (Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) > 6) gesture.moved = true;
      if (gesture.moved && gesture.frontWindow) {
        const front = gesture.frontWindow;
        const max = Math.max(
          0,
          (front.win.contentHeight ?? 0) - front.contentHeight,
        );
        front.win.scroll = Math.max(
          0,
          Math.min(max, gesture.scroll - dy / screen.cellHeight),
        );
      }
    } else if (gesture.kind === "pan") {
      const current = screen.relative(e.clientX, e.clientY), start = screen.relative(gesture.x, gesture.y);
      camera.x = gesture.cx - (current.fx - start.fx) / gesture.zoom;
      camera.y = gesture.cy - (current.fy - start.fy) / gesture.zoom;
      if (Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) > 2)
        spaceUsed = true;
    } else if (gesture.kind === "draw" && pointer) {
      const p = worldAt();
      if (!overlayAt(pointer)) {
        guard(() => interpolate(gesture.last, p, drawAt));
        gesture.last = p;
      }
    } else if (gesture.kind === "window" || gesture.kind === "resize") {
      const p = pointer ?? screen.relative(e.clientX, e.clientY);
      if (gesture.kind === "window") {
        gesture.win.x = gesture.wx + p.fx - gesture.x;
        gesture.win.y = gesture.wy + p.fy - gesture.y;
      } else {
        const bounds = resizeWindowBounds(gesture.bounds, gesture.direction, p.fx - gesture.x, p.fy - gesture.y, { x: 0, y: 2, width: screen.cols, height: Math.max(1, screen.rows - 4) });
        Object.assign(gesture.win, { x: bounds.x, y: bounds.y, w: bounds.width, h: bounds.height, resized: true });
      }
    } else if (gesture.kind === "slider" && pointer)
      gesture.region.drag(pointer.fx);
    dirty = true;
    return;
  }
  if(e.pointerType!=='touch')menus.hover(pointer,ui);
  dirty = true;
});
function release(e) {
  if (
    gesture?.kind === "press" &&
    gesture.id === e.pointerId &&
    e.type === "pointerup" &&
    !gesture.moved
  ) {
    const r = gesture.region;
    if (!r.disabled) {
      if (r.input) activateInput(r, pointer);
      else {
        stopEditing();
        ui.focus = r.id;
        guard(() => r.action?.());
      }
    }
  }
  pointers.delete(e.pointerId);
  if (gesture?.kind === "pinch") {
    if (pointers.size < 2) {
      endGesture();
      pointers.clear();
    }
  } else if (gesture?.id === e.pointerId) endGesture();
  if (stage.hasPointerCapture(e.pointerId))
    stage.releasePointerCapture(e.pointerId);
}
for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
  listen(stage, name, release);
listen(stage, "pointerleave", () => {
  if (!gesture) {
    tooltips.dismiss();
    pointer = null;
    lastClient = null;
    dirty = true;
  }
});
listen(stage, "contextmenu", (e) => {
  tooltips.dismiss();
  e.preventDefault();
  const point = screen.point(e.clientX, e.clientY);
  if (point && !overlayAt(point)) {
    stage.focus({ preventScroll: true });
    const world = worldAt(point);
    menus.open(contextItems(world), point.x, point.y);
    dirty = true;
  }
});
listen(
  stage,
  "wheel",
  (e) => {
    e.preventDefault();
    tooltips.dismiss();
    dirty = true;
    const point = screen.point(e.clientX, e.clientY);
    if (!point) return;
    lastClient = { x: e.clientX, y: e.clientY };
    pointer = point;
    const { x: dx, y: dy } = wheelPixels(e, stage.clientHeight);
    {
      if (menus.opened) {
        if (menus.contains(point.x, point.y)) menus.scroll(dy,point,ui);
        dirty = true;
        return;
      }
      const front = [...windowRects]
        .reverse()
        .find(
          (r) =>
            point.x >= r.x &&
            point.y >= r.y &&
            point.x < r.x + r.width &&
            point.y < r.y + r.height,
        );
      if (front) {
        const max = Math.max(
          0,
          (front.win.contentHeight ?? 0) - front.contentHeight,
        );
        front.win.scroll = Math.max(
          0,
          Math.min(max, front.win.scroll + dy / screen.cellHeight),
        );
        dirty = true;
        return;
      }
      if (overlayAt(point)) return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || state.wheelZoom)
      camera.zoomAt(
        camera.zoom * wheelZoomFactor(dy),
        point.fx,
        point.fy,
      );
    else {
      camera.x += dx / screen.cellWidth / camera.zoom;
      camera.y += dy / screen.cellHeight / camera.zoom;
    }
    recalculatePointer();
    persist();
    dirty = true;
  },
  { passive: false },
);
listen(window, "blur", () => {
  tooltips.dismiss();
  menus.close();
  spaceHeld = false;
  spaceUsed = false;
  endGesture();
  pointers.clear();
  pointer = null;
  lastClient = null;
  cursorVisible = false;
  dirty = true;
});
listen(stage, "keydown", (e) => {
  if (e.key === "Tab") ui.keyboardFocus = true;
  tooltips.dismiss();
  dirty = true;
  if (e.altKey && e.key === "Enter") {
    e.preventDefault();
    if (!e.repeat) toggleFullscreen();
    return;
  }
  const key = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && key === "s") {
    e.preventDefault();
    persist();
    message("Saved.");
    return;
  }
  if (e.key === "Escape") {
    e.preventDefault();
    closeActive();
    return;
  }
  if (e.key === "Tab") {
    e.preventDefault();
    const controls = ui.controls();
    if (!controls.length) return;
    let i = controls.findIndex((r) => r.id === ui.focus);
    i = (i + (e.shiftKey ? controls.length - 1 : 1)) % controls.length;
    ui.focus = controls[i].id;
    if (controls[i].window) { controls[i].window.z = ++windowSerial; activeWindow = controls[i].window.id; }
    accessible.textContent = controls[i].label;
    if (controls[i].input) activateInput(controls[i]);
    else {
      fieldEdit = null;
      stage.focus({ preventScroll: true });
    }
    dirty = true;
    return;
  }
  if (e.target === editor) {
    if (e.key === "Enter" && !fieldEdit?.multiline) {
      e.preventDefault();
      stopEditing();
    }
    return;
  }
  const helpRect = windowRects.at(-1);
  if (!menus.opened && !(e.ctrlKey || e.metaKey || e.altKey) && helpRect?.win.id === "help" && ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(e.key)) {
    e.preventDefault(); const win = helpRect.win, max = Math.max(0, win.contentHeight - helpRect.contentHeight);
    win.scroll = e.key === "Home" ? 0 : e.key === "End" ? max : Math.max(0, Math.min(max, win.scroll + (e.key.endsWith("Up") ? -1 : 1) * (e.key.startsWith("Page") ? helpRect.contentHeight : 1)));
    dirty = true; return;
  }
  const focused = ui.regions.find((r) => r.id === ui.focus);
  if (focused?.adjust && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
    e.preventDefault();
    focused.adjust(e.key === "ArrowRight" ? 1 : -1);
    dirty = true;
    return;
  }
  if (menus.key(e.key, ui)) {
    e.preventDefault();
    return;
  }
  if (e.key === "F10") {
    e.preventDefault();
    menus.open(menuGroups[0].items, 0, 1, 0, 'bar-File', 'keyboard');
    return;
  }
  if (e.key === "Enter" && ui.focus) {
    e.preventDefault();
    const r = ui.regions.find((r) => r.id === ui.focus);
    if (r?.input) activateInput(r);
    else guard(() => r?.action?.());
    dirty = true;
    return;
  }
  if ((e.ctrlKey || e.metaKey) && key === "z") {
    e.preventDefault();
    if (e.shiftKey) history.redo();
    else history.undo();
    return;
  }
  if (state.tool === "text" && caret) {
    if (e.key === "Enter") {
      e.preventDefault();
      caret.x = caret.startX;
      caret.y++;
    } else if (e.key === "Backspace") {
      e.preventDefault();
      edit(() => drawing.clearCell(--caret.x, caret.y));
    } else if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      caret.x += e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      caret.y += e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      edit(() =>
        drawing.set(caret.x++, caret.y, { c: e.key, color: theme.accent }),
      );
    }
    dirty = true;
    return;
  }
  if (e.code === "Space") {
    e.preventDefault();
    if (!e.repeat) {
      spaceHeld = true;
      spaceUsed = false;
    }
    return;
  }
  if (["b", "e", "s", "v", "t", "i"].includes(key)) {
    setTool(
      {
        b: "brush",
        e: "erase",
        s: "stamp",
        v: "pan",
        t: "text",
        i: "interact",
      }[key],
    );
    e.preventDefault();
  }
  if (key === "r") rotate();
  if (key === "f") {
    state.flipX = !state.flipX;
    dirty = true;
  }
  if (key === "+" || key === "=") {
    e.preventDefault();
    zoom(camera.zoom * 1.2);
  }
  if (key === "-") {
    e.preventDefault();
    zoom(camera.zoom / 1.2);
  }
  if (e.key === "Home") {
    e.preventDefault();
    home();
  }
  if (e.key.startsWith("Arrow")) {
    e.preventDefault();
    camera.panScreen(
      e.key === "ArrowRight" ? -5 : e.key === "ArrowLeft" ? 5 : 0,
      e.key === "ArrowDown" ? -3 : e.key === "ArrowUp" ? 3 : 0,
    );
    persist();
    dirty = true;
  }
});
listen(stage, "keyup", (e) => {
  if (e.code === "Space") {
    if (spaceHeld && !spaceUsed) pause();
    spaceHeld = false;
    spaceUsed = false;
  }
});
listen(stage, "paste", (e) => {
  if (e.target === editor) return;
  if (caret) {
    e.preventDefault();
    edit(() =>
      drawing.writeText(
        caret.x,
        caret.y,
        e.clipboardData.getData("text/plain"),
        { color: theme.accent },
      ),
    );
  }
});
let lastStats = 0;
function animate(now) {
  if (disposed) return;
  screen.refreshDpr();
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  if (!state.paused) {
    time += dt;
    if (state.mode === "automata" && state.simulationEnabled) {
      stepClock += dt;
      const start = performance.now();
      for (let n = 0; n < 3 && stepClock >= 1 / state.speed; n++) {
        guard(() => automaton.step());
        stepClock -= 1 / state.speed;
        dirty = true;
        if (state.paused) break;
      }
      simulationMs = performance.now() - start;
    }
  }
  const temporal =
    !state.paused &&
    ((state.mode === "effects" && state.effectEnabled) || pulses.some((p) => time - p.time < 3));
  if (tooltips.update(ui, cursorVisible ? pointer : null, now, !!gesture || !!scrollbars?.active || !!fieldEdit))
    dirty = true;
  if (dirty || (temporal && now - lastScene > 1000 / 30)) {
    render();
    lastScene = now;
  }
  if (notice && now > noticeUntil) {
    notice = null;
    dirty = true;
  }
  raf = requestAnimationFrame(animate);
}
screen.onResize = () => {
  if (["window", "resize"].includes(gesture?.kind)) cancelMenuGesture();
  tooltips.reset();
  camera.setBounds(bounds());
  recalculatePointer();
  dirty = true;
};
screen.beforeTypographyChange = () => { endGesture(); scrollbars?.cancel(); menus.close(); tooltips.reset(); };
screen.onTypographyChange = value => {
  Object.assign(state, { font: value.font, characterSize: value.size, fontWeight: value.weight });
  if (windows.has("display")) windows.get("display").size = String(value.size);
  camera.setBounds(bounds()); recalculatePointer(); dirty = true;
};
screen.onTypographyCommit = () => render();
await document.fonts.ready;
camera.setBounds(bounds());
let typographyRestored = false;
try {
  const saved =
    localStorage.getItem("buffer-js-desktop-v4") ??
    localStorage.getItem("buffer-js-desktop-v3") ??
    localStorage.getItem("buffer-js-desktop-v2") ??
    localStorage.getItem("buffer-js-desktop-v1");
  if (saved) {
    const original = JSON.parse(saved), upgraded = upgradePreferences(original, "playground");
    const typography = restoredTypography(upgraded.state);
    typographyRestored = !!await importProject({ ...upgraded, state: { ...upgraded.state, font: typography.font, fontWeight: typography.weight, characterSize: typography.size } });
    if (upgraded !== original) localStorage.setItem("buffer-js-desktop-v4", JSON.stringify(project()));
  }
} catch {
  message("Saved project could not be restored. Import a JSON copy.");
}
if (!typographyRestored) try { await screen.setTypography(defaultTypography); } catch (error) { message(error.message); }
resize();
render();
raf = requestAnimationFrame(animate);
const viewport = {
  hitTest: (x, y) => {
    const p = screen.point(x, y);
    return p ? worldAt(p) : null;
  },
  setZoom: (z, x, y) => zoom(z, x === undefined ? null : screen.point(x, y)),
  pan: (dx, dy) => {
    camera.x += dx;
    camera.y += dy;
    persist();
    dirty = true;
  },
  home,
  measure: resize,
  get centerX() {
    return camera.x;
  },
  set centerX(v) {
    camera.x = v;
  },
  get centerY() {
    return camera.y;
  },
  set centerY(v) {
    camera.y = v;
  },
  get zoom() {
    return camera.zoom;
  },
  get cellWidth() {
    return screen.cellWidth;
  },
  get cellHeight() {
    return screen.cellHeight;
  },
  get originX() {
    return Math.floor(camera.screenToWorld(0, 1).x);
  },
  get originY() {
    return Math.floor(camera.screenToWorld(0, 1).y);
  },
};
const dispose = () => {
  disposed = true;
  cancelAnimationFrame(raf);
  clearTimeout(saveTimer);
  events.abort();
  scrollbars?.dispose();
  cursor.dispose();
  screen.dispose();
  editor.remove();
  accessible.remove();
  controlTree.remove();
};
scrollbars = new GridScrollbars({ stage, ui: () => ui, point: (x, y, event) => {
  lastClient = { x, y }; cursorVisible = event?.pointerType !== "touch"; recalculatePointer(); return pointer ?? screen.relative(x, y);
}, changed: () => { dirty = true; }, cellWidth: () => screen.cellWidth, cellHeight: () => screen.cellHeight,
blocked: () => !!gesture || menus.opened || disposed,
beforeScroll: () => tooltips.dismiss(),
beforeStart: region => { endGesture(); stopEditing(); tooltips.dismiss(); if (region.window) { region.window.z = ++windowSerial; activeWindow = region.window.id; } } });
ui.invalidate = () => { dirty = true; };
window.bufferDesktop = {
  state,
  buffer,
  layers,
  automaton,
  camera,
  screen,
  ui,
  menus,
  tooltips,
  scrollbars,
  cursor,
  windows,
  viewport,
  history,
  patterns,
  sprites,
  effects,
  arrowBitmap,
  setMode,
  setTheme,
  setEffect,
  setRule,
  setTool,
  selectSprite,
  setCharacterSize,
  setFont,
  setTypography,
  setFontWeight,
  setDisplayEffects,
  clearContent,
  toggleFullscreen,
  loadMachine,
  addAsciiAsset,
  machines,
  machineReferences,
  project,
  importProject,
  openWindow,
  render,
  pause,
  step: () => {
    state.paused = true;
    enableSimulation();
    guard(() => automaton.step());
    dirty = true;
  },
  get pointer() {
    return pointer;
  },
  get target() {
    return worldAt();
  },
  diagnostics: () => ({
    cells: screen.cols * screen.rows,
    spans: buffer.stats.spans,
    lineWrites: buffer.stats.totalLineWrites,
    changedLines: buffer.stats.changedLines,
    renderMs,
    simulationMs,
    frames: frameCount,
  }),
  dispose,
};
if (import.meta.hot) import.meta.hot.dispose(dispose);
