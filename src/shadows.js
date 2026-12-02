// Neutral, unblurred cell shadows. Keep the glyph and multiply both colors.
export const windowShadowOpacity = 0.3;
const colors = new Map();
const limit = 4096;

export function shadowColor(color, opacity = windowShadowOpacity) {
  if (!color || !Number.isFinite(opacity) || opacity <= 0) return color;
  const gain = 1 - Math.min(1, opacity), key = gain + ":" + color;
  if (colors.has(key)) return colors.get(key);
  const hex = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.exec(color);
  let result;
  if (hex) {
    const digits = hex[1].length < 5 ? [...hex[1]].map(c => c + c).join("") : hex[1];
    result = "#" + [0, 2, 4].map(i => Math.round(parseInt(digits.slice(i, i + 2), 16) * gain).toString(16).padStart(2, "0")).join("") + digits.slice(6);
  } else {
    // Preserve alpha and support authored CSS colors without computed-style
    // reads. Flatten our own expressions so overlapping shadows stay compact.
    const previous = /^rgb\(from (.+) calc\(r \* ([\d.]+)\) calc\(g \* \2\) calc\(b \* \2\) \/ alpha\)$/.exec(color);
    const base = previous?.[1] ?? color, factor = Number(((previous ? Number(previous[2]) : 1) * gain).toFixed(8));
    result = `rgb(from ${base} calc(r * ${factor}) calc(g * ${factor}) calc(b * ${factor}) / alpha)`;
  }
  if (colors.size >= limit) colors.clear();
  colors.set(key, result);
  return result;
}

export function shadowSpan(output, left, right, y, clip = null, opacity = windowShadowOpacity) {
  if (y < Math.max(0, clip?.y ?? 0) || y >= Math.min(output.height, clip ? clip.y + clip.height : Infinity) || opacity <= 0) return;
  const start = Math.max(0, Math.ceil(left), Math.ceil(clip?.x ?? 0));
  const end = Math.min(output.width, Math.ceil(right), clip ? Math.ceil(clip.x + clip.width) : Infinity);
  for (let x = start; x < end; x++) {
    const cell = output.get(x, y);
    if (cell) output.set(x, y, cell.c, shadowColor(cell.color, opacity), shadowColor(cell.backgroundColor, opacity));
  }
}

export function castWindowShadow(output, rect, clip = null, opacity = windowShadowOpacity) {
  const x = Math.round(rect.x), y = Math.round(rect.y), w = Math.round(rect.width), h = Math.round(rect.height);
  if (w <= 0 || h <= 0) return;
  // The bottom-right corner belongs to the bottom span, exactly once.
  for (let sy = y + 1; sy < y + h; sy++) shadowSpan(output, x + w, x + w + 1, sy, clip, opacity);
  shadowSpan(output, x + 1, x + w + 1, y + h, clip, opacity);
}
