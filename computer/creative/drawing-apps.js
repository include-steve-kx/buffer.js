import { WIDTH as W, HEIGHT as H, clamp, key, rand, compileSketch } from "./models.js";
import { compileExpression } from "../utility-models.js";
export function drawingApp(v) {
  const { ctx, d, win } = v;
  if (win.app === "wobble") {
    v.choices("brush", "Brush", ["#", "*", "@", ["Erase", " "]], "brush");
    v.button("undo", "Undo", () => { if (d.undo.length) d.cells = d.undo.pop(); }, { disabled: !d.undo.length });
    ctx.creative.common(v); v.body();
    const frame = d.paused ? 0 : Math.floor(d.clock * 8) % 3;
    for (const [k, c] of Object.entries(d.cells)) { const [x, y] = k.split(",").map(Number), offset = frame ? Math.floor(rand(x + y * 48, frame) * 3) - 1 : 0; v.plot(clamp(x + offset, 0, W - 1), y, c, { slot: "accent" }); }
    v.status(`${Object.keys(d.cells).length} original cells  frame ${frame + 1}/3  Drag to draw`);
  } else if (win.app === "feedback") {
    v.choices("mirror", "Mirror", [["On", true], ["Off", false]], "mirror");
    v.choices("offset", "Offset", [-2, -1, 0, 1, 2], "offset");
    v.choices("decay", "Decay", [0.8, 0.94, 0.99, 1], "decay");
    v.choices("threshold", "Threshold", [0, 0.08, 0.3, 0.6], "threshold");
    ctx.creative.common(v); const r = v.body(), ramp = " .:-=+*#%@";
    for (let y = 0; y < r.height; y++) for (let x = 0; x < r.width; x++) { const n = d.values[Math.floor(y / r.height * H) * W + Math.floor(x / r.width * W)]; v.text(r.x + x, r.y + y, ramp[Math.min(9, Math.floor(n * 10))], "foreground"); }
    v.status(`Generation ${d.ticks}  Drag to seed feedback`);
  } else if (win.app === "loom") {
    v.edit("notation", "Threads", "notation", 64);
    v.choices("weave", "Weave", ["plain", "twill", "basket"], "weave");
    ctx.creative.common(v); const r = v.body({ interactive: false });
    const notation = d.notation || ".";
    for (let y = 0; y < r.height; y++) for (let x = 0; x < r.width; x++) {
      const row = y + d.row, on = d.weave === "plain" ? (x + row) % 2 : d.weave === "basket" ? (Math.floor(x / 2) + Math.floor(row / 2)) % 2 : (x + row) % 4 < 2;
      v.text(r.x + x, r.y + y, notation[(on ? x : row) % notation.length], on ? "accent" : "foreground");
    }
    v.status(`${d.weave}  ${notation}  More > Export frame saves a stamp`);
  } else if (win.app === "gallery") {
    v.button("apply", "Apply", () => { compileExpression(d.expression, { variables: ["x", "y", "t"] }); d.applied = d.expression; });
    v.button("variant", "Keep", () => { if (!d.variants.includes(d.applied)) d.variants = [...d.variants, d.applied].slice(-16); d.status = "Variant saved in this gallery."; });
    v.button("variants", "Variants", () => ctx.menu(d.variants.map((s, i) => ({ label: (i + 1) + ". " + s.slice(0, 34), action: v.change(() => d.applied = d.expression = s) }))));
    ctx.creative.common(v); const r = v.body({ interactive: false });
    v.field("expression", "Cell expression (x, y, t)", d.expression, { ...r, height: 1 }, value => d.expression = value, { max: 512, submit: v.change(() => { compileExpression(d.expression, { variables: ["x", "y", "t"] }); d.applied = d.expression; }), tooltip: "Arithmetic only: sin, cos, sqrt, powers, x, y and t. Apply to commit." });
    r.y += 2; r.height = Math.max(1, r.height - 2); v.rect = r;
    const rt = ctx.creative.runtime(d); if (rt.expression !== d.applied) { rt.fn = compileExpression(d.applied, { variables: ["x", "y", "t"] }); rt.expression = d.applied; }
    const ramp = " .:-=+*#%@";
    for (let y = 0; y < r.height; y++) for (let x = 0; x < r.width; x++) { const n = rt.fn({ x: x / r.width * W, y: y / r.height * H, t: d.clock }); v.text(r.x + x, r.y + y, Number.isFinite(n) ? ramp[clamp(Math.floor((n + 2) / 4 * 10), 0, 9)] : " "); }
    v.status(d.status || `${d.variants.length} variants  t=${d.clock.toFixed(1)}`);
  } else if (win.app === "alchemist") {
    v.choices("route", "Route", ["density", "speed", "scale"], "route");
    v.button("minus", "-", () => applyKnob(d, -0.1)); v.button("plus", "+", () => applyKnob(d, 0.1));
    v.choices("recipe", "Recipe", ["waves", "rings", "checker", "ribbons"], "recipe");
    v.choices("ink", "Ink", ["foreground", "accent", "panel", "muted"], "ink");
    ctx.creative.common(v); const r = v.body({ interactive: false }), ramp = " .:-=+*#%@";
    for (let y = 0; y < r.height; y++) for (let x = 0; x < r.width; x++) { const a = x * d.scale, b = y * d.scale * 2, t = d.clock * d.speed; const n = d.recipe === "rings" ? Math.sin(Math.hypot(a - r.width * d.scale / 2, b - r.height * d.scale) - t) : d.recipe === "checker" ? Math.sin(a + t) * Math.cos(b) : d.recipe === "ribbons" ? Math.sin(a + Math.cos(b + t) * 3) : (Math.sin(a + t) + Math.cos(b - t)) / 2; v.text(r.x + x, r.y + y, ramp[clamp(Math.floor((n + 1) * d.density * 5), 0, 9)], d.ink); }
    v.status(`knob ${d.knob.toFixed(1)} -> ${d.route}  ${d.recipe}`);
  } else if (win.app === "tape") {
    v.button("record", d.recording ? "Finish" : "Record", () => { if (d.recording) { d.recording = false; d.duration = Math.max(0.5, d.clock); d.clock = 0; } else { d.points = []; d.clock = 0; d.recording = true; d.paused = false; } });
    v.button("reverse", "Reverse", () => d.reverse = !d.reverse, { active: d.reverse });
    v.choices("speed", "Speed", [["1/2", 0.5], ["1x", 1], ["2x", 2]], "speed");
    ctx.creative.common(v); v.body();
    const head = d.reverse ? d.duration - d.playhead : d.playhead;
    for (let i = 1; i < d.points.length; i++) { const p = d.points[i]; if (p.break || !d.recording && Math.abs(p.at - head) > 0.7) continue; v.line(d.points[i - 1], p, ".", "foreground"); }
    const p = d.points.reduce((best, p) => Math.abs(p.at - head) < Math.abs((best?.at ?? Infinity) - head) ? p : best, null); if (p) v.norm(p, "*", "accent", true);
    v.status(`${d.recording ? "Recording: drag to draw" : "Loop " + head.toFixed(1) + "/" + d.duration.toFixed(1) + "s"}  ${d.points.length}/4096 points`);
  } else if (win.app === "prompt-sketch") {
    v.button("apply", "Apply", () => { compileSketch(d.source); d.applied = d.source; });
    v.button("example", "Example", () => d.source = "ink accent\ntext 4 3 MAKE SOMETHING\ncircle 24 11 6\nline 0 0 47 19 .\nwave");
    ctx.creative.common(v); const r = v.body({ interactive: false }), editorHeight = Math.min(5, Math.max(2, Math.floor(r.height / 3)));
    v.field("source", "Sketch program", d.source, { ...r, height: editorHeight }, s => d.source = s, { multiline: true, height: editorHeight, code: true, max: 4000 });
    r.y += editorHeight + 1; r.height = Math.max(1, r.height - editorHeight - 1); v.rect = r;
    let ink = "foreground";
    const plot = (x, y, c) => v.plot(x, y, c, { slot: ink });
    for (const { op, args: a } of compileSketch(d.applied)) {
      if (op === "ink") ink = a[0];
      else if (op === "clear") v.ui.fill(r.x, r.y, r.width, r.height, " ", ctx.theme.foreground, ctx.theme.background);
      else if (op === "text") v.plot(a[0], a[1], a.slice(2).join(" "), { slot: ink });
      else if (op === "line") v.line({ x: a[0] / W, y: a[1] / H }, { x: a[2] / W, y: a[3] / H }, a[4]?.[0] || "*", ink);
      else if (op === "circle") for (let i = 0; i < 80; i++) plot(Math.round(a[0] + Math.cos(i / 80 * Math.PI * 2) * a[2]), Math.round(a[1] + Math.sin(i / 80 * Math.PI * 2) * a[2] * 0.5), "o");
      else if (op === "wave") for (let x = 0; x < W; x++) plot(x, Math.round(10 + Math.sin(x * 0.3 + d.clock) * 4), "~");
    }
    v.status("text / line / circle / ink / wave / clear");
  }
}
function applyKnob(d, delta) { d.knob = clamp(d.knob + delta, 0, 1); d[d.route] = d.route === "density" ? 0.2 + d.knob * 1.8 : d.route === "scale" ? 0.05 + d.knob : d.knob * 4; }
