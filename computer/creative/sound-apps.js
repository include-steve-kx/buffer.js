import { key, clamp } from "./models.js";
import { padTap } from "./simulation.js";
export function soundApp(v) {
  const { ctx, d, win, ui } = v;
  if (win.app === "orchestra") {
    v.choices("tempo", "Tempo", [70, 90, 110, 140, 180], "tempo");
    ctx.creative.common(v); const r = v.body({ width: 16, height: 8 });
    for (let y = 0; y < r.height; y++) for (let x = 0; x < r.width; x++) {
      const sx = Math.floor(x / r.width * 16), sy = Math.floor(y / r.height * 8), c = d.notes[key(sx, sy)] ?? ".", beat = sx === d.step;
      const left = x === 0 || Math.floor((x - 1) / r.width * 16) !== sx;
      ui.text(r.x + x, r.y + y, left ? c : " ", beat ? ctx.theme.ink : c === "." ? ctx.theme.muted : ctx.theme.accent, beat ? ctx.theme.panel : ctx.theme.background);
    }
    v.status(`${d.tempo} bpm  step ${d.step + 1}/16  ${Object.keys(d.notes).length} notes`);
  } else if (win.app === "constellation") {
    v.choices("pitch", "Pitch", ["C", "D", "E", "F", "G", "A", "B"], "pitch");
    v.choices("tempo", "Tempo", [40, 70, 110, 150], "tempo");
    ctx.creative.common(v); v.body();
    for (let i = 0; i < 80; i++) { const a = i / 80 * Math.PI * 2; v.norm({ x: 0.5 + Math.cos(a) * 0.35, y: 0.5 + Math.sin(a) * 0.4 }, ".", "muted", false); }
    const end = { x: 0.5 + Math.cos(d.angle) * 0.48, y: 0.5 + Math.sin(d.angle) * 0.48 }; v.line({ x: 0.5, y: 0.5 }, end, ".");
    d.stars.forEach(p => v.norm(p, p.pitch, "accent", Math.abs(Math.atan2(p.y - 0.5, p.x - 0.5) - d.angle % (Math.PI * 2)) < 0.2));
    v.norm({ x: 0.5, y: 0.5 }, "+", "foreground", false); v.norm(end, "*", "accent", true);
    v.status(`${d.stars.length}/32 stars  Click adds/removes ${d.pitch}`);
  } else if (win.app === "postcards") {
    v.edit("caption", "Caption", "caption", 160);
    v.edit("pattern", "Rhythm", "pattern", 64, s => { if (!/^[CDEFGABcdefgab. -]*$/.test(s)) throw Error("Use C D E F G A B and dots for rests."); });
    v.choices("brush", "Brush", ["*", "#", "@", "+"], "brush");
    ctx.creative.common(v); const r = v.body(); v.cells(d.cells, 48, 20, { slot: "accent" });
    v.text(r.x + 1, r.y + Math.max(0, r.height - 3), d.caption, "foreground", true, r.width - 2);
    v.text(r.x + 1, r.y + r.height - 1, d.pattern, "foreground", false, r.width - 2);
    if (d.step >= 0 && d.pattern.length) v.text(r.x + 1 + d.step % Math.min(r.width - 2, d.pattern.length), r.y + r.height - 1, d.pattern[d.step % d.pattern.length], "foreground", true);
    v.status(`${d.tempo} bpm  Draw a postcard; More > Save keeps art + melody`);
  } else if (win.app === "pads") {
    v.button("record", d.recording ? "Finish" : "Record", () => { if (d.recording) { d.recording = false; d.duration = Math.max(0.5, d.clock); d.clock = 0; } else { d.phrase = []; d.clock = 0; d.recording = true; d.loop = false; d.paused = false; } });
    v.button("loop", d.loop ? "Stop" : "Loop", async () => { if (d.loop) { d.loop = false; d.paused = true; ctx.creative.audio.silence(win.id); } else { await ctx.creative.audio.unlock(win.id); d.loop = true; d.paused = false; d.clock = 0; } }, { disabled: !d.phrase.length, tooltip: "Loop your recorded phrase. Notes are synthesized locally." });
    ctx.creative.common(v, { play: false }); const r = v.body({ interactive: false });
    const w = Math.max(3, Math.floor(r.width / 4)), h = Math.max(1, Math.floor(r.height / 4)), names = ["C3", "D3", "E3", "G3", "A3", "C4", "D4", "E4", "G4", "A4", "C5", "D5", "E5", "G5", "A5", "C6"], keys = "ASDFGHJKQWERTYUI";
    for (let i = 0; i < 16; i++) {
      const x = r.x + i % 4 * w, y = r.y + Math.floor(i / 4) * h, hot = i === d.lastPad && d.flash > d.clock;
      ui.fill(x, y, w - 1, h, " ", ctx.theme.ink, hot ? ctx.theme.accent : ctx.theme.panel);
      ui.text(x, y, names[i] + " " + keys[i], ctx.theme.ink, hot ? ctx.theme.accent : ctx.theme.panel, w - 1);
      ui.region(win.id + "-pad-" + i, names[i] + " (" + keys[i] + ")", x, y, w - 1, h, v.change(async () => { await ctx.creative.audio.unlock(win.id); padTap(d, i, midi => ctx.creative.audio.note(win.id, midi)); }), { tooltipAnchor: "button", tooltip: "Play " + names[i] + ". Keyboard: " + keys[i], cursor: "hand" });
    }
    v.status(`${d.recording ? "Recording" : d.loop ? "Looping" : "Tap a pad"}  ${d.phrase.length}/256 notes  ${d.duration.toFixed(1)}s`);
  }
}
