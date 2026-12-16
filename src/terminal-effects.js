import { EffectLabels, hash } from "./effect-labels.js";
import { castWindowShadow } from "./shadows.js";

export const terminalEffects = [
  { id: "ten-print", name: "10 PRINT maze", note: "Random diagonal tiles write across the grid, then scroll endlessly." },
  { id: "virus", name: "Virus attack", note: "A simulated storm of overlapping error windows and changing gibberish." },
];

const clock = time => Number.isFinite(time) ? Math.max(0, time) : 0;
const dimensions = (width, height) => ({ width: Math.max(1, Math.ceil(width)), height: Math.max(1, Math.ceil(height)) });

function mazeFrame({ time, width, height, theme, labelExclusions = [] }) {
  const size = dimensions(width, height), seconds = clock(time), phase = seconds * 5;
  const y = Math.floor(phase), x = Math.min(size.width - 1, Math.floor((phase - y) * size.width));
  const scrollY = Math.max(0, y - size.height + 1), cursorY = y - scrollY;
  const sample = (sx, sy) => {
    const ix = Math.floor(sx), iy = Math.floor(sy), sourceY = iy + scrollY;
    if (ix === x && iy === cursorY && Math.floor(seconds * 3) % 2 === 0)
      return { c: " ", color: theme.ink, backgroundColor: theme.accent };
    if (sourceY > y || sourceY === y && ix >= x) return { c: " ", color: theme.foreground };
    return { c: hash(ix * 131 + sourceY * 383 + 7) < .5 ? "/" : "\\", color: theme.foreground };
  };
  const labels = new EffectLabels(size.width, size.height, theme, labelExclusions);
  labels.add("10 PRINT", { x: size.width * .18, y: size.height * .2 }, { kind: "program" });
  labels.add(`x=${x} y=${y}`, { x: size.width * .65, y: size.height * .7 }, { kind: "writer", data: { x, y, scrollY } });
  const frame = labels.compose(sample);
  frame.maze = { x, y, scrollY, width: size.width, height: size.height };
  return frame;
}

// Windows are scene pixels, not WindowManager entries or browser popups.
// Only the latest 64 need painting; the event sequence itself never resets.
export const popupWindowLimit = 64;
const popupRate = 3;
const alph = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789!@#$%&*?<>[]{}";
const faults = ["FATAL ERROR", "STACK FAULT", "NO RESPONSE", "BAD POINTER", "SYSTEM ALERT", "MEMORY FAULT"];
const messages = ["RECOVERY FAILED", "ACCESS DENIED", "INVALID OPCODE", "BUFFER OVERRUN", "RETRY LIMIT", "UNKNOWN PROCESS"];
const glyphCaches = new WeakMap();
function popupGlyphs(theme) {
  let glyphs = glyphCaches.get(theme);
  if (!glyphs) {
    glyphs = [];
    const styles = [[theme.foreground, theme.background], [theme.ink, theme.panel],
      [theme.panel, theme.ink], [theme.panel, theme.selected], [theme.accent, theme.selected]];
    styles.forEach(([color, backgroundColor], style) => {
      for (let code = 32; code <= 126; code++) glyphs[style * 128 + code] = { c: String.fromCharCode(code), color, backgroundColor };
    });
    glyphCaches.set(theme, glyphs);
  }
  return glyphs;
}
const gibberish = (length, seed) => Array.from({ length }, (_, i) => alph[Math.floor(hash(seed + i * 19.37) * alph.length)]).join("");

function popupFrame({ time, width, height, aspect = .6, theme, labelExclusions = [] }) {
  const size = dimensions(width, height), seconds = clock(time);
  const total = Math.floor(seconds * popupRate) + 1, first = Math.max(0, total - popupWindowLimit);
  const cells = new Uint16Array(size.width * size.height); cells.fill(32);
  const glyphs = popupGlyphs(theme), windows = [], shaded = new Map();
  const output = { ...size, cellAspect: aspect,
    get(x, y) { const index = x + y * size.width; return shaded.get(index) ?? glyphs[cells[index]]; },
    set(x, y, c, color, backgroundColor) {
      const index = x + y * size.width, previous = this.get(x, y);
      shaded.set(index, { c, color, backgroundColor, shadowSource: previous.shadowSource ?? previous });
    },
  };
  const put = (x, y, c, style = 1) => {
    if (x >= 0 && y >= 0 && x < size.width && y < size.height) {
      const index = x + y * size.width; cells[index] = style * 128 + c.charCodeAt(0); shaded.delete(index);
    }
  };
  const fill = (x, y, w, h, c = " ", style = 1) => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(xx, yy, c, style);
  };
  const text = (x, y, value, limit, style = 1) => {
    for (let i = 0; i < Math.min(value.length, Math.max(0, limit)); i++) put(x + i, y, value[i], style);
  };
  for (let id = first; id < total; id++) {
    const seed = id * 29 + 17;
    const maxW = Math.min(size.width, 52), minW = Math.min(maxW, 20);
    const maxH = Math.min(size.height, 12), minH = Math.min(maxH, 7);
    const targetW = minW + Math.floor(hash(seed + 1) * (maxW - minW + 1));
    const targetH = minH + Math.floor(hash(seed + 2) * (maxH - minH + 1));
    const targetX = Math.floor(hash(seed + 3) * (size.width - targetW + 1)), targetY = Math.floor(hash(seed + 4) * (size.height - targetH + 1));
    const age = Math.max(0, seconds - id / popupRate);
    const progress = Math.min(1, age / .24), scale = 1 - (1 - progress) ** 3;
    // Matching parity keeps the center exact on the character grid throughout.
    const insetX = Math.min(Math.floor((targetW - 1) / 2), Math.round((1 - scale) * (targetW - 1) / 2));
    const insetY = Math.min(Math.floor((targetH - 1) / 2), Math.round((1 - scale) * (targetH - 1) / 2));
    const x = targetX + insetX, y = targetY + insetY, w = targetW - insetX * 2, h = targetH - insetY * 2;
    const code = Math.floor(hash(seed + 5) * 0x100000000).toString(16).toUpperCase().padStart(8, "0");
    const title = faults[id % faults.length].slice(0, Math.max(0, w - 10)), header = id === total - 1 ? 3 : 2;
    const rect = { x, y, width: w, height: h };
    windows.push({ id, ...rect, age, code, target: { x: targetX, y: targetY, width: targetW, height: targetH } });
    castWindowShadow(output, rect);
    fill(x, y, w, h);
    fill(x, y, w, 1, "-", header); fill(x, y + h - 1, w, 1, "-");
    for (let yy = y + 1; yy < y + h - 1; yy++) { put(x, yy, "|"); put(x + w - 1, yy, "|"); }
    put(x, y, "+", header); put(x + w - 1, y, "+", header);
    put(x, y + h - 1, "+"); put(x + w - 1, y + h - 1, "+");
    text(x + 1, y, "[x]", w - 2, header);
    text(x + Math.floor((w - title.length) / 2), y, title, w - 2, header);
    const line = (yy, value, style = 1) => { if (yy < h - 1) text(x + 2, y + yy, value, w - 4, style); };
    line(2, `ERROR 0x${code}`); line(3, messages[id % messages.length]);
    for (let yy = 4; yy < h - 3; yy++) line(yy, gibberish(Math.max(0, w - 4), seed + yy * 31 + Math.floor(seconds * 7)));
    if (h >= 7) {
      line(h - 3, `PROCESS ${String(id + 1).padStart(5, "0")}`);
      text(x + 2, y + h - 2, "[RETRY] [ABORT]", w - 4, 4);
    }
  }
  const sample = (x, y) => {
    x = Math.floor(x); y = Math.floor(y);
    return x < 0 || y < 0 || x >= size.width || y >= size.height ? glyphs[32] : output.get(x, y);
  };
  const labels = new EffectLabels(size.width, size.height, theme, labelExclusions);
  labels.add(`ERRORS ${total}`, { x: size.width * .45, y: size.height * .08 }, { kind: "errors", data: { total, active: windows.length } });
  const frame = labels.compose(sample);
  frame.windows = windows; frame.totalWindows = total;
  return frame;
}

export function terminalEffectFrame(id, options) {
  return id === "ten-print" ? mazeFrame(options) : popupFrame(options);
}
