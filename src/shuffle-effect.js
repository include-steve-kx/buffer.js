import { EffectLabels } from './effect-labels.js';

export const shuffleEffect = { id: 'text-shuffle', name: 'Text shuffle', note: 'A dense character field with independently timed, differently sized shuffle regions.' };
export const shuffleAlphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%&*+-=<>?/[]{}';
export const shuffleTiming = Object.freeze({ slot: 10, startMin: .5, startMax: 6.5, durationMin: .35, durationMax: 2.1, changesPerSecond: 24 });
const mix = value => { value = Math.imul(value ^ value >>> 16, 0x45d9f3b); value = Math.imul(value ^ value >>> 16, 0x45d9f3b); return (value ^ value >>> 16) >>> 0; };
const random = (seed, salt) => mix(seed ^ Math.imul(salt, 0x9e3779b1)) / 4294967296;

export function shuffleFrame({ time = 0, width, height, theme, labelExclusions = [] }) {
  const seconds = Number.isFinite(time) ? Math.max(0, time) : 0, cache = new Map();
  function regionAt(x, y) {
    const tx = Math.floor(x / 32), ty = Math.floor(y / 8), seed = mix(Math.imul(tx, 73856093) ^ Math.imul(ty, 19349663));
    const splitX = 6 + Math.floor(random(seed, 1) * 21), splitY = 1 + Math.floor(random(seed, 2) * 7);
    const right = x - tx * 32 >= splitX, bottom = y - ty * 8 >= splitY;
    const id = `${tx}:${ty}:${+right}:${+bottom}`;
    if (cache.has(id)) return cache.get(id);
    const regionSeed = mix(seed ^ (right ? 0x6a09e667 : 0) ^ (bottom ? 0xbb67ae85 : 0));
    const phase = random(regionSeed, 3) * shuffleTiming.slot, shifted = seconds + phase;
    const cycle = Math.floor(shifted / shuffleTiming.slot), local = shifted - cycle * shuffleTiming.slot;
    const cycleSeed = mix(regionSeed ^ Math.imul(cycle, 83492791));
    const start = shuffleTiming.startMin + random(cycleSeed, 4) * (shuffleTiming.startMax - shuffleTiming.startMin);
    const duration = shuffleTiming.durationMin + random(cycleSeed, 5) * (shuffleTiming.durationMax - shuffleTiming.durationMin);
    const region = { id, seed: regionSeed, x: tx * 32 + (right ? splitX : 0), y: ty * 8 + (bottom ? splitY : 0),
      width: right ? 32 - splitX : splitX, height: bottom ? 8 - splitY : splitY,
      cycle, active: local >= start && local < start + duration, duration,
      start: cycle * shuffleTiming.slot - phase + start, end: cycle * shuffleTiming.slot - phase + start + duration,
      generation: cycle - (local < start ? 1 : 0), tick: Math.floor((local - start) * shuffleTiming.changesPerSecond) };
    if (cache.size >= 2048) cache.clear(); // Per-frame, bounded even for extreme world zoom.
    cache.set(id, region); return region;
  }
  function sample(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y), region = regionAt(ix, iy);
    const step = region.active ? mix(region.tick ^ 0xa54ff53a) : 0;
    const seed = region.seed ^ Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ Math.imul(region.generation, 83492791) ^ step;
    return { c: shuffleAlphabet[mix(seed) % shuffleAlphabet.length], color: region.active ? theme.ink : theme.foreground,
      backgroundColor: region.active ? theme.panel : theme.background };
  }
  const labels = new EffectLabels(width, height, theme, labelExclusions);
  const anchor = { x: width * .65, y: height * .3 }, region = regionAt(anchor.x, anchor.y);
  const code = Array.from({ length: Math.min(6, region.width - 2) }, (_, i) => sample(region.x + i, region.y).c).join('');
  labels.add(code, anchor, { kind: 'shuffle', data: { region: region.id, width: region.width, height: region.height } });
  const frame = labels.compose(sample);
  frame.regionAt = regionAt;
  Object.defineProperty(frame, 'shuffleRegions', { get: () => [...cache.values()] });
  return frame;
}
