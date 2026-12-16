const key = (x, y) => `${Math.floor(x)},${Math.floor(y)}`;
export class Layer {
  constructor(
    name,
    { zIndex = 0, visible = true, space = "world", sample = null } = {},
  ) {
    this.name = name;
    this.zIndex = zIndex;
    this.visible = visible;
    this.space = space;
    this.sample = sample;
    this.cells = new Map();
    this.version = 0;
  }
  set(x, y, value, color, backgroundColor) {
    if (!Number.isFinite(x) || !Number.isFinite(y))
      throw new RangeError("Cell coordinates must be finite.");
    const id = key(x, y);
    if (value == null) this.cells.delete(id);
    else {
      const cell =
        typeof value === "object"
          ? { ...value }
          : { c: String(value), color, backgroundColor };
      if (cell.char !== undefined) {
        cell.c = cell.char;
        delete cell.char;
      }
      if (cell.c !== undefined) cell.c = [...String(cell.c)][0] ?? " ";
      this.cells.set(id, cell);
    }
    this.version++;
    return this;
  }
  get(x, y) {
    return this.cells.get(key(x, y));
  }
  clearCell(x, y) {
    return this.set(x, y, null);
  }
  clear() {
    if (this.cells.size) {
      this.cells.clear();
      this.version++;
    }
    return this;
  }
  writeText(x, y, text, style = {}) {
    String(text)
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .forEach((line, j) =>
        [...line].forEach((c, i) => this.set(x + i, y + j, { ...style, c })),
      );
    return this;
  }
  sprite(
    x,
    y,
    sprite,
    {
      transparent = true,
      color,
      backgroundColor,
      anchor = "top-left",
      rotation = 0,
      flipX = false,
    } = {},
  ) {
    let lines = (typeof sprite === "string" ? sprite : sprite.art)
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((s) => [...s]);
    const width = Math.max(...lines.map((s) => s.length));
    lines = lines.map((s) =>
      Array.from({ length: width }, (_, i) => s[i] ?? " "),
    );
    if (flipX) lines = lines.map((line) => line.reverse());
    for (let i = 0; i < ((rotation % 4) + 4) % 4; i++)
      lines = lines[0].map((_, j) => lines.map((line) => line[j]).reverse());
    const dx = anchor === "center" ? Math.floor(lines[0].length / 2) : 0,
      dy = anchor === "center" ? Math.floor(lines.length / 2) : 0;
    lines.forEach((line, j) =>
      line.forEach((c, i) => {
        if (!transparent || c !== " ")
          this.set(x + i - dx, y + j - dy, { c, color, backgroundColor });
      }),
    );
    return this;
  }
  snapshot() {
    return [...this.cells].map(([id, cell]) => [id, { ...cell }]);
  }
  restore(entries) {
    this.cells = new Map(entries.map(([id, cell]) => [id, { ...cell }]));
    this.version++;
  }
}
export class LayerStack {
  constructor() {
    this.layers = [];
  }
  add(name, options = {}) {
    if (this.layers.some((l) => l.name === name))
      throw new Error(`Layer already exists: ${name}`);
    const layer = new Layer(name, options);
    this.layers.push(layer);
    return layer;
  }
  get(name) {
    return this.layers.find((l) => l.name === name);
  }
  remove(name) {
    const index = this.layers.findIndex((l) => l.name === name);
    if (index >= 0) this.layers.splice(index, 1);
  }
  ordered() {
    return this.layers
      .filter((l) => l.visible)
      .sort((a, b) => a.zIndex - b.zIndex);
  }
  compose(
    x,
    y,
    base = { c: " ", color: "white", backgroundColor: "black" },
    sx = x,
    sy = y,
  ) {
    const result = { ...base };
    for (const layer of this.ordered()) {
      const lx = layer.space === "screen" ? sx : x,
        ly = layer.space === "screen" ? sy : y;
      const cell = layer.get(lx, ly) ?? layer.sample?.(lx, ly, sx, sy);
      if (cell)
        for (const field of ["c", "color", "backgroundColor"])
          if (cell[field] != null) result[field] = cell[field];
    }
    return result;
  }
  render(
    buffer,
    {
      originX = 0,
      originY = 0,
      base = { c: " ", color: "white", backgroundColor: "black" },
    } = {},
  ) {
    const layers = this.ordered();
    for (let sy = 0; sy < buffer.height; sy++)
      for (let sx = 0; sx < buffer.width; sx++) {
        const x = sx + originX,
          y = sy + originY;
        let c = base.c,
          color = base.color,
          bg = base.backgroundColor;
        for (const layer of layers) {
          const lx = layer.space === "screen" ? sx : x,
            ly = layer.space === "screen" ? sy : y;
          const cell = layer.get(lx, ly) ?? layer.sample?.(lx, ly, sx, sy);
          if (cell) {
            c = cell.c ?? c;
            color = cell.color ?? color;
            bg = cell.backgroundColor ?? bg;
          }
        }
        buffer.set(sx, sy, c, color, bg);
      }
    buffer.draw();
  }
}
export class History {
  constructor(capture, restore, limit = 40) {
    this.capture = capture;
    this.restore = restore;
    this.limit = limit;
    this.undoStack = [];
    this.redoStack = [];
  }
  begin() {
    if (!this.pending) this.pending = this.capture();
  }
  commit() {
    if (!this.pending) return;
    const before = this.pending;
    this.pending = null;
    if (JSON.stringify(before) === JSON.stringify(this.capture())) return;
    this.undoStack.push(before);
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
  }
  undo() {
    if (!this.undoStack.length) return;
    this.redoStack.push(this.capture());
    this.restore(this.undoStack.pop());
  }
  redo() {
    if (!this.redoStack.length) return;
    this.undoStack.push(this.capture());
    this.restore(this.redoStack.pop());
  }
}
