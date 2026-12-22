import { Buffer } from "../src/index.js";
import { ComputerUI } from "./text-ui.js";
import { compositeWindow } from "./window-manager.js";
import { LocalAccount, accountUsername } from "./account.js";
import { wrapHelp } from "../src/help.js";

// Entered credentials are transient; only LocalAccount's verifier is saved.
export class LoginScreen {
  constructor(account = new LocalAccount({ storage: null }), { now = () => performance.now() } = {}) {
    this.account = account; this.now = now; this.serial = 0;
    this.state = "opening";
    this.startedAt = null;
    this.username = account.username;
    this.password = "";
    this.passwordExpanded = false;
    this.passwordReveal = 0;
    this.passwordStartedAt = null;
    this.showPassword = false;
    this.error = "";
    this.needsFocus = true;
    this.surface = new Buffer(1, 1);
    this.ui = new ComputerUI(this.surface);
  }
  get active() { return this.state !== "signed-in" && this.state !== "screensaver"; }
  get animating() { return ["opening", "closing", "returning"].includes(this.state) || this.state === "ready" && this.passwordExpanded && this.passwordReveal < 1; }
  get duration() { return this.state === "opening" ? 260 : this.state === "returning" ? this.returnDuration : 200; }
  open(now) {
    this.serial++; this.username = this.account.username;
    this.state = "opening"; this.startedAt = now;
    this.passwordExpanded = false; this.passwordReveal = 0; this.passwordStartedAt = null;
    this.password = ""; this.showPassword = false; this.error = ""; this.needsFocus = true;
  }
  tick(now, reducedMotion = false) {
    if (this.startedAt === null) this.startedAt = now;
    if (["opening", "closing", "returning"].includes(this.state) && (reducedMotion || now - this.startedAt >= this.duration)) {
      this.state = this.state === "opening" ? "ready" : this.state === "returning" ? "screensaver" : "signed-in";
      return true;
    }
    if (this.state === "ready" && this.passwordExpanded && this.passwordReveal < 1) {
      const t = reducedMotion ? 1 : Math.max(0, Math.min(1, (now - this.passwordStartedAt) / 180));
      const next = 1 - (1 - t) ** 3;
      if (next !== this.passwordReveal) { this.passwordReveal = next; return true; }
    }
    return false;
  }
  visibility(now) {
    if (this.state === "ready" || this.state === "checking") return 1;
    if (!this.active) return 0;
    const t = Math.max(0, Math.min(1, (now - (this.startedAt ?? now)) / this.duration));
    return this.state === "opening" ? t : (this.state === "returning" ? this.returnFrom : 1) * (1 - t);
  }
  cancel(now = this.now()) {
    if (!this.active || this.state === "returning") return false;
    this.returnFrom = this.visibility(now); this.returnDuration = Math.max(80, this.returnFrom * 200);
    this.serial++; this.state = "returning"; this.startedAt = now;
    this.password = ""; this.showPassword = false; this.error = ""; this.needsFocus = false;
    return true;
  }
  async submit() {
    if (this.state !== "ready") return false;
    if (this.account.hasPassword && !this.passwordExpanded) {
      this.passwordExpanded = true; this.passwordStartedAt = this.now();
      this.passwordReveal = 0; this.needsFocus = true; this.error = "";
      return false;
    }
    if (this.account.hasPassword && this.passwordReveal < 1) return false;
    const serial = ++this.serial;
    try {
      if (!this.username.trim()) throw Error("Enter a username.");
      const username = accountUsername(this.username);
      this.state = "checking";
      const valid = await this.account.verify(username, this.account.hasPassword ? this.password : "");
      if (serial !== this.serial) return false;
      if (!valid) throw Error(this.account.hasPassword ? "Incorrect username or password." : "Incorrect username.");
      this.username = username; this.password = ""; this.error = "";
      this.state = "closing"; this.startedAt = this.now();
      return true;
    } catch (error) {
      if (serial === this.serial) { this.error = error.message; this.state = "ready"; this.needsFocus = true; }
      return false;
    }
  }
  paint(output, now, submit, back = () => this.cancel()) {
    const width = Math.min(32, output.buffer.width - 2), errorLines = this.error ? wrapHelp(this.error, Math.max(1, width - 6)) : [];
    const rect = loginLayout(output.buffer.width, output.buffer.height, this.account.hasPassword, errorLines.length, {
      aspect: output.buffer.cellAspect, reveal: this.passwordExpanded ? this.passwordReveal : 0,
    });
    if (!rect) {
      const text = "Enlarge to sign in";
      output.text(Math.max(0, Math.floor((output.buffer.width - text.length) / 2)), Math.floor(output.buffer.height / 2), text, output.theme.foreground, output.theme.background, output.buffer.width);
      return;
    }
    const { x, y, width: w, height: h } = rect;
    this.surface.resize(w, h); this.surface.cellAspect = output.buffer.cellAspect;
    const view = this.ui, ready = this.state === "ready";
    view.begin(output.theme, (ready || this.state === "checking") && output.pointer ? { x: output.pointer.x - x, y: output.pointer.y - y } : null);
    view.focus = output.focus; view.keyboardFocus = output.keyboardFocus; view.edit = output.edit;
    view.box(0, 0, w, h);
    view.text(Math.floor((w - 7) / 2), 1, "Sign in");
    const avatarX = Math.floor((w - rect.avatarWidth) / 2), avatarY = 3;
    const name = this.username.length <= w - 6 ? this.username : this.username.slice(0, w - 7) + "…";
    const chooseUser = () => {
      if (this.account.hasPassword && this.passwordExpanded) { this.needsFocus = true; return; }
      return submit();
    };
    const user = view.region("login-user", "Sign in as " + this.username, Math.min(avatarX, Math.floor((w - name.length) / 2)), avatarY,
      Math.max(rect.avatarWidth, name.length), rect.avatarHeight + 1, chooseUser, { login: true, loginUser: true });
    const highlighted = (!!view.pointer && view.pointer.x >= user.x && view.pointer.x < user.x + user.width && view.pointer.y >= user.y && view.pointer.y < user.y + user.height)
      || (view.keyboardFocus && view.focus === user.id);
    const avatarKey = rect.avatarWidth + ":" + rect.avatarHeight;
    if (this.avatarKey !== avatarKey) { this.avatarKey = avatarKey; this.avatar = userAvatar(rect.avatarWidth, rect.avatarHeight); }
    this.avatar.forEach((line, j) => view.text(avatarX, avatarY + j, line,
      output.theme.inputForeground ?? output.theme.foreground, highlighted ? output.theme.selected : output.theme.inputBackground ?? output.theme.background));
    view.text(Math.floor((w - name.length) / 2), avatarY + rect.avatarHeight, name, output.theme.ink, output.theme.panel);
    const passwordReady = this.passwordExpanded && this.passwordReveal === 1;
    if (this.account.hasPassword && this.passwordExpanded) {
      const labelY = rect.avatarHeight + 5, fieldY = labelY + 1;
      if (labelY < h - 4) view.text(3, labelY, "Password");
      if (fieldY < h - 4) {
        const { input, toggle } = view.passwordInput("login-password", "Password", this.password, 3, fieldY, w - 6, value => { this.password = value; this.error = ""; }, { revealed: this.showPassword, maxLength: 128, onToggle: () => { this.showPassword = !this.showPassword; } });
        input.login = toggle.login = true;
        input.loginPassword = toggle.loginPassword = true;
      }
    }
    errorLines.forEach((line, i) => view.text(3, rect.avatarHeight + (this.passwordExpanded ? 8 : 5) + i, line, undefined, undefined, w - 6));
    const inset = w >= 24 ? 3 : 2;
    const backArrow = view.button("login-back", "← ESC", inset, h - 3, 7, back, { hoverOnly: true });
    backArrow.label = "Back to screensaver (Esc)"; backArrow.login = backArrow.loginBack = true;
    const arrow = view.button("login-submit", this.state === "checking" ? "Wait… →" : "Enter →", w - inset - 9, h - 3, 9, submit, { hoverOnly: true });
    arrow.label = "Sign in"; arrow.login = true;
    const center = { x: x + w / 2, y: y + h / 2, width: 0, height: 0 };
    compositeWindow(output.buffer, this.surface, rect, center, this.visibility(now), "scale", null, true);
    if (ready || this.state === "checking") output.regions.push(...view.regions.filter(r => (ready || r.loginBack) && (!r.loginPassword || passwordReady)).map(r => ({ ...r, x: r.x + x, y: r.y + y })));
  }
  dispose() { this.serial++; this.password = ""; this.surface.dispose(); }
}

export function loginLayout(cols, rows, hasPassword = false, errorLines = 0, { aspect = .5, reveal = hasPassword ? 1 : 0 } = {}) {
  const extra = errorLines ? errorLines + 1 : 0;
  const width = Math.min(32, cols - 2);
  const cellAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : .5;
  // Half the original seven-cell side, rounded to the shared character grid.
  // Three cells leave room for a filled head and shoulders inside the border.
  const avatarHeight = Math.min(Math.max(3, Math.round(7 / 2)), Math.max(3, Math.floor((width - 6) * cellAspect)), Math.max(3, rows - 8 - (hasPassword ? 3 : 0) - extra));
  const baseHeight = avatarHeight + 8, fullHeight = baseHeight + (hasPassword ? 3 : 0) + extra;
  if (cols < 22 || rows < fullHeight) return null;
  const height = baseHeight + (hasPassword ? Math.round(3 * Math.max(0, Math.min(1, reveal))) : 0) + extra;
  return { x: Math.floor((cols - width) / 2), y: Math.min(Math.floor((rows - baseHeight) / 2), rows - fullHeight), width, height,
    avatarHeight, avatarWidth: Math.max(5, Math.min(width - 6, Math.round(avatarHeight / cellAspect))) };
}

// Quadrant samples per character give the filled head and shoulders a
// recognizable silhouette while keeping the entire icon in the shared grid.
function userAvatar(width, height) {
  const inside = (x, y) => {
    const u = 2 * x / (width - 2) - 1, v = y / (height - 2);
    const head = (u / .36) ** 2 + ((v - .28) / .23) ** 2 <= 1;
    // Full-width, square shoulders keep the small silhouette recognizable.
    const shoulders = v >= .59 && Math.abs(u) <= .77;
    return head || shoulders;
  };
  const blocks = [" ", "▘", "▝", "▀", "▖", "▌", "▞", "▛", "▗", "▚", "▐", "▜", "▄", "▙", "▟", "█"];
  return Array.from({ length: height }, (_, y) => {
    if (y === 0) return "┌" + "─".repeat(width - 2) + "┐";
    if (y === height - 1) return "└" + "─".repeat(width - 2) + "┘";
    return "│" + Array.from({ length: width - 2 }, (_, x) => {
      const mask = (inside(x + .25, y - 1 + .25) ? 1 : 0) | (inside(x + .75, y - 1 + .25) ? 2 : 0)
        | (inside(x + .25, y - 1 + .75) ? 4 : 0) | (inside(x + .75, y - 1 + .75) ? 8 : 0);
      return blocks[mask];
    }).join("") + "│";
  });
}

export function paintWakeHint(ui) {
  const width = Math.min(30, ui.buffer.width), inner = Math.max(1, width - 2);
  const words = "Move or press a key to wake".split(" "), lines = [];
  for (const word of words) {
    const line = lines.at(-1);
    if (line && line.length + word.length + 1 <= inner) lines[lines.length - 1] += " " + word;
    else lines.push(word);
  }
  const height = Math.min(lines.length, ui.buffer.height), x = Math.floor((ui.buffer.width - width) / 2);
  const y = Math.max(0, ui.buffer.height - height - 1);
  for (let j = 0; j < height; j++) {
    const text = lines[j].slice(0, inner), left = Math.floor((width - text.length) / 2);
    ui.text(x, y + j, (" ".repeat(left) + text).padEnd(width), ui.theme.ink, ui.theme.panel, width);
  }
}
