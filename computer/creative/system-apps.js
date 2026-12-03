import { clamp, clone, key, lifeStep, seedLife } from "./models.js";
import { evaluateGate, stepLogic, stepWires, scrubStep } from "./simulation.js";
export function systemApp(v) {
  const { ctx, d, win, ui } = v;
  if (win.app === "recursive") {
    v.choices("depth", "Depth", [2, 3, 4, 5, 7], "depth");
    v.button("source", "Source", () => ctx.menu([{ label: "Live clock", action: v.change(() => d.source = "") }, ...ctx.manager.windows.filter(w => w !== win && w.surface).map(w => ({ label: w.title, checked: d.source === w.id, action: v.change(() => d.source = w.id) }))]));
    ctx.creative.common(v); const r = v.body();
    const source = ctx.manager.windows.find(w => w.id === d.source)?.surface;
    const rt = ctx.creative.runtime(d);
    if (!d.paused || !rt.sourceFrame || rt.sourceId !== d.source) { rt.sourceId = d.source; rt.sourceFrame = source ? source.text().split("\n") : ["+------ DESKTOP ------+", "| " + new Date().toLocaleTimeString("en-GB") + "           |", "| [Home]  [Projects]  |", "|    a live window    |", "+---------------------+"]; }
    const lines = rt.sourceFrame;
    const sourceWidth = Math.max(...lines.map(l => l.length));
    let box = { ...r };
    for (let depth = 0; depth < d.depth && box.width >= 5 && box.height >= 3; depth++) {
      const scale = Math.min(1, (box.width - 2) / sourceWidth, (box.height - 2) / lines.length), sw = Math.max(1, Math.floor(sourceWidth * scale)), sh = Math.max(1, Math.floor(lines.length * scale)), ox = Math.floor((box.width - sw) / 2), oy = Math.floor((box.height - sh) / 2);
      for (let y = 1; y < box.height - 1; y++) for (let x = 1; x < box.width - 1; x++) { const sy = Math.floor((y - oy) / sh * lines.length), sx = Math.floor((x - ox) / sw * sourceWidth), c = x >= ox && x < ox + sw && y >= oy && y < oy + sh ? lines[sy]?.[sx] ?? " " : " "; v.text(box.x + x, box.y + y, c); }
      v.text(box.x, box.y, "+" + "-".repeat(box.width - 2) + "+", "foreground", true, box.width);
      v.text(box.x, box.y + box.height - 1, "+" + "-".repeat(box.width - 2) + "+", "foreground", false, box.width);
      for (let y = 1; y < box.height - 1; y++) { v.text(box.x, box.y + y, "|"); v.text(box.x + box.width - 1, box.y + y, "|"); }
      const insetX = Math.max(1, Math.floor(box.width * d.anchor.x)), insetY = Math.max(1, Math.floor(box.height * d.anchor.y));
      box = { x: box.x + insetX, y: box.y + insetY, width: Math.min(box.width - insetX - 1, Math.floor(box.width * 0.72)), height: Math.min(box.height - insetY - 1, Math.floor(box.height * 0.72)) };
    }
    v.status(`depth ${d.depth}  Drag frame  ${source ? "Live source window" : "Live clock"}`);
  } else if (win.app === "wires") {
    v.choices("tool", "Tool", ["toggle", "wire", "move", "delete"], "tool", { tooltip: "Wire: click a source, then a destination. Delete removes a node and its connections." });
    v.button("add", "Add", () => ctx.menu(["clock", "switch", "and", "not", "counter", "note", "draw"].map(type => ({ label: type, disabled: d.nodes.length >= 32, action: v.change(() => { d.nodes.push({ id: ++d.serial, type, x: 0.25 + d.serial % 4 * 0.15, y: 0.3 + d.serial % 3 * 0.2, value: 0, count: 0 }); }) }))));
    v.button("step", "Step", () => stepWires(d, midi => ctx.creative.audio.note(win.id, midi)));
    ctx.creative.common(v); v.body();
    for (const [from, to] of d.edges) { const a = d.nodes.find(n => n.id === from), b = d.nodes.find(n => n.id === to); if (a && b) v.line(a, b, a.value ? ":" : ".", a.value ? "accent" : "muted"); }
    for (const n of d.nodes) v.norm(n, (n.type === "draw" ? n.value ? "[*]" : "[ ]" : n.type === "counter" ? "#" + n.count : n.type === "switch" ? "S" + n.value : n.type === "clock" ? "@" + n.value : n.type === "note" ? "N" + n.value : n.type.toUpperCase()), n.value ? "accent" : "foreground", !!n.value || d.wireStart === n.id);
    v.status(`${d.tool}  ${d.wireStart ? "from #" + d.wireStart + ": choose destination" : d.nodes.length + " nodes / " + d.edges.length + " wires"}  tick ${d.ticks}`);
  } else if (win.app === "logic") {
    v.button("a", "A=" + d.a, () => d.a = +!d.a); v.button("b", "B=" + d.b, () => d.b = +!d.b);
    v.choices("gate", "Gate", ["AND", "OR", "XOR", "NOT"], "gate");
    v.button("step", "Step", () => stepLogic(d)); ctx.creative.common(v); const r = v.body({ interactive: false });
    const gateX = r.x + Math.floor(r.width * 0.42), cy = r.y + Math.min(3, r.height - 1);
    v.text(r.x + 1, cy, "A " + d.a + " -->", "foreground", true, 9);
    if (r.height > 4) v.text(r.x + 1, cy + 2, "B " + d.b + " -->", "foreground", true, 9);
    v.text(gateX, cy + 1, "[" + d.gate + "] -> " + d.output, "foreground", d.output !== d.previous, r.width - (gateX - r.x));
    const table = r.y + 7;
    if (r.height > 10) { v.text(r.x + 1, table, "A B | OUT", "foreground", true); for (let i = 0; i < 4; i++) v.text(r.x + 1, table + 1 + i, `${i >> 1} ${i % 2} |  ${evaluateGate(d.gate, i >> 1, i % 2)}`, "foreground", (i >> 1) === d.evaluatedA && i % 2 === d.evaluatedB); }
    if (r.height >= 3) { const lines = [d.reason.slice(0, r.width), d.reason.slice(r.width, r.width * 2)]; lines.forEach((s, i) => v.text(r.x, r.y + r.height - 2 + i, s, "foreground", true, r.width)); }
    v.status(`tick ${d.ticks}  ${d.a !== d.evaluatedA || d.b !== d.evaluatedB ? "Inputs changed; Step to propagate" : "Output evaluated"}`);
  } else if (win.app === "scrubber") {
    v.button("back", "<", () => { d.paused = true; d.cursor = Math.max(0, d.cursor - 1); });
    v.button("step", "Step", () => scrubStep(d));
    v.button("forward", ">", () => { d.paused = true; d.cursor = Math.min(d.frames.length - 1, d.cursor + 1); });
    v.button("shape", "Stamp", () => ctx.menu([
      { label: "Glider", action: v.change(() => { branch(d); Object.assign(d.frames[d.cursor], seedLife()); }) },
      { label: "Blinker", action: v.change(() => { branch(d); for (let x = 10; x < 13; x++) d.frames[d.cursor][key(x, 5)] = "O"; }) },
      { label: "R-pentomino", action: v.change(() => { branch(d); [[11, 4], [12, 4], [10, 5], [11, 5], [11, 6]].forEach(([x, y]) => d.frames[d.cursor][key(x, y)] = "O"); }) },
    ]));
    ctx.creative.common(v); v.body({ width: 24, height: 12 }); v.cells(d.frames[d.cursor], 24, 12, { slot: "accent" });
    v.status(`frame ${d.cursor + 1}/${d.frames.length} (max 120)  branch ${d.branch}  Paint edits past`);
  }
}
function branch(d) { if (d.cursor < d.frames.length - 1) { d.frames.splice(d.cursor + 1); d.branch++; } }
