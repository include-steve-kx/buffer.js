export const bloomMethods = Object.freeze([
  { id: 'svg', name: 'Original SVG', note: 'Original brightness extraction and Gaussian glow.' },
  { id: 'svg-glow', name: 'SVG soft glow', note: 'Two-stage, threshold-free image glow. Brightens dark surfaces too.' },
].map(method => Object.freeze(method)));
// Recognize old saved projects without keeping their experimental renderers.
const retiredBloomMethods = new Set(['gpu-gaussian','gpu-dual','gpu-mipmap','cell-glow','cell-detail','svg-bitmap','svg-cells']);
const restoreBloomMethod = value => {
  if (retiredBloomMethods.has(value)) return 'svg';
  if (!bloomMethods.some(method => method.id === value)) throw Error('Choose Original SVG or SVG soft glow.');
  return value;
};
// Presentation settings are independent of character size and world zoom.
export const displayDefaults = Object.freeze({
  enabled: true,
  led: true, ledStrength: 0.12, ledPitch: 5,
  scanlines: true, scanlineStrength: 0.08, scanlinePitch: 8,
  vignette: true, vignetteStrength: 0.30,
  fisheye: true, fisheyeStrength: 0.08,
  bloom: true, bloomStrength: 0.5, bloomRadius: 6, bloomThreshold: 0,
  bloomMethod: 'svg-glow',
});
const ranges = Object.freeze({ ledStrength: [0, 0.65], ledPitch: [2, 16], scanlineStrength: [0, 0.65], scanlinePitch: [2, 16], vignetteStrength: [0, 0.65], fisheyeStrength: [0, 0.35], bloomStrength: [0, 1.5], bloomRadius: [0, 16], bloomThreshold: [0, 1] });
export function displaySettings(value = {}, base = displayDefaults) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Display effects must be an object.');
  const result = { ...displayDefaults, ...base };
  result.bloomMethod = restoreBloomMethod(result.bloomMethod);
  delete result.bloomScale;
  for (const [key, v] of Object.entries(value)) {
    if (key === 'bloomScale') { if (![0.25, 0.5].includes(v)) throw Error('Legacy Bloom resolution must be Half or Quarter.'); continue; }
    if (!Object.hasOwn(displayDefaults, key)) throw Error('Unknown display effect: ' + key);
    if (key === 'bloomMethod') { result[key] = restoreBloomMethod(v); continue; }
    if (typeof displayDefaults[key] === 'boolean') { if (typeof v !== 'boolean') throw Error(key + ' must be On or Off.'); }
    else { const [min, max] = ranges[key]; if (!Number.isFinite(v) || v < min || v > max || key.endsWith('Pitch') && !Number.isInteger(v)) throw Error(key + ' must be ' + min + ' to ' + max + (key.endsWith('Pitch') ? ' whole framebuffer pixels.' : '.')); }
    result[key] = v;
  }
  return result;
}
export function bloomParameters(settings, dpr = 1) {
  const { bloomStrength: strength, bloomRadius: radius, bloomThreshold: threshold } = settings;
  return { active: !!(settings.enabled && settings.bloom && strength > 0 && radius > 0 && (settings.bloomMethod === 'svg-glow' || threshold < 1)),
    strength, deviation: radius / (Number.isFinite(dpr) && dpr > 0 ? dpr : 1),
    slope: 1 / Math.max(0.00001, 1 - threshold), threshold };
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// The radial lens fades to zero along the outer rectangle, keeping edge controls reachable.
// RG8 is deliberate: hit testing samples exactly the quantized map used by SVG.
export function buildLensMap(width, height, strength, size = 129) {
  if (!(width > 0 && height > 0) || !Number.isFinite(width + height) || !Number.isFinite(strength) || strength < 0 || strength > 0.35 || !Number.isInteger(size) || size < 3 || size > 513) throw Error('Invalid lens dimensions or strength.');
  const maxOffset = 0.19245008973 * strength * Math.max(width, height), scale = Math.max(1, maxOffset * 2.1);
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const px = x / (size - 1) * 2 - 1, py = y / (size - 1) * 2 - 1;
    const factor = -strength * (1 - px * px) * (1 - py * py), i = (x + y * size) * 4;
    data[i] = Math.round(128 + px * factor * width / 2 / scale * 255);
    data[i + 1] = Math.round(128 + py * factor * height / 2 / scale * 255);
    data[i + 2] = 128; data[i + 3] = 255;
  }
  return { width, height, strength, size, scale, bias: scale / 510, data };
}
export function lensOffset(map, x, y) {
  const { size, data, width, height, scale } = map;
  // feImage stretches texels over the viewport. Coordinates address texel centers.
  const u = clamp(x / width * size - 0.5, 0, size - 1), v = clamp(y / height * size - 0.5, 0, size - 1);
  const x0 = Math.floor(u), y0 = Math.floor(v), x1 = Math.min(size - 1, x0 + 1), y1 = Math.min(size - 1, y0 + 1), a = u - x0, b = v - y0;
  const read = channel => {
    const top = data[(x0 + y0 * size) * 4 + channel] * (1 - a) + data[(x1 + y0 * size) * 4 + channel] * a;
    const bottom = data[(x0 + y1 * size) * 4 + channel] * (1 - a) + data[(x1 + y1 * size) * 4 + channel] * a;
    return ((top * (1 - b) + bottom * b) - 128) * scale / 255;
  };
  return { x: read(0), y: read(1) };
}
export function displayToSource(map, x, y) { if (!map) return { x, y }; const d = lensOffset(map, x, y); return { x: x + d.x, y: y + d.y }; }
export function sourceToDisplay(map, x, y) {
  if (!map) return { x, y };
  let px = x, py = y;
  const epsilon = Math.min(0.05, map.width / 1024, map.height / 1024);
  for (let i = 0; i < 24; i++) {
    const d = lensOffset(map, px, py), ex = px + d.x - x, ey = py + d.y - y;
    if (Math.max(Math.abs(ex), Math.abs(ey)) < 0.00001) break;
    const dx = lensOffset(map, px + epsilon, py), dy = lensOffset(map, px, py + epsilon);
    const a = 1 + (dx.x - d.x) / epsilon, b = (dy.x - d.x) / epsilon, c = (dx.y - d.y) / epsilon, e = 1 + (dy.y - d.y) / epsilon, determinant = a * e - b * c;
    const sx = Math.abs(determinant) > 0.01 ? (e * ex - b * ey) / determinant : ex, sy = Math.abs(determinant) > 0.01 ? (a * ey - c * ex) / determinant : ey;
    let amount = 1;
    for (let n = 0; n < 8; n++) { const test = displayToSource(map, px - sx * amount, py - sy * amount); if (Math.hypot(test.x - x, test.y - y) <= Math.hypot(ex, ey)) break; amount *= 0.5; }
    px -= sx * amount; py -= sy * amount;
  }
  return { x: px, y: py };
}
