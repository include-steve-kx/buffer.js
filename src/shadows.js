// Neutral cell shadows. Keep the glyph and multiply both colors.
export const windowShadowOpacity = 0.3;
export const windowShadowRadius = 2; // In cell heights; X uses measured cell aspect.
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
  if (x <= 0 && y <= 0 && x + w >= output.width && y + h >= output.height) return;
  const top = Math.max(y, Math.floor(clip?.y ?? 0) - windowShadowRadius);
  const bottom = Math.min(y + h, Math.ceil(clip ? clip.y + clip.height : output.height) + windowShadowRadius);
  castShadowStrips(output, Array.from({ length: Math.max(0, bottom - top) }, (_, i) => ({ y: top + i, left: x, width: w })), clip, opacity);
}

export function shadowFalloff(distance, opacity = windowShadowOpacity) {
  if (!Number.isFinite(distance) || distance >= windowShadowRadius || opacity <= 0) return 0;
  const t = Math.max(0, Math.min(1, 1 - distance / windowShadowRadius));
  return opacity * t * t * (3 - 2 * t);
}

// Distance to the union of opaque one-cell-high strips. The image's own cells
// are excluded; nearby rows supply the top/bottom/corner falloff. No halo cell
// is blended more than once for one window, even where neighboring strips meet.
export function castShadowStrips(output, strips, clip = null, opacity = windowShadowOpacity) {
  if (!Number.isFinite(opacity) || opacity <= 0 || !strips.length) return;
  const aspect = Number.isFinite(output.cellAspect) && output.cellAspect > 0 ? output.cellAspect : .5;
  const rx = Math.ceil(windowShadowRadius / aspect), ry = Math.ceil(windowShadowRadius), rows = new Map();
  for (const strip of strips) {
    const left = Math.ceil(strip.left), right = Math.ceil(strip.left + strip.width);
    if (right > left) rows.set(strip.y, { left, right, y: strip.y });
  }
  if (!rows.size) return;
  const keys = [...rows.keys()], top = Math.max(0, Math.min(...keys) - ry, Math.ceil(clip?.y ?? 0));
  const bottom = Math.min(output.height, Math.max(...keys) + 1 + ry, clip ? Math.ceil(clip.y + clip.height) : Infinity);
  for (let y = top; y < bottom; y++) {
    const near = [];
    for (let sy = y - ry; sy <= y + ry; sy++) if (rows.has(sy)) near.push(rows.get(sy));
    if (!near.length) continue;
    const left = Math.max(0, Math.min(...near.map(s => s.left)) - rx, Math.ceil(clip?.x ?? 0));
    const right = Math.min(output.width, Math.max(...near.map(s => s.right)) + rx, clip ? Math.ceil(clip.x + clip.width) : Infinity);
    const covered = rows.get(y);
    const shade = (from, to) => {
      for (let x = from; x < to; x++) {
        let squared = Infinity;
        for (const strip of near) {
          const dx = Math.max(strip.left - x - .5, 0, x + .5 - strip.right) * aspect;
          const dy = Math.max(strip.y - y - .5, 0, y + .5 - strip.y - 1);
          squared = Math.min(squared, dx * dx + dy * dy);
        }
        const alpha = shadowFalloff(Math.sqrt(squared), opacity);
        if (alpha > 0) shadowSpan(output, x, x + 1, y, clip, alpha);
      }
    };
    if (!covered) shade(left, right);
    else { shade(left, Math.min(right, covered.left)); shade(Math.max(left, covered.right), right); }
  }
}
