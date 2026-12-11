import { castWindowShadow } from "../src/shadows.js";
import { scrollPane, scrollViewportId } from "./scrollbars.js";
import { textMetrics, textCaret } from "../src/text-viewport.js";
import { scrollClamp } from "../src/scrollbar.js";
// These widgets paint into Buffer. Hit regions are data, not visible DOM controls.
// Overlay labels still choose readable text against the scene beneath each cell.
const luminance = color => {
  const hex=/^#([\da-f]{6})$/i.exec(color??'');if(!hex)return null;
  return [0.2126,0.7152,0.0722].reduce((sum,weight,i)=>{
    const channel=parseInt(hex[1].slice(i*2,i*2+2),16)/255;
    return sum+weight*(channel<=0.04045?channel/12.92:((channel+0.055)/1.055)**2.4);
  },0);
};
const contrast = (a,b) => (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
export class TextUI {
  constructor(buffer) {
    this.buffer = buffer;
    this.regions = [];
    this.focus = null;
    this.keyboardFocus = false;
    this.inputViews = new Map();
  }
  begin(theme, pointer) {
    this.theme = theme;
    this.pointer = pointer;
    this.regions = [];
    this.clip = null;
    this.scrollScope = null;
    this.scrollOwner = null;
  }
  contains(x, y) {
    const c = this.clip;
    return (
      x >= 0 &&
      y >= 0 &&
      x < this.buffer.width &&
      y < this.buffer.height &&
      (!c || (x >= c.x && y >= c.y && x < c.x + c.width && y < c.y + c.height))
    );
  }
  text(
    x,
    y,
    value,
    fg = this.theme.ink,
    bg = this.theme.panel,
    width = Infinity,
  ) {
    x = Math.round(x);
    y = Math.round(y);
    [...String(value)].slice(0, Math.max(0, width)).forEach((c, i) => {
      if (this.contains(x + i, y)) this.buffer.set(x + i, y, c, fg, bg);
    });
  }
  fill(x, y, w, h, c = " ", fg = this.theme.ink, bg = this.theme.panel) {
    for (let j = 0; j < h; j++)
      this.text(x, y + j, c.repeat(Math.max(0, w)), fg, bg, w);
  }
  // Keep the scene's background: status text has no enclosing bar or surface.
  overlayText(x, y, value, width = Infinity) {
    [...String(value)].slice(0, Math.max(0, width)).forEach((c, i) => {
      if (!this.contains(x + i, y)) return;
      const bg = this.buffer.get(x + i, y)?.backgroundColor ?? this.theme.background;
      const light = luminance(bg), preferred = luminance(this.theme.foreground);
      const fg = light === null || contrast(light, preferred) >= 4.5
        ? this.theme.foreground
        : contrast(light, 0) > contrast(light, 1) ? "#000000" : "#ffffff";
      this.buffer.set(x + i, y, c, fg, bg);
    });
  }
  wrap(x, y, value, w, h) {
    let j = 0;
    for (const line of String(value).split("\n")) {
      const words = line.split(" ");
      let out = "";
      for (const word of words) {
        if (out.length && out.length + word.length + 1 > w) {
          if (j < h) this.text(x, y + j++, out);
          out = "";
        }
        out += (out ? " " : "") + word;
      }
      while (out.length > w) {
        if (j < h) this.text(x, y + j++, out.slice(0, w));
        out = out.slice(w);
      }
      if (j < h) this.text(x, y + j++, out);
    }
  }
  region(id, label, x, y, width, height, action, options = {}) {
    const c = this.clip;
    const left = Math.max(0, x, c?.x ?? 0),
      top = Math.max(0, y, c?.y ?? 0);
    const right = Math.min(
        this.buffer.width,
        x + width,
        c ? c.x + c.width : Infinity,
      ),
      bottom = Math.min(
        this.buffer.height,
        y + height,
        c ? c.y + c.height : Infinity,
      );
    if (right <= left || bottom <= top) return null;
    const r = {
      id,
      label,
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
      action,
      scrollParentId: this.scrollScope,
      window: this.scrollOwner,
      ...options,
    };
    this.regions.push(r);
    return r;
  }
  hit(x, y) {
    return [...this.regions]
      .reverse()
      .find(
        (r) => x >= r.x && y >= r.y && x < r.x + r.width && y < r.y + r.height,
      );
  }
  controls() {
    return this.regions.filter(
      (r) =>
        !r.disabled &&
        (r.action || r.input || r.drag) &&
        this.hit(r.x + Math.min(r.width / 2, 2), r.y + 0.5) === r,
    );
  }
  describe(root, stage, activate) {
    const controls = this.controls();
    const viewports = new Map(this.regions.filter(r => r.scrollView).map(r => [r.scrollView.id, r.scrollView]));
    for (const r of controls) if (r.scrollbar) viewports.set(r.scrollbar.pane.id, r.scrollbar.pane);
    const key = JSON.stringify(
      [...viewports.keys(), ...controls.map((r) => [
        r.id,
        r.label,
        r.password ? "*".repeat(r.value.length) : r.value,
        r.active,
        r.checked,
        r.current,
        r.tooltip,
        r.scrollParentId,
        r.scrollbar?.model.axis,
        r.min, r.max,
      ])],
    );
    if (key !== this.descriptionKey) {
      this.descriptionKey = key;
      root.replaceChildren(
        ...[...viewports.values()].map(v => {
          const el = document.createElement("span"); el.id = scrollViewportId(v.id); el.setAttribute("role", "region"); el.setAttribute("aria-label", v.label); return el;
        }),
        ...controls.map((r) => {
          const el = document.createElement("span");
          el.id = "grid-control-" + r.id.replace(/[^a-z0-9-]/gi, "-");
          el.setAttribute(
            "role",
            r.scrollbar ? "scrollbar" : r.input ? "textbox" : r.drag ? "slider" : "button",
          );
          el.setAttribute("aria-label", r.description ?? r.label);
          if (r.tooltip) el.setAttribute("aria-description", r.tooltip);
          if (r.active !== undefined)
            el.setAttribute("aria-pressed", String(!!r.active));
          if (r.input) {
            el.setAttribute("aria-multiline", String(r.multiline));
            el.textContent = r.password ? "*".repeat(r.value.length) : r.value;
          }
          if (r.drag || r.scrollbar) {
            el.setAttribute("aria-valuemin", r.min);
            el.setAttribute("aria-valuemax", r.max);
            el.setAttribute("aria-valuenow", r.current);
          }
          if (r.scrollbar) {
            el.setAttribute("aria-controls", scrollViewportId(r.scrollbar.pane.id));
            el.setAttribute("aria-orientation", r.scrollbar.model.axis === "x" ? "horizontal" : "vertical");
          }
          el.addEventListener("click", () => activate?.(r));
          return el;
        }),
      );
    }
    const focused = controls.find((r) => r.id === this.focus);
    if (focused)
      stage.setAttribute(
        "aria-activedescendant",
        "grid-control-" + focused.id.replace(/[^a-z0-9-]/gi, "-"),
      );
    else stage.removeAttribute("aria-activedescendant");
  }
  box(x, y, w, h, title = "") {
    castWindowShadow(this.buffer, { x, y, width: w, height: h }, this.clip);
    this.fill(x, y, w, h);
    this.text(x, y, "┌" + "─".repeat(w - 2) + "┐");
    this.text(x, y + h - 1, "└" + "─".repeat(w - 2) + "┘");
    for (let j = 1; j < h - 1; j++) {
      this.text(x, y + j, "│");
      this.text(x + w - 1, y + j, "│");
    }
    if (title) this.titleBar(x, y, w, title);
  }
  titleBar(x, y, w, title, { leftInset = 1, rightInset = 1, background = this.theme.selected } = {}) {
    const chars = [...String(title)], interior = Math.max(0, w - 2);
    // Preserve the full-window center. The existing blank header row lets
    // narrow frames keep readable titles without moving or covering controls.
    const height = chars.length > Math.max(0, w - 2 * Math.max(leftInset, rightInset)) ? 2 : 1;
    const label = chars.length <= interior ? chars.join("") : interior > 3 ? chars.slice(0, interior - 3).join("") + "..." : chars.slice(0, interior).join("");
    this.fill(x + 1, y, interior, height, " ", this.theme.panel, background);
    const titleX = x + Math.floor((w - [...label].length) / 2), titleY = y + height - 1;
    this.text(titleX, titleY, label, this.theme.panel, background, interior);
    return { x: titleX, y: titleY, width: [...label].length, height };
  }
  button(id, label, x, y, w, action, options = {}) {
    const hot =
      !options.menu && this.pointer &&
      this.pointer.x >= x &&
      this.pointer.y >= y &&
      this.pointer.x < x + w &&
      this.pointer.y < y + (options.height ?? 1);
    const active =
      !options.disabled && (hot || !options.hoverOnly && (!options.menu && this.focus === id || options.active));
    const fg = options.disabled
      ? this.theme.ink
      : active
        ? this.theme.panel
        : this.theme.ink;
    const bg = active ? this.theme.selected : this.theme.panel;
    const displayLabel = options.textOffset ? [...String(label)].slice(options.textOffset).join("") : label;
    const content = [...String(displayLabel).trim()]
      .slice(0, Math.max(0, w - 2))
      .join("");
    let str = options.bare
      ? String(displayLabel)
      : "[" +
        content
          .padStart(Math.floor((w - 2 + content.length) / 2))
          .padEnd(w - 2) +
        "]";
    // Momentary window controls never latch their colors after activation.
    // Keyboard focus uses braces instead of reversing foreground/background.
    if (options.hoverOnly && this.keyboardFocus && this.focus === id && !hot)
      str = str.replace("[", "{").replace("]", "}");
    if (options.overlay && !active) this.overlayText(x, y, str.padEnd(w), w);
    else {
      this.fill(x, y, w, options.height ?? 1, " ", fg, bg);
      this.text(x, y, str.padEnd(w), fg, bg, w);
    }
    return this.region(
      id,
      label,
      x,
      y,
      w,
      options.height ?? 1,
      action,
      { tooltipAnchor: "button", ...options },
    );
  }
  input(id, label, value, x, y, w, onInput, options = {}) {
    if (options.multiline) return this.multilineInput(id, label, String(value), x, y, w, onInput, options);
    const focused = this.focus === id && !options.disabled;
    const background = this.theme.inputBackground ?? this.theme.ink;
    const foreground = this.theme.inputForeground ?? this.theme.panel;
    const h = options.multiline ? (options.height ?? 3) : 1;
    this.fill(x, y, w, h);
    const lines = String(value).split("\n");
    const caretLine =
      focused && this.edit?.id === id
        ? String(value).slice(0, this.edit.start).split("\n").length - 1
        : 0;
    const firstLine = Math.max(0, caretLine - h + 1);
    let index = lines.slice(0, firstLine).reduce((n, s) => n + s.length + 1, 0);
    for (let j = 0; j < h; j++) {
      const source = lines[j + firstLine] ?? "";
      const s = options.password && !options.revealed ? "*".repeat(source.length) : source;
      const caret =
        focused &&
        this.edit?.id === id &&
        this.edit.start >= index &&
        this.edit.start <= index + s.length
          ? this.edit.start - index
          : null;
      const offset = caret === null ? 0 : Math.max(0, caret - w + 3);
      this.text(
        x,
        y + j,
        "│" +
          s
            .slice(offset)
            .slice(0, w - 2)
            .padEnd(w - 2) +
          "│",
        foreground,
        background,
        w,
      );
      // Focus is a narrow rail, not a bright full-field fill.
      this.text(x, y + j, "│", focused ? foreground : this.theme.muted, background);
      this.text(x + w - 1, y + j, "│", focused ? foreground : this.theme.muted, background);
      if (focused && this.edit?.id === id)
        for (let i = 0; i < w - 2; i++) {
          const at = index + offset + i;
          const selected = at >= this.edit.start && at < this.edit.end;
          const isCaret =
            this.edit.start === this.edit.end &&
            caret !== null &&
            offset + i === caret;
          if (selected || isCaret)
            this.text(
              x + 1 + i,
              y + j,
              s[offset + i] ?? " ",
              isCaret ? background : (this.theme.highlightForeground ?? this.theme.ink),
              isCaret ? foreground : (this.theme.highlightBackground ?? this.theme.panel),
            );
        }
      index += s.length + 1;
    }
    return this.region(id, label, x, y, w, h, null, {
      input: true,
      value: String(value),
      onInput,
      multiline: !!options.multiline,
      password: !!options.password,
      revealed: !!options.revealed,
      maxLength: options.maxLength,
      disabled: !!options.disabled,
    });
  }
  passwordInput(id, label, value, x, y, w, onInput, options = {}) {
    const input = this.input(id, label, value, x, y, w - 6, onInput, { ...options, password: true });
    const toggle = this.button(id + "-visibility", options.revealed ? "Hide" : "Show", x + w - 6, y, 6, options.onToggle, {
      inputToggle: id, active: !!options.revealed, disabled: !!options.disabled,
      description: (options.revealed ? "Hide " : "Show ") + label.toLowerCase(),
      tooltip: (options.revealed ? "Hide " : "Show ") + label.toLowerCase() + ".",
    });
    return { input, toggle };
  }
  multilineInput(id, label, value, x, y, w, onInput, options) {
    const h = Math.max(1, options.height ?? 3), focused = this.focus === id && !options.disabled;
    let state = this.inputViews.get(id);
    if (!state) { state = { x: 0, y: 0 }; this.inputViews.set(id, state); }
    if (state.metrics?.value !== value) state.metrics = { ...textMetrics(value), value };
    const metrics = state.metrics, edit = focused && this.edit?.id === id ? this.edit : null;
    const bg = this.theme.inputBackground ?? this.theme.ink, fg = this.theme.inputForeground ?? this.theme.panel;
    this.fill(x, y, w, h, " ", fg, bg);
    for (let j = 0; j < h; j++) { this.text(x, y + j, "│", focused ? fg : this.theme.muted, bg); this.text(x + w - 1, y + j, "│", focused ? fg : this.theme.muted, bg); }
    const paneId = id + "-editor";
    const pane = scrollPane(this, paneId, label, { x: x + 1, y, width: Math.max(1, w - 2), height: h }, {
      measure: () => ({ width: metrics.width, height: metrics.height }), get: axis => state[axis], set: (axis, value) => { state[axis] = value; state.manual = true; },
    }, (rect, offset, content, models) => {
      const active = edit?.active ?? edit?.start;
      if (edit && (state.caret !== active || state.seenValue !== value || !state.manual && (state.width !== rect.width || state.height !== rect.height))) {
        const caret = textCaret(metrics, active);
        state.x = scrollClamp(caret.x < state.x ? caret.x : caret.x >= state.x + rect.width ? caret.x - rect.width + 1 : state.x, models.x.max);
        state.y = scrollClamp(caret.y < state.y ? caret.y : caret.y >= state.y + rect.height ? caret.y - rect.height + 1 : state.y, models.y.max);
        state.caret = active; state.seenValue = value; state.manual = false;
      }
      state.width = rect.width; state.height = rect.height;
      for (let j = 0; j < rect.height; j++) {
        const line = metrics.lines[j + state.y]; if (!line) continue;
        const visible = line.cells.slice(state.x, state.x + rect.width); while (visible.length < rect.width) visible.push(" ");
        this.text(rect.x, rect.y + j, visible.join(""), fg, bg, rect.width);
        if (edit) for (let i = 0; i < rect.width; i++) {
          const at = line.indices[Math.min(line.indices.length - 1, state.x + i)];
          const isCaret = edit.start === edit.end && at === active && state.x + i < line.indices.length;
          if (at >= edit.start && at < edit.end || isCaret)
            this.text(rect.x + i, rect.y + j, line.cells[state.x + i] ?? " ", isCaret ? bg : (this.theme.highlightForeground ?? this.theme.ink), isCaret ? fg : (this.theme.highlightBackground ?? this.theme.panel));
        }
      }
    });
    return this.region(id, label, x, y, pane.rect.width + 1, pane.rect.height, null, { input: true, multiline: true, value, onInput,
      scrollParentId: paneId, editorViewport: { x: 1, y: 0, width: pane.rect.width, height: pane.rect.height, state, models: pane.models } });
  }
  slider(id, label, value, min, max, x, y, w, onInput) {
    const n = Math.max(1, w - 2),
      pos = Math.round(((value - min) / (max - min)) * (n - 1));
    const focused = this.focus === id;
    this.text(
      x,
      y,
      "[" + "─".repeat(pos) + "■" + "─".repeat(n - pos - 1) + "]",
      focused ? this.theme.panel : this.theme.ink,
      focused ? this.theme.selected : this.theme.panel,
      w,
    );
    const set = (px) =>
      onInput(
        Math.max(
          min,
          Math.min(max, min + ((px - x - 1) / (n - 1)) * (max - min)),
        ),
      );
    return this.region(id, label, x, y, w, 1, null, {
      min,
      max,
      current: value,
      drag: set,
      adjust: (d) =>
        onInput(Math.max(min, Math.min(max, value + (d * (max - min)) / 29))),
    });
  }
}

// Filled arrow: two vertical bitmap samples per character. The tip is (0,0).
// Colors are opaque black / white, independent of the terminal's current theme.
export const arrowBitmap = ["W     ", "WBW   ", "WBBBW ", "WWBW  "];
const quadrants = [
  " ",
  "▘",
  "▝",
  "▀",
  "▖",
  "▌",
  "▞",
  "▛",
  "▗",
  "▚",
  "▐",
  "▜",
  "▄",
  "▙",
  "▟",
  "█",
];
export function paintCursor(buffer, x, y) {
  for (let j = 0; j < 4; j += 2)
    for (let i = 0; i < 6; i += 2) {
      const old = buffer.get(x + i / 2, y + j / 2);
      if (!old) continue;
      const parts = [
        arrowBitmap[j][i],
        arrowBitmap[j][i + 1],
        arrowBitmap[j + 1][i],
        arrowBitmap[j + 1][i + 1],
      ];
      if (parts.every((c) => c === " ")) continue;
      if (i === 0 && j === 0) {
        buffer.set(x, y, "◣", "#000000", old.backgroundColor);
        continue;
      }
      const black = parts.includes("B"),
        color = black ? "#000000" : "#ffffff";
      const bg = black && parts.includes("W") ? "#ffffff" : old.backgroundColor;
      const mask = parts.reduce(
        (m, c, k) => m | ((c === (black ? "B" : "W") ? 1 : 0) << k),
        0,
      );
      buffer.set(x + i / 2, y + j / 2, quadrants[mask], color, bg);
    }
}
