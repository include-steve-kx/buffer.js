import { software3dEffects, software3dFrame } from "./software3d.js";
import { EffectLabels, hash } from "./effect-labels.js";
import { terminalEffects, terminalEffectFrame } from "./terminal-effects.js";
import { shuffleEffect, shuffleFrame } from "./shuffle-effect.js";
const ramp = " .,:;+=*#%@";
const glyph = (v) =>
  ramp[Math.min(ramp.length - 1, Math.max(0, Math.floor(v * ramp.length)))];
export const effects = [
  ...software3dEffects,
  {
    id: "interference",
    name: "Interference",
    note: "Crossing sine fields, sampled once per character.",
  },
  {
    id: "ripple",
    name: "Ripple pool",
    note: "Concentric waves follow the pointer.",
  },
  {
    id: "tunnel",
    name: "Text tunnel",
    note: "Polar coordinates create an endless flight.",
  },
  {
    id: "rain",
    name: "Digital rain",
    note: "Independent streams of programmable text.",
  },
  {
    id: "plasma",
    name: "Plasma",
    note: "A small palette keeps adjacent styles grouped.",
  },
  {
    id: "terrain",
    name: "Topography",
    note: "Animated contours from layered wave fields.",
  },
  {
    id: "starfield",
    name: "Starfield",
    note: "A deterministic field drifting through space.",
  },
  {
    id: "type",
    name: "Type tapestry",
    note: "The text you choose becomes the field.",
  },
  {
    id: "fire",
    name: "Ember waves",
    note: "Turbulent upward waves with a terminal palette.",
  },
  shuffleEffect,
  ...terminalEffects,
];
export function effectFrame(
  id,
  {
    time = 0,
    width,
    height,
    aspect = 0.6,
    pointer = null,
    theme,
    text = "0123456789",
    labelExclusions = [],
  } = {},
) {
  if (id === shuffleEffect.id) return shuffleFrame({ time, width, height, theme, labelExclusions });
  if (software3dEffects.some((e) => e.id === id))
    return software3dFrame(id, { time, width, height, aspect, theme, labelExclusions });
  if (terminalEffects.some(e => e.id === id))
    return terminalEffectFrame(id, { time, width, height, aspect, theme, labelExclusions });
  const px = pointer?.sx ?? width * 0.45,
    py = pointer?.sy ?? height * 0.5;
  const message = [...(text.trim() || "0123456789")];
  const interference = (x, y) => {
    const nx = (x - width / 2) * aspect, ny = y - height / 2;
    return 0.5 + 0.19 * Math.sin(nx * 0.19 + Math.sin(ny * 0.1 + time * 0.4) * 3 + time)
      + 0.18 * Math.sin(ny * 0.4 - time * 1.3)
      + 0.13 * Math.sin(Math.hypot(nx, ny) * 0.18 - time * 1.8);
  };
  const plasma = (x, y) => 0.5 + 0.25 * Math.sin(x * 0.12 + time) +
    0.25 * Math.sin(Math.hypot((x - width / 2) * aspect - 15 * Math.cos(time * 0.4), y - height / 2) * 0.25 - time);
  const terrain = (x, y) => Math.sin(x * 0.045 + time * 0.15) * 8 +
    Math.cos(y * 0.12 - time * 0.2) * 6 + Math.sin((x + y) * 0.07) * 4;
  const ember = (x, y) => Math.sin(x * 0.15 + Math.sin(y * 0.22 + time * 1.3) * 2 - time * 0.5) * 0.22 +
    Math.sin(y * 0.4 + time * 4 + x * 0.06) * 0.15 + 0.75 - (1 - y / Math.max(1, height)) * 0.8;
  const sample = (x, y) => {
    const nx = (x - width * 0.5) * aspect,
      ny = y - height * 0.5;
    let v = 0,
      c,
      color = theme.foreground;
    switch (id) {
      case "ripple": {
        const d = Math.hypot((x - px) * aspect, y - py);
        v = 0.5 + 0.5 * Math.sin(d * 0.7 - time * 3);
        v *= Math.exp(-d * 0.012);
        break;
      }
      case "tunnel": {
        const r = Math.hypot(nx, ny) + 1,
          a = Math.atan2(ny, nx);
        v =
          (Math.sin(a * 9 + time) + Math.sin(160 / r - time * 2)) * 0.25 + 0.5;
        break;
      }
      case "rain": {
        const ix = Math.floor(x),
          iy = Math.floor(y);
        const speed = 5 + hash(ix) * 13,
          head = (time * speed + hash(ix + 99) * height * 3) % (height + 24),
          d = head - y;
        v = d >= 0 && d < 22 ? 1 - d / 22 : 0;
        c =
          v > 0.08
            ? message[
                (((Math.floor(time * 5) + ix + iy) % message.length) +
                  message.length) %
                  message.length
              ]
            : " ";
        if (d < 1.5 && d >= 0) color = theme.accent;
        else color = v > 0.4 ? theme.foreground : theme.muted;
        break;
      }
      case "plasma": {
        v = plasma(x, y);
        color =
          v > 0.7 ? theme.accent : v > 0.35 ? theme.foreground : theme.muted;
        break;
      }
      case "terrain": {
        const d = terrain(x, y);
        v = Math.pow(0.5 + 0.5 * Math.sin(d * 1.8), 9);
        c = v > 0.7 ? "#" : v > 0.35 ? ":" : v > 0.1 ? "." : " ";
        break;
      }
      case "starfield": {
        const rx = Math.floor(x + time * 4),
          ry = y;
        v = hash(rx * 43 + ry * 173);
        c = v > 0.996 ? "+" : v > 0.982 ? "*" : v > 0.955 ? "." : " ";
        if (v > 0.996) color = theme.accent;
        break;
      }
      case "type": {
        v =
          0.5 +
          0.5 * Math.sin(y * 0.25 + time + Math.sin(x * 0.06 + time * 0.4));
        c =
          v > 0.35
            ? message[
                (((Math.floor(x) + Math.floor(v * 10) + Math.floor(y)) %
                  message.length) +
                  message.length) %
                  message.length
              ]
            : " ";
        if (v > 0.8) color = theme.accent;
        break;
      }
      case "fire": {
        v = ember(x, y);
        color =
          v > 0.7 ? theme.accent : v > 0.35 ? theme.foreground : theme.muted;
        break;
      }
      default:
        v = interference(x, y);
    }
    return { c: c ?? glyph(v), color };
  };
  const labels = new EffectLabels(width, height, theme, labelExclusions);
  const anchor = (i) => ({
    x: width * (0.25 + i * 0.21 + Math.sin(time * 0.22 + i * 2) * 0.06),
    y: height * (0.3 + i * 0.18 + Math.cos(time * 0.28 + i * 2) * 0.08),
  });
  const number = (n) => n.toFixed(2);
  if (id === "ripple") {
    labels.add(`SRC (${Math.floor(px - width / 2)},${Math.floor(py - height / 2)})`, { x: px, y: py }, { kind: "source", side: "above", marker: true });
    const r = ((time * 3 + Math.PI / 2) % (Math.PI * 2)) / 0.7 + Math.PI * 2 / 0.7;
    labels.add(`r=${r.toFixed(1)}`, { x: px - r * 0.7 / aspect, y: py + r * 0.7 }, { kind: "radius" });
    if (!labels.labels.length) labels.add(`t=${time.toFixed(1)}`, anchor(1));
  } else if (id === "tunnel") {
    for (let i = 0; i < 3; i++) {
      const a = time * 0.4 + i * Math.PI * 2 / 3;
      const r = Math.min(width * aspect, height) * (0.12 + i * 0.065);
      labels.add(`Z ${(160 / (r + 1)).toFixed(1)} / ${Math.round((a * 180 / Math.PI) % 360)}deg`, {
        x: width / 2 + Math.cos(a) * r / aspect, y: height / 2 + Math.sin(a) * r,
      }, { kind: "depth", marker: true });
    }
  } else if (id === "rain") {
    labels.add(`SEQ ${String(Math.floor(time * 5) % 10000).padStart(4, "0")}`, anchor(0), { kind: "sequence" });
    for (let i = 0; i < Math.ceil(width) && labels.labels.length < 4; i++) {
      const x = (Math.floor(width * 0.18) + i * 17) % Math.ceil(width);
      const y = (time * (5 + hash(x) * 13) + hash(x + 99) * height * 3) % (height + 24);
      if (y < 2 || y >= height - 2) continue;
      const code = Math.floor(hash(x + Math.floor(time * 5)) * 65536).toString(16).toUpperCase().padStart(4, "0");
      labels.add(`CH${x} 0x${code}`, { x, y }, { kind: "stream" });
    }
  } else if (id === "starfield") {
    for (let i = 0; i < 3; i++) {
      const x = ((hash(i + 47) * width - time * 4) % width + width) % width;
      const y = height * (0.2 + hash(i + 83) * 0.6);
      labels.add(`S${String(i + 1).padStart(2, "0")} (${Math.floor(x - width / 2)},${Math.floor(y - height / 2)})`, { x, y }, { kind: "star", marker: true });
    }
  } else if (id === "type") {
    for (let i = 0; i < 3; i++) {
      const start = Math.floor(time * 2) + i * 7;
      const chunk = Array.from({ length: Math.min(16, Math.max(6, message.length)) }, (_, j) => message[(start + j) % message.length]).join("");
      labels.add(chunk, anchor(i), { kind: "text" });
    }
  } else {
    for (let i = 0; i < 3; i++) {
      const p = anchor(i);
      const value = id === "plasma" ? plasma(p.x, p.y) : id === "terrain" ? terrain(p.x, p.y)
        : id === "fire" ? ember(p.x, p.y) : interference(p.x, p.y);
      labels.add(`${id === "terrain" ? "h" : "v"}${i}=${number(value)}`, p, { kind: "sample", data: { value }, marker: true });
    }
  }
  return labels.compose(sample);
}
