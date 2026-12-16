// Time-based and reversible; no frame counter and no pre-generated size frames.
export class DockMotion {
  constructor() { this.entries = new Map(); this.active = false; }
  get(id) { return this.entries.get(id)?.value ?? 0; }
  reset() { this.entries.clear(); this.active = false; }
  tick(hovered, ids, now, instant = false) {
    this.active = false;
    const current = new Set(ids);
    for (const id of this.entries.keys()) if (!current.has(id)) this.entries.delete(id);
    for (const id of current) {
      let e = this.entries.get(id);
      if (!e) { e = { value: 0, from: 0, to: 0, start: now, duration: 0 }; this.entries.set(id, e); }
      const advance = () => {
        const t = e.duration ? Math.max(0, Math.min(1, (now - e.start) / e.duration)) : 1;
        e.value = e.from + (e.to - e.from) * (1 - (1 - t) ** 3);
        if (t === 1) e.value = e.to;
      };
      advance();
      const to = Number(id === hovered);
      if (instant) { e.value = e.from = e.to = to; e.duration = 0; }
      else if (e.to !== to) {
        e.from = e.value; e.to = to; e.start = now;
        e.duration = (to ? 220 : 160) * Math.abs(to - e.value);
      }
      this.active ||= e.value !== e.to;
    }
  }
}
