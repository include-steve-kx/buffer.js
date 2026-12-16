// One detached HTML image follows viewport pixels, independently of the grid.
// This also renders in previews whose host does not display CSS image cursors.
export const cursorIcons = Object.freeze({
  arrow: { file: "arrow", x: 1, y: 1, fallback: "default" },
  link: { file: "link", x: 4, y: 2, fallback: "pointer" },
  text: { file: "text", x: 7, y: 7, fallback: "text" },
  pencil: { file: "pencil", x: 1, y: 1, fallback: "crosshair" },
  eraser: { file: "eraser", x: 12, y: 12, fallback: "crosshair" },
  crosshair: { file: "crosshair", x: 7, y: 7, fallback: "crosshair" },
  grab: { file: "grab", x: 7, y: 7, fallback: "grab" },
  grabbing: { file: "grabbing", x: 7, y: 8, fallback: "grabbing" },
  "resize-x": { file: "resize-x", x: 7, y: 7, fallback: "ew-resize" },
  "resize-y": { file: "resize-y", x: 7, y: 7, fallback: "ns-resize" },
  "resize-nwse": { file: "resize-nwse", x: 7, y: 7, fallback: "nwse-resize" },
  "resize-nesw": { file: "resize-nesw", x: 7, y: 7, fallback: "nesw-resize" },
  forbidden: { file: "forbidden", x: 7, y: 7, fallback: "not-allowed" },
  busy: { file: "busy", x: 7, y: 7, fallback: "wait" },
});

export function cursorForInteraction({ point, region, gesture, spaceHeld, tool, blocked }) {
  if (gesture?.kind === "resize") return gesture.cursor ?? "resize-nwse";
  if (["pan", "window", "icon"].includes(gesture?.kind)) return "grabbing";
  if (gesture?.kind === "slider") return "resize-x";
  if (gesture?.kind === "selection") return "text";
  if (!point) return "arrow";
  // Space/middle panning can start over controls, as in the input router.
  if (spaceHeld) return "grab";
  if (region?.disabled) return "forbidden";
  if (region?.cursor) return region.cursor;
  if (region?.input) return "text";
  if (region?.dragWindow) return "grab";
  if (region?.drag || region?.resizeWindow) return "resize-x";
  if (region?.action || region?.menu) return "link";
  if (region?.drawing) tool = region.drawing.data.tool;
  if (blocked && !region?.drawing) return "arrow";
  return ({ brush: "pencil", erase: "eraser", text: "text", pan: "grab", stamp: "crosshair" })[tool] ?? "arrow";
}

export class DesktopCursor {
  constructor(root = document.documentElement) {
    this.root = root;
    this.previous = {
      value: root.style.getPropertyValue("--desktop-cursor"),
      priority: root.style.getPropertyPriority("--desktop-cursor"),
      state: root.getAttribute("data-cursor"),
      renderer: root.getAttribute("data-cursor-renderer"),
    };
    const base = import.meta.env?.BASE_URL ?? "/";
    this.images = Object.fromEntries(Object.entries(cursorIcons).map(([key, icon]) => {
      const image = new Image();
      image.src = `${base}cursors/${icon.file}.png`;
      return [key, image];
    }));
    this.element = document.createElement("img");
    this.element.className = "desktop-cursor"; this.element.alt = ""; this.element.draggable = false;
    this.element.setAttribute("aria-hidden", "true"); this.element.hidden = true;
    this.events = new AbortController();
    const listen = (target, type, fn) => target.addEventListener(type, fn, { signal: this.events.signal, capture: true });
    const mount = () => (document.fullscreenElement ?? document.body).append(this.element);
    mount(); this.root.setAttribute("data-cursor-renderer", "element");
    listen(window, "pointermove", e => { this.position = { x: e.clientX, y: e.clientY }; this.element.hidden = e.pointerType === "touch"; this.move(); });
    listen(window, "pointerdown", e => { this.position = { x: e.clientX, y: e.clientY }; this.element.hidden = e.pointerType === "touch"; this.move(); });
    listen(document, "pointerout", e => { if (!e.relatedTarget) this.element.hidden = true; });
    listen(window, "blur", e => { if (e.target === window) this.element.hidden = true; });
    listen(document, "fullscreenchange", mount);
    this.set("arrow");
  }
  move() {
    if (!this.position) return;
    const icon = cursorIcons[this.state];
    // Move one small composited layer. left/top would invalidate layout and
    // make the following grid-bounds read flush it on every pointer event.
    this.element.style.transform = `translate3d(${this.position.x-icon.x}px, ${this.position.y-icon.y}px, 0)`;
  }
  set(state) {
    if (!cursorIcons[state]) state = "arrow";
    if (this.state === state) return;
    this.state = state;
    const icon = cursorIcons[state];
    this.root.style.setProperty("--desktop-cursor", `url("${this.images[state].src}") ${icon.x} ${icon.y}, ${icon.fallback}`);
    this.root.setAttribute("data-cursor", state);
    this.element.src = this.images[state].src; this.element.dataset.cursor = state; this.move();
  }
  dispose() {
    const { value, priority, state } = this.previous;
    if (value) this.root.style.setProperty("--desktop-cursor", value, priority);
    else this.root.style.removeProperty("--desktop-cursor");
    if (state === null) this.root.removeAttribute("data-cursor");
    else this.root.setAttribute("data-cursor", state);
    if (this.previous.renderer === null) this.root.removeAttribute("data-cursor-renderer");
    else this.root.setAttribute("data-cursor-renderer", this.previous.renderer);
    this.events.abort(); this.element.remove();
    this.images = {};
  }
}
