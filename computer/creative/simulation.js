import { WIDTH as W, HEIGHT as H, clamp, key, clone, rand, lineCells, lifeStep, makeWordParticles, makeMagnets } from "./models.js";
import { noteMidi } from "./audio.js";

const runtimes = new WeakMap();
export function runtime(data) { if (!runtimes.has(data)) runtimes.set(data, { pointer: null, held: null, accumulator: 0, beat: -1, lastPoint: null }); return runtimes.get(data); }
export function evaluateGate(gate, a, b) { return gate === "OR" ? +(!!a || !!b) : gate === "XOR" ? +(!!a !== !!b) : gate === "NOT" ? +!a : +(!!a && !!b); }
export function stepLogic(d) {
  d.previous = d.output; d.output = evaluateGate(d.gate, d.a, d.b); d.evaluatedA = d.a; d.evaluatedB = d.b; d.ticks++;
  d.reason = `${d.gate}: ${d.gate === "NOT" ? "A=" + d.a : "A=" + d.a + " B=" + d.b} => ${d.output}. ${d.output === d.previous ? "Output held." : "Output changed."}`;
}
export function stepWires(d, sound = () => {}) {
  const before = new Map(d.nodes.map(n => [n.id, n.value])); d.ticks++;
  for (const n of d.nodes) {
    const inputs = d.edges.filter(e => e[1] === n.id).map(e => before.get(e[0]) ?? 0), on = inputs.some(Boolean);
    if (n.type === "clock") n.value = d.ticks % 2;
    else if (n.type === "switch") continue;
    else if (n.type === "and") n.value = +(inputs.length > 0 && inputs.every(Boolean));
    else if (n.type === "not") n.value = +!on;
    else { n.value = +on; if (on && !before.get(n.id)) { n.count++; if (n.type === "note") sound(60 + n.count % 5 * 2); } }
  }
}
export function scrubStep(d) {
  if (d.cursor < d.frames.length - 1) { d.frames.splice(d.cursor + 1); d.branch++; }
  d.frames.push(lifeStep(d.frames[d.cursor])); if (d.frames.length > 120) d.frames.shift(); d.cursor = d.frames.length - 1; d.ticks++;
}
export function sandStep(d) {
  const cells = d.cells, entries = Object.entries(cells).sort((a, b) => +b[0].split(",")[1] - +a[0].split(",")[1]), moved = new Set();
  for (const [k, c] of entries) {
    if (c === "#" || moved.has(k) || cells[k] !== c) continue;
    const [x, y] = k.split(",").map(Number), dy = /[.,:;'`]/.test(c) ? -1 : 1, side = rand(d.ticks + x, y) > 0.5 ? 1 : -1;
    for (const dx of [0, side, -side]) { const nx = x + dx, ny = y + dy, at = key(nx, ny); if (nx >= 0 && nx < W && ny >= 0 && ny < H && !cells[at] && !d.walls?.[at]) { delete cells[k]; cells[at] = c; moved.add(at); break; } }
  }
}
export function feedbackStep(d) {
  const next = Array(W * H).fill(0), at = (x, y) => x >= 0 && x < W && y >= 0 && y < H ? d.values[y * W + x] : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const source = Math.max(at(x - d.offset, y), at(x, y - 1) * 0.93, d.mirror ? at(W - 1 - x, y) * 0.96 : 0) * d.decay;
    next[y * W + x] = source < d.threshold ? 0 : source;
  }
  d.values = next;
}
export function movePuzzle(d, dx, dy) {
  if (d.edit) return false;
  const p = d.player, nx = p.x + dx, ny = p.y + dy, to = key(nx, ny);
  if (nx < 0 || ny < 0 || nx >= d.width || ny >= d.height || d.walls[to]) return false;
  if (d.boxes[to]) { const next = key(nx + dx, ny + dy); if (!d.push || d.walls[next] || d.boxes[next] || nx + dx < 0 || ny + dy < 0 || nx + dx >= d.width || ny + dy >= d.height) return false; }
  d.undo.push({ boxes: clone(d.boxes), player: { ...p }, moves: d.moves }); d.undo = d.undo.slice(-100);
  if (d.boxes[to]) { delete d.boxes[to]; d.boxes[key(nx + dx, ny + dy)] = "$"; }
  d.player = { x: nx, y: ny }; d.moves++;
  d.status = Object.keys(d.goals).every(k => d.boxes[k]) ? "Solved! Every box is on a goal." : ""; return true;
}
export function moveAdventure(d, dx, dy) {
  if (d.edit) return false;
  const x = d.player.x + dx, y = d.player.y + dy, k = key(x, y), room = d.rooms[d.room], c = room[k];
  if (x < 0 || y < 0 || x >= 24 || y >= 12 || c === "#") return false;
  if (c === "D") { if (!d.keys) { d.status = "The door needs a key (k)."; return true; } d.keys--; delete room[k]; d.status = "Unlocked."; }
  else if (c === "k") { d.keys++; delete room[k]; d.status = "Picked up a key."; }
  else if (c === "?") d.status = d.conversation;
  else if (c === "*") { delete room[k]; d.status = "A tiny treasure. Make another in Edit."; }
  else if (c === ">") { d.room = 1 - d.room; d.player = { x: 3, y: 5 }; d.status = "Entered room " + (d.room + 1); return true; }
  d.player = { x, y }; return true;
}
export function padTap(d, pad, sound = () => {}) {
  if (pad < 0 || pad > 15) return;
  sound(48 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36][pad]);
  d.lastPad = pad; d.flash = d.clock + 0.22;
  if (d.recording && d.phrase.length < 256) d.phrase.push({ pad, at: d.clock });
}
export function stepCreative(id, d, dt, env = {}) {
  if (d.paused && !(id === "pads" && (d.recording || d.flash > d.clock))) return false;
  const rt = runtime(d), oldClock = d.clock; d.clock += clamp(dt, 0, 0.1); rt.accumulator += dt;
  const sound = env.sound ?? (() => {});
  if (["orchestra", "postcards"].includes(id)) {
    const beat = Math.floor(d.clock * d.tempo / 60 * 4);
    if (rt.beat !== beat) { rt.beat = beat; d.step = beat % 16;
      if (id === "orchestra") { for (let y = 0; y < 8; y++) { const c = d.notes[key(d.step, y)]; if (c) sound(noteMidi(c, y < 4 ? 4 : 3)); } }
      else { const c = d.pattern[d.step % Math.max(1, d.pattern.length)]; if (/[CDEFGAB]/i.test(c ?? "")) sound(noteMidi(c)); }
    }
  }
  if (id === "constellation") {
    const old = d.angle; d.angle += dt * d.tempo / 60 * Math.PI / 2;
    for (const p of d.stars) { const a = (Math.atan2(p.y - 0.5, p.x - 0.5) + Math.PI * 2) % (Math.PI * 2); if (Math.floor((d.angle - a) / (Math.PI * 2)) > Math.floor((old - a) / (Math.PI * 2))) sound(noteMidi(p.pitch)); }
  }
  if (id === "pads" && d.loop && d.phrase.length) {
    const cycle = Math.max(0.5, d.duration);
    for (const n of d.phrase) if (Math.floor((d.clock - n.at) / cycle) > Math.floor((oldClock - n.at) / cycle)) { d.lastPad = n.pad; d.flash = d.clock + 0.22; sound(48 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36][n.pad]); }
  }
  if (id === "tape") d.playhead = d.duration ? d.clock * d.speed % d.duration : 0;
  if (id === "loom") d.row = Math.floor(d.clock * 5);
  if (id === "elastic") {
    d.points.forEach((p, i) => { if (rt.held === i) return; const target = 0.1 + i * 0.8 / Math.max(1, d.points.length); p.vx += (target - p.x) * d.stiffness * dt; p.vy += (0.5 - p.y) * d.stiffness * dt; p.vx *= Math.exp(-5 * dt); p.vy *= Math.exp(-5 * dt); p.x = clamp(p.x + p.vx * dt, 0.02, 0.98); p.y = clamp(p.y + p.vy * dt, 0.02, 0.98); });
  }
  if (["weather", "magnets"].includes(id)) {
    for (const p of d.particles) {
      let target, sign = 1;
      if (id === "magnets") target = d.magnets.find(m => m.tag === p.tag);
      else if (rt.pointer) { target = rt.pointer; sign = d.mode === "attract" ? 1 : d.mode === "repel" ? -1 : 0; }
      if (target) { const dx = target.x - p.x, dy = target.y - p.y, distance = Math.max(0.03, Math.hypot(dx, dy)); if (sign) { p.vx += dx / distance * dt * (id === "magnets" ? 0.15 : 0.4) * sign; p.vy += dy / distance * dt * (id === "magnets" ? 0.15 : 0.4) * sign; } else if (distance < 0.3) { p.vx += 0.6 * dt; p.vy += Math.sin(d.clock + p.x * 9) * 0.3 * dt; } }
      if (id === "weather") p.vx += 0.02 * dt;
      p.vx *= Math.exp(-2 * dt); p.vy *= Math.exp(-2 * dt); p.x = (p.x + p.vx * dt + 1) % 1; p.y = (p.y + p.vy * dt + 1) % 1;
    }
  }
  if (id === "flock") for (let i = 0; i < d.birds.length; i++) {
    const p = d.birds[i], near = rt.pointer && Math.hypot(p.x - rt.pointer.x, p.y - rt.pointer.y) < 0.2;
    const edges = env.edges ?? [{ x: 0, y: 0.85, width: 1 }], edge = edges[i % Math.max(1, edges.length)] ?? { x: 0, y: 0.85, width: 1 };
    const targetX = clamp(edge.x + edge.width * (0.15 + rand(i, 9) * 0.7), 0.03, 0.97), targetY = clamp(edge.y - 0.02, 0.08, 0.9);
    if (near || d.behavior === "fly") { p.vx += ((near ? p.x - rt.pointer.x : Math.cos(d.clock + i)) * 2) * dt; p.vy += ((near ? p.y - rt.pointer.y : Math.sin(d.clock * 2 + i)) * 2) * dt; p.perched = false; }
    else { p.vx += (targetX - p.x) * 1.5 * dt; p.vy += (targetY - p.y) * 1.5 * dt; p.perched = Math.hypot(p.x - targetX, p.y - targetY) < 0.04; }
    p.vx *= Math.exp(-1.7 * dt); p.vy *= Math.exp(-1.7 * dt); p.x = clamp(p.x + p.vx * dt, 0.01, 0.98); p.y = clamp(p.y + p.vy * dt, 0.03, 0.93);
  }
  if (id === "gravity") for (let i = 0; i < d.objects.length; i++) {
    if (rt.held === i) continue; const p = d.objects[i], before = p.y;
    p.vy += d.gravity * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.x < 0.02 || p.x > 0.92) { p.x = clamp(p.x, 0.02, 0.92); p.vx *= -0.65; }
    for (const e of env.edges ?? []) if (before <= e.y && p.y >= e.y && p.x >= e.x && p.x <= e.x + e.width && p.vy > 0) { p.y = e.y - 0.005; p.vy *= -0.6; }
    if (p.y > 0.9) { p.y = 0.9; p.vy *= -0.6; p.vx *= 0.93; if (Math.abs(p.vy) < 0.02) p.vy = 0; }
  }
  const interval = ["logic", "scrubber"].includes(id) ? 0.25 : id === "wires" ? 60 / d.tempo / 2 : 0.1;
  if (rt.accumulator >= interval) {
    rt.accumulator %= interval; d.ticks++;
    if (id === "sand") sandStep(d);
    if (id === "feedback") feedbackStep(d);
    if (id === "scrubber") scrubStep(d);
    if (id === "logic") stepLogic(d);
    if (id === "wires") stepWires(d, sound);
    if (id === "terrarium") {
      if (rand(d.ticks, 8) > 0.65) { const x = Math.floor(rand(d.ticks, 2) * W), y = Math.floor(rand(d.ticks, 3) * H); if (!d.cells[key(x, y)]) d.cells[key(x, y)] = "v"; }
      const newborn = [];
      d.creatures = d.creatures.filter((p, i) => {
        p.age++; p.energy -= 0.12 * d.metabolism;
        const options = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => p.x + dx >= 0 && p.x + dx < W && p.y + dy >= 0 && p.y + dy < H);
        const food = options.find(([dx, dy]) => d.cells[key(p.x + dx, p.y + dy)] === "+" || d.cells[key(p.x + dx, p.y + dy)] === "v");
        const [dx, dy] = food ?? options[Math.floor(rand(d.ticks, i + 1) * options.length)]; p.x += dx; p.y += dy;
        if (d.cells[key(p.x, p.y)]) { delete d.cells[key(p.x, p.y)]; p.energy += 6; }
        if (p.energy > 34 && d.creatures.length + newborn.length < 32) { p.energy *= 0.5; newborn.push({ x: p.x, y: p.y, energy: p.energy, age: 0 }); }
        return p.energy > 0;
      }).concat(newborn);
    }
  }
  return true;
}
function nearest(points, p, distance = 0.12) { let chosen = null, best = distance; points.forEach((v, i) => { const n = Math.hypot(p.x - v.x, p.y - v.y); if (n < best) { chosen = i; best = n; } }); return chosen; }
export function creativePointer(id, d, phase, p, env = {}) {
  const rt = runtime(d); if (p) p = { x: clamp(p.x, 0, 0.999), y: clamp(p.y, 0, 0.999) };
  rt.pointer = p;
  if (phase === "hover") return false;
  if (phase === "up") { rt.held = null; rt.lastPoint = null; return false; }
  if (!p) return false;
  const down = phase === "down", x = Math.floor(p.x * W), y = Math.floor(p.y * H);
  if (id === "orchestra" && down) { const k = key(p.x * 16, p.y * 8); if (d.notes[k]) delete d.notes[k]; else d.notes[k] = ["C", "D", "E", "F", "G", "A", "B", "C"][Math.floor(p.y * 8)]; }
  if (id === "recursive") { d.anchor.x = clamp(p.x, 0.05, 0.65); d.anchor.y = clamp(p.y, 0.05, 0.55); }
  if (id === "terrarium") { if (d.brush === "o") { if (down && d.creatures.length < 32) d.creatures.push({ x, y, energy: 20, age: 0 }); } else if (d.brush === " ") delete d.cells[key(x, y)]; else d.cells[key(x, y)] = d.brush; }
  if (id === "wobble") {
    if (down) { d.undo.push(clone(d.cells)); d.undo = d.undo.slice(-30); }
    const last = rt.lastPoint ?? { x, y }; lineCells(last.x, last.y, x, y, (x, y) => { if (d.brush === " ") delete d.cells[key(x, y)]; else d.cells[key(x, y)] = d.brush; }); rt.lastPoint = { x, y };
  }
  if (id === "feedback") { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (x + dx >= 0 && x + dx < W && y + dy >= 0 && y + dy < H) d.values[(y + dy) * W + x + dx] = 1; }
  if (id === "sand") {
    if (d.material === "erase") { delete d.cells[key(x, y)]; delete d.walls[key(x, y)]; }
    else if (d.material === "wall") { [...d.word].slice(0, W - x).forEach((c, i) => { d.walls[key(x + i, y)] = c; delete d.cells[key(x + i, y)]; }); }
    else if (!d.walls[key(x, y)]) d.cells[key(x, y)] = d.material === "float" ? ":" : d.brush;
  }
  if (id === "cards" && d.sketch) { const c = d.cards.find(c => c.id === d.selected) ?? d.cards[0]; c.cells[key(x, y)] = d.brush; }
  if (id === "adventure" && d.edit) { const k = key(p.x * 24, p.y * 12); if (d.brush === " ") delete d.rooms[d.room][k]; else if (d.brush === "@") d.player = { x: Math.floor(p.x * 24), y: Math.floor(p.y * 12) }; else d.rooms[d.room][k] = d.brush; }
  if (id === "puzzle" && d.edit) {
    const px = Math.floor(p.x * d.width), py = Math.floor(p.y * d.height), k = key(px, py); delete d.walls[k]; delete d.boxes[k]; delete d.goals[k];
    if (d.brush === "#") d.walls[k] = "#"; if (d.brush === "$") d.boxes[k] = "$"; if (d.brush === ".") d.goals[k] = "."; if (d.brush === "@") d.player = { x: px, y: py }; d.undo = []; d.status = "Edited level. Save retains this layout.";
  }
  if (id === "constellation" && down) { const at = nearest(d.stars, p, 0.05); if (at !== null) d.stars.splice(at, 1); else if (d.stars.length < 32) d.stars.push({ ...p, pitch: d.pitch }); }
  if (id === "postcards") d.cells[key(x, y)] = d.brush;
  if (id === "gravity") {
    if (down) { rt.held = nearest(d.objects, p); if (rt.held === null && d.objects.length < 24) { d.objects.push({ ...p, vx: 0.2, vy: -0.4, art: d.art }); rt.held = d.objects.length - 1; } }
    const held = d.objects[rt.held]; if (held && !down) { held.vx = clamp((p.x - held.x) * 12, -2, 2); held.vy = clamp((p.y - held.y) * 12, -2, 2); held.x = p.x; held.y = p.y; }
  }
  if (id === "elastic") { if (down) rt.held = nearest(d.points, p, 0.2); const v = d.points[rt.held]; if (v) { v.x = p.x; v.y = p.y; v.vx = v.vy = 0; } }
  if (id === "wires" && down) {
    const at = nearest(d.nodes, p), node = d.nodes[at];
    if (node && d.tool === "wire") {
      if (d.wireStart === null) d.wireStart = node.id;
      else { if (d.wireStart !== node.id && d.edges.length < 64 && !d.edges.some(e => e[0] === d.wireStart && e[1] === node.id)) d.edges.push([d.wireStart, node.id]); d.wireStart = null; }
    } else if (node && d.tool === "delete") { d.nodes = d.nodes.filter(n => n !== node); d.edges = d.edges.filter(e => !e.includes(node.id)); }
    else if (node && d.tool === "move") rt.held = at;
    else if (node?.type === "switch") node.value = +!node.value;
  }
  if (id === "wires" && phase === "move" && d.tool === "move" && d.nodes[rt.held]) Object.assign(d.nodes[rt.held], p);
  if (id === "scrubber") { if (down) { if (d.cursor < d.frames.length - 1) { d.frames.splice(d.cursor + 1); d.branch++; } rt.erase = !!d.frames[d.cursor][key(p.x * 24, p.y * 12)]; } const k = key(p.x * 24, p.y * 12); if (rt.erase) delete d.frames[d.cursor][k]; else d.frames[d.cursor][k] = "O"; }
  if (id === "magnets") { if (down) rt.held = nearest(d.magnets, p, 0.2); const m = d.magnets[rt.held]; if (m) { Object.assign(m, p); d.selected = rt.held; } }
  if (id === "pads" && down) padTap(d, Math.floor(p.y * 4) * 4 + Math.floor(p.x * 4), env.sound);
  if (id === "tape" && d.recording && d.points.length < 4096) d.points.push({ ...p, at: d.clock, break: down });
  if (id === "treasure" && down) { const entries = env.entries ?? [], index = Math.min(entries.length - 1, Math.floor(p.y * 4) * 4 + Math.floor(p.x * 4)); if (entries[index]) d.selected = entries[index].path; d.player = p; }
  return true;
}
export function creativeKey(id, d, code, env = {}) {
  const vectors = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  if (vectors[code]) {
    if (id === "puzzle") { movePuzzle(d, ...vectors[code]); return true; }
    if (id === "adventure") { moveAdventure(d, ...vectors[code]); return true; }
    if (id === "treasure") { const [dx, dy] = vectors[code]; d.player.x = clamp(d.player.x + dx * 0.04, 0, 0.99); d.player.y = clamp(d.player.y + dy * 0.08, 0, 0.99); const entries = env.entries ?? []; const index = Math.floor(d.player.y * 4) * 4 + Math.floor(d.player.x * 4); d.selected = entries[index]?.path ?? ""; return true; }
  }
  if (id === "pads") { const pad = "asdfghjkqwertyui".indexOf(code.toLowerCase()); if (code.length === 1 && pad >= 0) { padTap(d, pad, env.sound); return true; } }
  return false;
}
export function setCreativeWords(id, d, words) { d.words = words.slice(0, 1000); d.particles = id === "magnets" ? makeMagnets(d.words) : makeWordParticles(d.words); }
