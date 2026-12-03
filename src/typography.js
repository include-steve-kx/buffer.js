import { fontById, defaultTypography, resolveTypography, terminalGlyphs } from "./fonts.js";

const documents = new WeakMap();
export const fontStack = font => [font.family, font.supplement?.family].filter(Boolean).map(name => `"${name}"`).join(", ") + ", monospace";
function resources(document) {
  if (!documents.has(document)) documents.set(document, { faces: new Map(), metrics: new Map(), stats: { loads: 0, measurements: 0, commits: 0 } });
  return documents.get(document);
}

export async function prepareTypography(value, document = globalThis.document) {
  const font = fontById(value.font), cache = resources(document), base = import.meta.env?.BASE_URL ?? "/";
  const faces = [font, font.supplement].filter(Boolean);
  await Promise.all(faces.map(face => {
    const file = face.files[value.weight], key = face.family + ":" + value.weight;
    if (!cache.faces.has(key)) {
      cache.stats.loads++;
      const loaded = new document.defaultView.FontFace(face.family, `url("${base}fonts/${file}")`, { weight: String(value.weight), style: "normal" }).load()
        .then(result => { document.fonts.add(result); return result; }).catch(error => { cache.faces.delete(key); throw error; });
      cache.faces.set(key, loaded);
    }
    return cache.faces.get(key);
  }));
  const key = [value.font, value.size, value.weight].join(":");
  if (cache.metrics.has(key)) return cache.metrics.get(key);
  const probe = document.createElement("div");
  probe.dataset.fontProbe = "";
  probe.style.cssText = `position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;white-space:pre;width:max-content;font-family:${fontStack(font)};font-size:${value.size}px;font-weight:${value.weight};font-style:normal;font-synthesis:none;font-kerning:none;font-variant-ligatures:none;letter-spacing:0;word-spacing:0;`;
  // Keep the original 100-M probe: 32-character rounding can turn 9.6 into
  // 9.600097 and incorrectly drop a whole cell at an exactly divisible edge.
  const spans = [...terminalGlyphs].map(c => { const span = document.createElement("span"); span.style.cssText = "display:block;width:max-content"; span.textContent = c.repeat(c === "M" ? 100 : 32); probe.append(span); return span; });
  document.body.append(probe);
  try {
    const widths = spans.map((span, i) => span.getBoundingClientRect().width / (terminalGlyphs[i] === "M" ? 100 : 32)), width = widths[terminalGlyphs.indexOf("M")];
    if (!Number.isFinite(width) || width <= 0 || widths.some(w => Math.abs(w - width) > 1 / 64)) throw Error(`${font.name} did not produce a uniform character grid.`);
    const height=Math.round(value.size*font.lineRatio);
    const line=document.createElement('span'),marker=document.createElement('span');
    line.style.cssText=`display:block;width:max-content;line-height:${height}px`;
    marker.style.cssText='display:inline-block;width:0;height:0;padding:0;margin:0;vertical-align:baseline';
    line.append(document.createTextNode('Mg'),marker);probe.append(line);
    const baseline=marker.getBoundingClientRect().top-line.getBoundingClientRect().top;
    const metrics = Object.freeze({ width, height, baseline });
    cache.stats.measurements++; cache.metrics.set(key, metrics); return metrics;
  } finally { probe.remove(); }
}
export const typographyStats = document => resources(document).stats;

// Desired settings merge while loading; only the newest successful request may commit.
export class TypographyController {
  constructor({ initial = defaultTypography, prepare = prepareTypography, beforeCommit = async () => {}, commit = () => {} } = {}) {
    this.current = Object.freeze(resolveTypography(initial)); this.requested = this.current;
    this.prepare = prepare; this.beforeCommit = beforeCommit; this.commit = commit; this.serial = 0; this.pending = false; this.error = ""; this.disposed = false;
    this.releasePrepared = null;
  }
  async set(patch) {
    if (this.disposed) return null;
    const next = Object.freeze(resolveTypography(patch, this.requested)), serial = ++this.serial;
    this.releasePrepared?.(); this.releasePrepared = null;
    this.requested = next; this.pending = true; this.error = "";
    if (this.committed && ["font", "size", "weight"].every(key => next[key] === this.current[key])) { this.pending = false; return this.current; }
    let prepared;
    const release = () => { prepared?.dispose?.(); prepared = null; };
    try {
      const metrics = prepared = await this.prepare(next, { isCurrent: () => !this.disposed && serial === this.serial });
      if (this.disposed || serial !== this.serial) return null;
      this.releasePrepared = release;
      await this.beforeCommit(next);
      if (this.disposed || serial !== this.serial) return null;
      this.commit(next, metrics); prepared = null; this.current = next; this.committed = true; return next;
    } catch (error) {
      if (this.disposed || serial !== this.serial) return null;
      this.requested = this.current; this.error = `Could not load ${fontById(next.font).name}. Choose it again to retry. ${error.message}`;
      throw Error(this.error);
    } finally { release(); if (this.releasePrepared === release) this.releasePrepared = null; if (serial === this.serial) this.pending = false; }
  }
  dispose() { this.disposed = true; this.serial++; this.pending = false; this.releasePrepared?.(); this.releasePrepared = null; }
}
