// Mobile keyboards resize the visual viewport, often leaving fixed-position
// content at the old layout viewport size. Follow that visible rectangle only
// at normal page scale; browser pinch zoom must not reflow the character grid.
export function visibleMobileRect(view, enabled) {
  const viewport = view.visualViewport;
  if (!enabled || !viewport || Math.abs(viewport.scale - 1) > .01) return null;
  if (![viewport.width, viewport.height].every(n => Number.isFinite(n) && n > 0) || ![viewport.offsetLeft, viewport.offsetTop].every(Number.isFinite)) return null;
  return { left: viewport.offsetLeft, top: viewport.offsetTop, width: viewport.width, height: viewport.height };
}
export class MobileViewport {
  constructor(stage, { view = stage.ownerDocument.defaultView, enabled = () => false, changed = () => {} } = {}) {
    Object.assign(this, { stage, view, enabled, changed }); this.events = new AbortController();
    this.schedule = () => { if (!this.frame) this.frame = view.requestAnimationFrame(() => { this.frame = null; this.update(); }); };
    for (const target of [view, view.visualViewport].filter(Boolean)) for (const type of ['resize', 'scroll']) target.addEventListener(type, this.schedule, { signal: this.events.signal, passive: true });
    this.update();
  }
  update() {
    const rect = visibleMobileRect(this.view, this.enabled());
    // Retain layout during an accessibility pinch; resume when scale is 1.
    if (!rect && this.enabled() && this.view.visualViewport && Math.abs(this.view.visualViewport.scale - 1) > .01) return;
    const key = JSON.stringify(rect); if (key === this.key) return; this.key = key;
    for (const name of ['left', 'top', 'width', 'height']) this.stage.style[name] = rect ? rect[name] + 'px' : '';
    this.stage.style.right = this.stage.style.bottom = rect ? 'auto' : '';
    this.changed();
  }
  dispose() { this.events.abort(); this.view.cancelAnimationFrame(this.frame); for (const name of ['left', 'top', 'width', 'height', 'right', 'bottom']) this.stage.style[name] = ''; }
}
