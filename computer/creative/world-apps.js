import { WIDTH as W, HEIGHT as H, key, clamp, parsePuzzle } from "./models.js";
import { moveAdventure, movePuzzle } from "./simulation.js";
import { parentPath, normalizePath, fileName } from "../filesystem.js";
function moves(v, fn) { [["left", "<", -1, 0], ["up", "^", 0, -1], ["down", "v", 0, 1], ["right", ">", 1, 0]].forEach(([id, label, dx, dy]) => v.button(id, label, () => fn(dx, dy), { tooltip: "Move " + id + ". Arrow keys also work." })); }
export function worldApp(v) {
  const { ctx, d, win } = v;
  if (win.app === "terrarium") {
    v.choices("brush", "Place", [["Food", "+"], ["Plant", "v"], ["Creature", "o"], ["Erase", " "]], "brush");
    v.choices("metabolism", "Rules", [["Gentle", 0.5], ["Normal", 1], ["Hungry", 2]], "metabolism");
    ctx.creative.common(v); v.body(); v.cells(d.cells, W, H, { slot: "accent" });
    for (const p of d.creatures) v.plot(p.x, p.y, "o", { slot: "foreground", highlight: p.energy > 25 });
    v.status(`${d.creatures.length}/32 creatures  ${Object.keys(d.cells).length} food/plants  Paint to feed`);
  } else if (win.app === "sand") {
    v.choices("material", "Pour", ["letters", "float", "wall", "erase"], "material");
    v.edit("brush", "Letter", "brush", 1, s => { if (!s.trim()) throw Error("Choose one printable letter."); });
    v.edit("word", "Wall", "word", 30);
    ctx.creative.common(v); v.body(); v.cells(d.cells, W, H, { slot: "accent" }); v.cells(d.walls, W, H, { highlight: true });
    v.status(`${Object.keys(d.cells).length}/960 particles  ${d.material}  Drag to pour`);
  } else if (win.app === "adventure") {
    moves(v, (x, y) => moveAdventure(d, x, y));
    v.button("edit", "Edit", () => d.edit = !d.edit, { active: d.edit });
    v.choices("brush", "Tile", [["Wall", "#"], ["Key", "k"], ["Door", "D"], ["Person", "?"], ["Exit", ">"], ["Treasure", "*"], ["Player", "@"], ["Erase", " "]], "brush");
    v.edit("dialogue", "Dialog", "conversation", 200);
    ctx.creative.common(v, { play: false }); v.body({ width: 24, height: 12, interactive: d.edit });
    v.cells(d.rooms[d.room], 24, 12, { slot: "foreground" }); v.plot(d.player.x, d.player.y, "@", { width: 24, height: 12, highlight: true });
    v.status(d.status || `Room ${d.room + 1}/2  keys ${d.keys}  ${d.edit ? "Paint " + d.brush : "Arrows to walk; k unlocks D"}`);
  } else if (win.app === "puzzle") {
    moves(v, (x, y) => movePuzzle(d, x, y));
    v.button("undo", "Undo", () => { const before = d.undo.pop(); if (before) { Object.assign(d, before); d.status = ""; } }, { disabled: !d.undo.length });
    v.button("edit", "Edit", () => d.edit = !d.edit, { active: d.edit });
    v.choices("brush", "Tile", [["Wall", "#"], ["Box", "$"], ["Goal", "."], ["Player", "@"], ["Erase", " "]], "brush");
    v.choices("push", "Push", [["Enabled", true], ["Disabled", false]], "push");
    ctx.creative.common(v, { play: false }); v.body({ width: d.width, height: d.height, interactive: d.edit });
    v.cells(d.walls, d.width, d.height, { slot: "muted" }); v.cells(d.goals, d.width, d.height, { slot: "accent" });
    for (const [k] of Object.entries(d.boxes)) { const [x, y] = k.split(",").map(Number); v.plot(x, y, d.goals[k] ? "*" : "$", { width: d.width, height: d.height, highlight: !!d.goals[k], slot: "accent" }); }
    v.plot(d.player.x, d.player.y, "@", { width: d.width, height: d.height, highlight: true });
    v.status(d.status || `${d.moves} moves  ${d.edit ? "Edit: " + d.brush : "Push boxes onto dots. Undo is reversible."}`);
  } else if (win.app === "flock") {
    v.button("add", "Add", () => { if (d.birds.length < 64) d.birds.push({ x: 0.5, y: 0.2, vx: 0.2, vy: 0, perched: false }); }, { disabled: d.birds.length >= 64 });
    v.choices("behavior", "Behavior", ["perch", "fly"], "behavior");
    ctx.creative.common(v); v.body();
    const edges = ctx.creative.edges(win); edges.forEach(e => v.line({ x: e.x, y: e.y }, { x: e.x + e.width, y: e.y }, "-", "muted"));
    d.birds.forEach((p, i) => v.norm(p, p.perched ? "v" : Math.floor(d.clock * 8 + i) % 2 ? "v" : "^", "foreground", p.perched && i % 3 === 0));
    v.status(`${d.birds.length}/64 birds  ${d.birds.filter(p => p.perched).length} perched  Pointer scatters`);
  } else if (win.app === "gravity") {
    v.choices("object", "Object", ["[o]", "(*)", "BOX", "<>"], "art");
    v.choices("gravity", "Gravity", [["Moon", 0.2], ["Earth", 0.8], ["Heavy", 1.6]], "gravity");
    ctx.creative.common(v); v.body();
    ctx.creative.edges(win).forEach(e => v.line({ x: e.x, y: e.y }, { x: e.x + e.width, y: e.y }, "-", "muted"));
    v.line({ x: 0, y: 0.95 }, { x: 1, y: 0.95 }, "=", "foreground");
    d.objects.forEach(p => v.norm(p, p.art, "accent", Math.abs(p.vy) > 0.3));
    v.status(`${d.objects.length}/24 objects  Click tosses; drag to throw`);
  } else if (win.app === "treasure") {
    if (ctx.fs.stat(d.folder)?.type !== "dir") d.folder = "/";
    const entries = ctx.creative.entries(win), all = ctx.fs.list(d.folder);
    const enter = () => { const entry = ctx.fs.stat(d.selected); if (!entry) return; if (entry.type === "dir") { d.folder = d.selected; d.selected = ""; d.page = 0; } else ctx.openPath(d.selected); };
    v.button("up", "Up", () => { d.folder = parentPath(d.folder); d.selected = ""; d.page = 0; });
    v.button("open", "Open", enter, { disabled: !d.selected, tooltip: "Open the selected real virtual file, or enter its folder." });
    v.button("new", "New note", () => ctx.prompt("Create a treasure", "File name", "treasure.txt", async name => { if (!/^[\x20-\x7e]{1,60}$/.test(name) || /[\\/]/.test(name)) throw Error("Choose a simple file name."); const path = normalizePath(name, d.folder); if (ctx.fs.stat(path)) throw Error("That file already exists."); await ctx.fs.write(path, "You found this note. Make it yours.\n"); d.selected = path; ctx.openPath(path); }));
    v.button("page", "Next", () => { d.page = ((d.page ?? 0) + 1) % Math.max(1, Math.ceil(all.length / 16)); }, { disabled: all.length <= 16 });
    ctx.creative.common(v, { play: false }); const r = v.body();
    entries.forEach((entry, i) => {
      const p = { x: i % 4 / 4 + 0.04, y: Math.floor(i / 4) / 4 + 0.06 }, width = Math.max(2, Math.floor(r.width / 4) - 1);
      const label = (entry.type === "dir" ? "+" : ":") + entry.name;
      const x = r.x + Math.floor(p.x * r.width), y = r.y + Math.floor(p.y * r.height);
      v.text(x, y, label, "foreground", d.selected === entry.path, width);
    });
    v.norm(d.player, "@", "accent", false);
    if (!entries.length) v.text(r.x + 1, r.y + 1, "Empty room. New note creates a file.", "foreground", false, r.width - 2);
    v.status(d.folder + (d.selected ? " > " + fileName(d.selected) : "  Click an object; Open enters it"));
  }
}
