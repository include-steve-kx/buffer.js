import { compileExpression } from "../utility-models.js";
import { isCreative } from "./catalog.js";

export const WIDTH = 48, HEIGHT = 20;
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const key = (x, y) => `${Math.floor(x)},${Math.floor(y)}`;
export const clone = value => JSON.parse(JSON.stringify(value));
export const rand = (seed, salt = 0) => { let n = (seed + salt * 374761393) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
export function lineCells(x0, y0, x1, y1, visit) {
  const n = Math.min(120, Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)));
  for (let i = 0; i <= n; i++) visit(Math.round(x0 + (x1 - x0) * (n ? i / n : 0)), Math.round(y0 + (y1 - y0) * (n ? i / n : 0)));
}
export function writeCells(cells, x, y, text, width = WIDTH, height = HEIGHT) {
  String(text).split("\n").forEach((line, j) => [...line].forEach((c, i) => { if (x + i >= 0 && y + j >= 0 && x + i < width && y + j < height) cells[key(x + i, y + j)] = c; }));
}
export function seedLife() { const cells = {}; [[10, 4], [11, 5], [9, 6], [10, 6], [11, 6], [17, 8], [18, 8], [19, 8]].forEach(([x, y]) => cells[key(x, y)] = "O"); return cells; }
export function lifeStep(cells, width = 24, height = 12) {
  const counts = {}, next = {};
  for (const k of Object.keys(cells)) { const [x, y] = k.split(",").map(Number); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && x + dx >= 0 && y + dy >= 0 && x + dx < width && y + dy < height) { const p = key(x + dx, y + dy); counts[p] = (counts[p] ?? 0) + 1; } }
  for (const [k, n] of Object.entries(counts)) if (n === 3 || n === 2 && cells[k]) next[k] = "O";
  return next;
}
const puzzle = ["############", "#    #     #", "# @ $ .    #", "#   $ .    #", "#          #", "#          #", "############"];
export function parsePuzzle(text) {
  const lines = String(text).replace(/\r/g, "").split("\n");
  if (lines.length > 20 || lines.some(l => l.length > 48) || /[^# $.@*+\n]/.test(lines.join("\n"))) throw Error("Use up to 48 x 20 cells: # walls, $ boxes, . goals, @ player.");
  const d = { walls: {}, boxes: {}, goals: {}, player: null, width: Math.max(1, ...lines.map(l => l.length)), height: lines.length };
  lines.forEach((l, y) => [...l].forEach((c, x) => { const k = key(x, y); if (c === "#") d.walls[k] = "#"; if (["$", "*"].includes(c)) d.boxes[k] = "$"; if ([".", "*", "+"].includes(c)) d.goals[k] = "."; if (["@", "+"].includes(c)) { if (d.player) throw Error("A level needs one player."); d.player = { x, y }; } }));
  if (!d.player || !Object.keys(d.goals).length || Object.keys(d.boxes).length !== Object.keys(d.goals).length) throw Error("Use one @ and the same nonzero number of boxes and goals.");
  return d;
}
function adventureRoom(second = false) {
  const cells = {}; for (let x = 0; x < 24; x++) cells[key(x, 0)] = cells[key(x, 11)] = "#";
  for (let y = 0; y < 12; y++) cells[key(0, y)] = cells[key(23, y)] = "#";
  for (let y = 1; y < 10; y++) cells[key(13, y)] = "#";
  cells["13,6"] = "D"; cells["6,4"] = "k"; cells["8,7"] = "?"; cells["20,5"] = ">";
  if (second) { cells["13,6"] = " "; cells["6,4"] = "*"; }
  return cells;
}
export function makeWordParticles(text) { return String(text).split(/\s+/).filter(Boolean).slice(0, 32).map((text, i) => ({ text: text.slice(0, 24), x: 0.1 + rand(i, 1) * 0.7, y: 0.12 + rand(i, 2) * 0.7, vx: 0, vy: 0 })); }
export function makeMagnets(text) { return makeWordParticles(text).map(p => { const [word, tag = "idea"] = p.text.split("#"); return { ...p, text: word, tag }; }); }
const defaultWires = () => [
  { id: 1, type: "clock", x: 0.12, y: 0.25, value: 0, count: 0 },
  { id: 2, type: "switch", x: 0.12, y: 0.72, value: 1, count: 0 },
  { id: 3, type: "and", x: 0.48, y: 0.45, value: 0, count: 0 },
  { id: 4, type: "counter", x: 0.8, y: 0.3, value: 0, count: 0 },
  { id: 5, type: "note", x: 0.8, y: 0.72, value: 0, count: 0 },
];
export function createCreative(id, restored) {
  if (!isCreative(id)) throw Error("Unknown creative app.");
  const data = { version: 1, paused: false, clock: 0, ticks: 0, brush: "*", status: "", path: "", ...({
    orchestra: { paused: true, tempo: 110, step: -1, notes: { "0,0": "C", "4,2": "E", "8,4": "G", "12,2": "E" } },
    recursive: { anchor: { x: 0.28, y: 0.22 }, depth: 5, source: "" },
    "living-notebook": { text: "coffee = 4\npeople = 3\ntotal = coffee * people\ntip = total * 0.2\nbill = total + tip", paused: true },
    terrarium: { cells: { "10,10": "+", "12,10": "v", "25,8": "+", "30,15": "v" }, creatures: [{ x: 9, y: 10, energy: 18, age: 0 }, { x: 22, y: 8, energy: 22, age: 0 }], brush: "+", metabolism: 1 },
    wobble: { cells: {}, undo: [], brush: "#" },
    feedback: { values: Array(WIDTH * HEIGHT).fill(0), mirror: true, offset: 1, decay: 0.94, threshold: 0.08 },
    sand: { cells: {}, walls: {}, brush: "A", word: "HELLO", material: "letters" },
    loom: { notation: "AB..AB..", weave: "twill", row: 0 },
    cards: { paused: true, selected: 1, back: [], cards: [{ id: 1, title: "Front door", body: "An editable card.\nFollow a link, or add a room.\nDraw with the Sketch tool.", script: 'console.log("Hello from Card World");', cells: {}, links: [2] }, { id: 2, title: "A room", body: "Every link leads somewhere.\nMake this room yours.", script: 'console.log("You found the second room.");', cells: {}, links: [1] }], sketch: false },
    adventure: { paused: true, rooms: [adventureRoom(), adventureRoom(true)], room: 0, player: { x: 3, y: 5 }, keys: 0, edit: false, brush: "#", conversation: "Find k to open the door. The > leads to another room." },
    puzzle: { paused: true, ...parsePuzzle(puzzle.join("\n")), level: puzzle.join("\n"), undo: [], moves: 0, push: true, edit: false, brush: "#" },
    gallery: { expression: "sin(x*0.25+t)+cos(y*0.5-t)", applied: "sin(x*0.25+t)+cos(y*0.5-t)", variants: ["sin(x*0.25+t)+cos(y*0.5-t)", "sin(sqrt((x-24)^2+(y-10)^2)-t*3)"] },
    constellation: { paused: true, tempo: 70, pitch: "C", angle: 0, stars: [{ x: 0.25, y: 0.25, pitch: "C" }, { x: 0.7, y: 0.3, pitch: "E" }, { x: 0.6, y: 0.75, pitch: "G" }] },
    postcards: { paused: true, caption: "A little signal from here", pattern: "C.E.G.E.C...G...", cells: {}, step: -1, tempo: 100 },
    weather: { words: "little letters drifting across a changing sky", particles: makeWordParticles("little letters drifting across a changing sky"), mode: "wind" },
    flock: { birds: Array.from({ length: 14 }, (_, i) => ({ x: rand(i, 4), y: rand(i, 7), vx: (rand(i, 2) - 0.5) * 0.2, vy: 0, perched: false })), behavior: "perch" },
    gravity: { objects: [{ x: 0.3, y: 0.3, vx: 0.15, vy: 0, art: "[o]" }], gravity: 0.8, art: "[o]" },
    elastic: { word: "STRETCH", points: Array.from("STRETCH", (_, i) => ({ x: 0.1 + i * 0.8 / 7, y: 0.5, vx: 0, vy: 0 })), stiffness: 18 },
    wires: { nodes: defaultWires(), edges: [[1, 3], [2, 3], [3, 4], [3, 5]], serial: 5, tool: "toggle", wireStart: null, tempo: 110, paused: true },
    logic: { paused: true, a: 1, b: 0, gate: "AND", output: 0, previous: 0, evaluatedA: 1, evaluatedB: 0, reason: "Step to evaluate A AND B." },
    scrubber: { paused: true, frames: [seedLife()], cursor: 0, branch: 0 },
    magnets: { words: "orbit#space moon#space star#space seed#garden leaf#garden moss#garden", particles: makeMagnets("orbit#space moon#space star#space seed#garden leaf#garden moss#garden"), magnets: [{ tag: "space", x: 0.25, y: 0.3 }, { tag: "garden", x: 0.7, y: 0.65 }], selected: 0 },
    alchemist: { route: "density", knob: 0.5, scale: 0.3, speed: 1, density: 1, ink: "foreground", recipe: "waves", inverted: false },
    treasure: { paused: true, folder: "/Home", player: { x: 0.5, y: 0.5 }, selected: "", page: 0 },
    pads: { paused: true, phrase: [], recording: false, loop: false, duration: 4, lastPad: -1, flash: 0 },
    tape: { paused: true, points: [], recording: false, reverse: false, speed: 1, duration: 4, playhead: 0 },
    "prompt-sketch": { source: "ink accent\ntext 4 3 HELLO, LITTLE COMPUTER\nline 4 5 36 5 =\ncircle 24 12 5\nwave", applied: "ink accent\ntext 4 3 HELLO, LITTLE COMPUTER\nline 4 5 36 5 =\ncircle 24 12 5\nwave" },
  })[id] };
  if (restored) restoreCreative(id, data, restored);
  return data;
}
const cellFields = ["cells", "notes", "walls", "boxes", "goals"];
function safeJson(value, depth = 0, budget = { n: 0 }) {
  if (++budget.n > 16000 || depth > 12) throw Error("Project is too complex.");
  if (typeof value === "number") { if (!Number.isFinite(value) || Math.abs(value) > 1e9) throw Error("Invalid project number."); return; }
  if (typeof value === "string") { if (value.length > 16000 || /[^\x20-\x7e\n\r\t]/.test(value)) throw Error("Projects use printable ASCII text (up to 16 KB per field)."); return; }
  if (value === null || typeof value === "boolean") return;
  if (Array.isArray(value)) { if (value.length > 4096) throw Error("Too many project items."); for (const v of value) safeJson(v, depth + 1, budget); return; }
  if (value && typeof value === "object") { for (const [k, v] of Object.entries(value)) { if (["__proto__", "constructor", "prototype"].includes(k)) throw Error("Invalid project key."); safeJson(v, depth + 1, budget); } return; }
  throw Error("Invalid project data.");
}
function cellMap(value, width = 48, height = 20) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Invalid cell map.");
  for (const [k, v] of Object.entries(value)) { const p = /^(\d+),(\d+)$/.exec(k); if (!p || +p[1] >= width || +p[2] >= height || typeof v !== "string" || !/^[\x20-\x7e]$/.test(v)) throw Error("Invalid character cell."); }
}
export function restoreCreative(id, target, source) {
  safeJson(source);
  const next = clone(target);
  for (const [k, base] of Object.entries(target)) if (Object.hasOwn(source, k)) {
    const v = source[k];
    if (base !== null && (typeof base !== typeof v || Array.isArray(base) !== Array.isArray(v)) || v === null && base !== null) throw Error("Invalid project field: " + k);
    next[k] = clone(v);
  }
  for (const field of cellFields) if (next[field]) cellMap(next[field], field === "notes" ? 16 : 48, field === "notes" ? 8 : 20);
  const pointLists = ["points", "creatures", "birds", "objects", "stars", "particles", "magnets", "nodes"];
  for (const list of pointLists) if (next[list]) {
    if (next[list].length > (list === "points" ? 4096 : 128)) throw Error("Too many " + list + ".");
    for (const p of next[list]) if (!p || typeof p !== "object" || !Number.isFinite(p.x) || !Number.isFinite(p.y)) throw Error("Invalid " + list + " position.");
  }
  const numeric = (p, fields) => fields.every(k => Number.isFinite(p[k]));
  if (next.creatures?.some(p => !numeric(p, ["energy", "age"]) || !Number.isInteger(p.x) || !Number.isInteger(p.y) || p.x < 0 || p.x >= WIDTH || p.y < 0 || p.y >= HEIGHT)) throw Error("Invalid creature.");
  for (const list of ["particles", "birds", "objects"]) if (next[list]?.some(p => !numeric(p, ["vx", "vy"]))) throw Error("Invalid velocity.");
  if (next.particles?.some(p => typeof p.text !== "string" || p.text.length > 24 || id === "magnets" && typeof p.tag !== "string")) throw Error("Invalid word fragment.");
  if (next.objects?.some(p => typeof p.art !== "string" || p.art.length > 12)) throw Error("Invalid object art.");
  if (next.stars?.some(p => !/^[CDEFGAB]$/.test(p.pitch))) throw Error("Invalid star pitch.");
  if (next.magnets?.some(p => typeof p.tag !== "string" || p.tag.length > 16)) throw Error("Invalid magnet tag.");
  if (id === "elastic" && (next.points.length !== next.word.length || next.points.some(p => !numeric(p, ["vx", "vy"])))) throw Error("Invalid letter scaffold.");
  if (id === "tape" && next.points.some(p => !Number.isFinite(p.at) || p.at < 0)) throw Error("Invalid gesture time.");
  if (next.values && (next.values.length !== 960 || next.values.some(n => typeof n !== "number" || n < 0 || n > 1))) throw Error("Invalid feedback field.");
  if (next.player && (!Number.isFinite(next.player.x) || !Number.isFinite(next.player.y))) throw Error("Invalid player.");
  if (id === "puzzle" && (!Number.isInteger(next.width) || next.width < 1 || next.width > 48 || !Number.isInteger(next.height) || next.height < 1 || next.height > 20)) throw Error("Invalid puzzle dimensions.");
  if (next.anchor && (!Number.isFinite(next.anchor.x) || !Number.isFinite(next.anchor.y))) throw Error("Invalid frame anchor.");
  if (next.cards) { if (!next.cards.length || next.cards.length > 32 || new Set(next.cards.map(c => c.id)).size !== next.cards.length) throw Error("Use 1 to 32 uniquely identified cards."); for (const c of next.cards) { if (!Number.isInteger(c.id) || typeof c.title !== "string" || c.title.length > 80 || typeof c.body !== "string" || c.body.length > 4000 || typeof c.script !== "string" || c.script.length > 4000 || !Array.isArray(c.links) || c.links.some(n => !next.cards.some(card => card.id === n))) throw Error("Invalid card."); cellMap(c.cells); } }
  if (next.rooms) { if (next.rooms.length !== 2 || !Number.isInteger(next.room) || next.room < 0 || next.room > 1) throw Error("Invalid rooms."); next.rooms.forEach(r => cellMap(r, 24, 12)); }
  if (next.frames) { if (!next.frames.length || next.frames.length > 120) throw Error("Use up to 120 history frames."); next.frames.forEach(f => cellMap(f, 24, 12)); next.cursor = clamp(Math.floor(next.cursor), 0, next.frames.length - 1); }
  if (next.edges) { if (next.nodes.length > 32 || next.edges.length > 64 || next.edges.some(e => !Array.isArray(e) || e.length !== 2 || e.some(n => !next.nodes.some(p => p.id === n)))) throw Error("Invalid wire connections."); for (const p of next.nodes) if (!["clock", "switch", "and", "not", "counter", "note", "draw"].includes(p.type) || !Number.isInteger(p.id) || !Number.isFinite(p.value) || !Number.isFinite(p.count)) throw Error("Invalid circuit node."); }
  if (next.phrase?.some(p => !p || !Number.isFinite(p.at) || !Number.isInteger(p.pad) || p.pad < 0 || p.pad > 15)) throw Error("Invalid recorded phrase.");
  if (next.phrase?.length > 256) throw Error("Use up to 256 phrase notes.");
  if (next.nodes && new Set(next.nodes.map(n => n.id)).size !== next.nodes.length) throw Error("Node IDs must be unique.");
  if (next.back?.some(n => !Number.isInteger(n))) throw Error("Invalid card navigation history.");
  if (next.variants?.some(v => typeof v !== "string" || v.length > 512)) throw Error("Invalid expression variant.");
  if (next.undo) next.undo = []; // Undo is bounded session history, not trusted project content.
  next.clock = Math.max(0, next.clock); next.ticks = Math.max(0, Math.floor(next.ticks)); next.status = "";
  if (Object.hasOwn(next, "duration")) next.duration = clamp(next.duration, 0.5, 3600);
  if (Object.hasOwn(next, "tempo")) next.tempo = clamp(next.tempo, 40, 240);
  if (id === "gallery") compileExpression(next.applied, { variables: ["x", "y", "t"] });
  if (id === "prompt-sketch") compileSketch(next.applied);
  if (["orchestra", "postcards", "constellation", "pads", "wires"].includes(id)) next.paused = true;
  if (id === "pads") { next.loop = false; next.recording = false; }
  if (id === "tape") next.recording = false;
  Object.assign(target, next); return target;
}
export function creativeSnapshot(data) {
  const result = clone(data); for (const k of ["canvas", "undo", "status", "fileId", "fileVersion", "documentCreated", "externalChanged"]) delete result[k];
  return result;
}
export function projectDocument(app, data) { return JSON.stringify({ version: 1, type: "creative-project", app, state: creativeSnapshot(data) }); }
export function parseProject(text) {
  if (typeof text !== "string" || text.length > 128000) throw Error("Creative projects are limited to 128 KB.");
  const doc = JSON.parse(text); if (doc.version !== 1 || doc.type !== "creative-project" || !isCreative(doc.app)) throw Error("Unsupported creative project.");
  return { app: doc.app, data: createCreative(doc.app, doc.state) };
}
export function computeNotebook(text) {
  const values = Object.create(null), results = [];
  for (const line of String(text).split("\n").slice(0, 100)) {
    if (!line.trim() || line.trim().startsWith("#")) { results.push(""); continue; }
    const match = /^\s*([a-z][a-z0-9_]*)\s*=\s*(.+)$/i.exec(line);
    try {
      if (!match) throw Error("Use name = expression");
      const name = match[1].toLowerCase(); if (["pi", "e", "constructor", "prototype", "__proto__"].includes(name)) throw Error("Choose another name");
      const n = compileExpression(match[2], { variables: Object.keys(values) })(values);
      if (!Number.isFinite(n)) throw Error("Result is not finite");
      values[name] = n; results.push(`${name} = ${Number(n.toPrecision(9))}`);
    } catch (e) { results.push("! " + e.message); }
  }
  return { values, results };
}
export function compileSketch(text) {
  if (text.length > 4000) throw Error("Use up to 4 KB of sketch commands.");
  return text.split("\n").filter(l => l.trim() && !l.trim().startsWith("#")).map((line, i) => {
    const [op, ...args] = line.trim().split(/\s+/), error = () => { throw Error("Line " + (i + 1) + ": use text, line, circle, ink, wave or clear."); };
    const counts = { text: 2, line: 4, circle: 3, ink: 0, wave: 0, clear: 0 };
    if (!Object.hasOwn(counts, op)) error();
    const n = counts[op]; if (args.length < n || args.slice(0, n).some(a => !Number.isFinite(Number(a)) || Math.abs(Number(a)) > 200)) error();
    if (op === "ink" && !["foreground", "accent", "panel", "muted"].includes(args[0])) throw Error("Ink uses foreground, accent, panel or muted.");
    return { op, args: [...args.slice(0, n).map(Number), ...args.slice(n)] };
  }).slice(0, 100);
}
