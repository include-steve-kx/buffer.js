import { preferenceDefaults } from '../src/preferences.js';

export class IdleController {
  constructor({ idleSeconds = preferenceDefaults.idleSeconds, countdownSeconds = 10, enabled = true, now = () => performance.now() } = {}) {
    this.now = now; this.state = "active"; this.lastActivity = now();
    this.configure({ idleSeconds, countdownSeconds, enabled });
  }
  configure({ idleSeconds = this.idleSeconds, countdownSeconds = this.countdownSeconds, enabled = this.enabled }) {
    if (!Number.isFinite(idleSeconds) || idleSeconds < 1 || idleSeconds > 3600 || !Number.isFinite(countdownSeconds) || countdownSeconds < 1 || countdownSeconds > 1200) throw new Error("Idle delay: 1–3600 seconds. Countdown: 1–1200 seconds.");
    Object.assign(this, { idleSeconds, countdownSeconds, enabled: !!enabled });
    this.activity();
  }
  activity(now = this.now()) { const wake = this.state !== "active"; this.state = "active"; this.lastActivity = now; return wake; }
  tick(now = this.now(), locked = false) {
    if (!this.enabled || locked) { this.lastActivity = now; if (this.state !== "saver") this.state = "active"; return this.state; }
    if (this.state === "saver") return this.state;
    const elapsed = now - this.lastActivity;
    this.state = elapsed >= (this.idleSeconds + this.countdownSeconds) * 1000 ? "saver" : elapsed >= this.idleSeconds * 1000 ? "warning" : "active";
    return this.state;
  }
  remaining(now = this.now()) { return Math.max(0, Math.ceil((this.idleSeconds + this.countdownSeconds) - (now - this.lastActivity) / 1000)); }
  start() { this.state = "saver"; }
}
