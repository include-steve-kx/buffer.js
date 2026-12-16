// One explicitly unlocked audio host, with bounded short-lived voices per owner.
export class CreativeAudio {
  constructor(changed = () => {}) { this.changed = changed; this.context = null; this.voices = new Map(); this.enabled = new Set(); this.disposed = false; }
  async unlock(owner) {
    if (this.disposed) return;
    const AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!AudioContext) throw Error("Audio is unavailable in this browser.");
    this.context ??= new AudioContext();
    await this.context.resume();
    if (this.disposed) return;
    this.enabled.add(owner); this.changed();
  }
  note(owner, midi = 60, duration = 0.18, type = "triangle") {
    const c = this.context;
    if (!this.enabled.has(owner) || c?.state !== "running" || !Number.isFinite(midi)) return false;
    if (this.voices.size >= 24) return false;
    const osc = c.createOscillator(), gain = c.createGain(), now = c.currentTime;
    osc.type = ["sine", "square", "triangle", "sawtooth"].includes(type) ? type : "triangle";
    osc.frequency.value = 440 * 2 ** ((Math.max(24, Math.min(96, midi)) - 69) / 12);
    gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(0.07, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.04, Math.min(2, duration)));
    osc.connect(gain).connect(c.destination); this.voices.set(osc, { owner, gain });
    osc.onended = () => { osc.disconnect(); gain.disconnect(); this.voices.delete(osc); };
    osc.start(); osc.stop(now + Math.max(0.05, Math.min(2, duration)) + 0.02); return true;
  }
  silence(owner, revoke = false) {
    if (revoke) this.enabled.delete(owner);
    for (const [osc, voice] of this.voices) if (!owner || voice.owner === owner) { try { osc.stop(); } catch {} osc.disconnect(); voice.gain.disconnect(); this.voices.delete(osc); }
  }
  async suspend() { this.silence(); if (this.context?.state === "running") await this.context.suspend(); }
  dispose() { this.disposed = true; this.silence(); this.enabled.clear(); this.context?.close().catch(() => {}); }
}
export const noteMidi = (c, octave = 4) => ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 })[String(c).toUpperCase()] + 12 * (octave + 1);
