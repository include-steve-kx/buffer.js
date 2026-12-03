(function (root) {
  const Pixel = root.BufferJS.Pixel;
  // Classic API, retained. Pixel mutation invalidates a line; DOM text is never parsed as HTML.
  class Buffer {
    constructor(width, height, htmlContainer = null, canvasContainer = null) {
      this.htmlContainer = htmlContainer;
      this.canvasContainer = canvasContainer;
      this.isDrawToHTML = true;
      this.isDrawToConsole = false;
      this.isDrawToCanvas = false;
      this._drawStyle = true;
      this.clearContent = Pixel.emptyContent();
      this.clearColor = Pixel.emptyColor();
      this.clearBackgroundColor = Pixel.emptyBackgroundColor();
      this.styles = [];
      this.allStr = [];
      this.leftBorder = "@@@|";
      this.rightBorder = "|@@@";
      this._lines = [];
      this._keys = [];
      this._dirty = new Set();
      this.stats = { frames: 0, changedLines: 0, totalLineWrites: 0, spans: 0 };
      this.resize(width, height);
      if (htmlContainer) {
        htmlContainer.style.whiteSpace = "pre";
        htmlContainer.style.fontKerning = "none";
        htmlContainer.style.fontVariantLigatures = "none";
        htmlContainer.style.wordBreak = "normal";
        htmlContainer.style.overflowWrap = "normal";
        htmlContainer.style.textAlign = "left";
        this._click = (e) => {
          const line = e.target.closest("[data-buffer-y]");
          if (!line || !htmlContainer.contains(line)) return;
          const rect = line.getBoundingClientRect(),
            x = Math.floor((e.clientX - rect.left) / (rect.width / this.width));
          const pixel = this.b[Number(line.dataset.bufferY)]?.[x];
          if (pixel?.clickable)
            for (const cb of pixel.clickCbs)
              cb({ x, y: Number(line.dataset.bufferY), pixel, event: e });
        };
        htmlContainer.addEventListener("click", this._click);
      }
    }
    get isDrawStyle() {
      return this._drawStyle;
    }
    set isDrawStyle(v) {
      if (v !== this._drawStyle) {
        this._drawStyle = v;
        this.invalidate();
      }
    }
    setup() {
      this.resize(this.width, this.height);
    }
    resize(width, height) {
      if (
        !Number.isFinite(width) ||
        !Number.isFinite(height) ||
        width < 0 ||
        height < 0
      )
        throw new RangeError("Buffer size must be finite and nonnegative.");
      const w = Math.floor(width),
        h = Math.floor(height);
      if (w === this.width && h === this.height) return;
      this.width = w;
      this.height = h;
      this.b = Array.from({ length: h }, (_, y) =>
        Array.from({ length: w }, () => {
          const pixel = new Pixel(
            this.clearContent,
            this.clearColor,
            this.clearBackgroundColor,
          );
          pixel.onChange = () => this._dirty.add(y);
          return pixel;
        }),
      );
      this._keys = [];
      this._layoutLines();
      this.invalidate();
    }
    // Optional measured pitch for terminal hosts. Each style run starts at its
    // exact cell coordinate, avoiding cumulative inline-block rounding drift.
    setCellWidth(value) {
      if (!Number.isFinite(value) || value <= 0) throw new RangeError("Cell width must be positive and finite.");
      if (this.cellWidth === value) return;
      this.cellWidth = value; this._keys = []; this._layoutLines(); this.invalidate();
    }
    _layoutLines() {
      if (this.cellWidth) for (const line of this._lines) { line.style.position = "relative"; line.style.width = this.width * this.cellWidth + "px"; }
    }
    invalidate() {
      for (let y = 0; y < this.height; y++) this._dirty.add(y);
    }
    setClearArgs(
      c = Pixel.emptyContent(),
      color = Pixel.emptyColor(),
      backgroundColor = Pixel.emptyBackgroundColor(),
    ) {
      this.clearContent = c;
      this.clearColor = color;
      this.clearBackgroundColor = backgroundColor;
    }
    clearAll() {
      for (const line of this.b)
        for (const pixel of line)
          pixel.reset(
            this.clearContent,
            this.clearColor,
            this.clearBackgroundColor,
          );
    }
    get(x, y) {
      return this.b[Math.floor(y)]?.[Math.floor(x)]?.get();
    }
    set(
      x,
      y,
      c,
      color = Pixel.emptyColor(),
      backgroundColor = Pixel.emptyBackgroundColor(),
      forceDraw = false,
    ) {
      const p = this.b[Math.floor(y)]?.[Math.floor(x)];
      if (!p || p.forceDraw) return;
      p.set(c, color, backgroundColor);
      if (forceDraw) p.forceDraw = true;
    }
    setFromShapePixel(x, y, source, forceDraw = false) {
      const info = source.get ? source.get() : source;
      this.set(x, y, info.c, info.color, info.backgroundColor, forceDraw);
    }
    addShape(x, y, shape, forceDraw = false) {
      for (let j = 0; j < shape.height; j++)
        for (let i = 0; i < shape.width; i++) {
          const sx = Math.floor(i + x - shape.center.x),
            sy = Math.floor(j + y - shape.center.y);
          const source = shape.c[j][i];
          this.setFromShapePixel(sx, sy, source, forceDraw);
          const target = this.b[sy]?.[sx];
          if (target && source.clickable) {
            target.clickable = true;
            target.clickCbs = source.clickCbs.slice();
          }
        }
    }
    writeText(
      x,
      y,
      text,
      color = this.clearColor,
      backgroundColor = this.clearBackgroundColor,
    ) {
      String(text)
        .replace(/\r\n?/g, "\n")
        .split("\n")
        .forEach((line, j) =>
          [...line].forEach((c, i) =>
            this.set(x + i, y + j, c, color, backgroundColor),
          ),
        );
    }
    clearStyles() {
      this.styles.length = 0;
    }
    enableStyle() {
      this.isDrawStyle = true;
    }
    disableStyle() {
      this.isDrawStyle = false;
    }
    getChildNodeIndex(x, y) {
      return y;
    } // DOM now has one line element, not one element per character.
    draw() {
      if (this.renderer) this.renderer.present(this, this._dirty);
      else if (this.isDrawToHTML) this.drawToHTMLFast();
      if (this.isDrawToConsole) this.drawToConsole(this.text());
    }
    // The cell model is independent of its presentation. Ownership stays with
    // the host: detaching an adapter does not dispose a shared renderer.
    setRenderer(adapter = null) {
      if (adapter !== null && typeof adapter.present !== "function")
        throw new TypeError("A renderer must implement present(buffer, dirtyRows).");
      if (this.renderer === adapter) return;
      this.renderer = adapter;
      this._keys = [];
      this.invalidate();
      adapter?.invalidate?.();
    }
    setPresentationHidden(hidden = true) {
      this.presentationHidden = hidden;
      for (const line of this._lines) line.setAttribute("aria-hidden", String(hidden));
    }
    drawToHTMLFast() {
      const container = this.htmlContainer;
      if (!container) return;
      while (this._lines.length > this.height) this._lines.pop().remove();
      while (this._lines.length < this.height) {
        const line = container.ownerDocument.createElement("span");
        line.dataset.bufferY = this._lines.length;
        if (this.presentationHidden) line.setAttribute("aria-hidden", "true");
        line.style.display = "block";
        line.style.height = "var(--buffer-row-height, 1lh)";
        line.style.width = "max-content";
        if (this.cellWidth) { line.style.position = "relative"; line.style.width = this.width * this.cellWidth + "px"; }
        container.append(line);
        this._lines.push(line);
      }
      this.stats.changedLines = 0;
      for (const y of this._dirty) {
        if (y >= this.height) continue;
        const runs = [];
        let previous, x = 0;
        for (const p of this.b[y]) {
          const color = this.isDrawStyle ? p.color : "",
            bg = this.isDrawStyle ? p.backgroundColor : "";
          if (previous && previous.color === color && previous.bg === bg)
            previous.text += p.c;
          else runs.push((previous = { color, bg, text: p.c, x }));
          x++;
        }
        const key = JSON.stringify(runs);
        if (key === this._keys[y]) continue;
        this._keys[y] = key;
        const fragment = container.ownerDocument.createDocumentFragment();
        for (let i = 0; i < runs.length; i++) {
          const run = runs[i];
          if (!run.color && !run.bg && !this.cellWidth)
            fragment.append(container.ownerDocument.createTextNode(run.text));
          else {
            const span = container.ownerDocument.createElement("span");
            span.style.display = "inline-block";
            span.style.height = "var(--buffer-row-height, 1lh)";
            span.style.verticalAlign = "top";
            if (this.cellWidth) {
              span.style.position = "absolute"; span.style.top = "0";
              span.style.left = run.x * this.cellWidth + "px";
              span.style.right = (this.width - (runs[i + 1]?.x ?? this.width)) * this.cellWidth + "px";
            }
            if (run.color) span.style.color = run.color;
            if (run.bg) span.style.backgroundColor = run.bg;
            span.textContent = run.text;
            fragment.append(span);
          }
        }
        this._lines[y].replaceChildren(fragment);
        this.stats.changedLines++;
        this.stats.totalLineWrites++;
      }
      this._dirty.clear();
      this.stats.frames++;
      this.stats.spans = this._lines.reduce(
        (count, line) => count + line.childElementCount + 1,
        0,
      );
    }
    drawToHTML() {
      this.drawToHTMLFast();
    }
    text() {
      return this.b.map((line) => line.map((p) => p.c).join("")).join("\n");
    }
    drawToConsole(str = this.text()) {
      console.log(str);
    }
    postprocess(str) {
      return [...str].map((c) => "%c" + c).join("");
    }
    isOutOfBound(x, y) {
      return x < 0 || y < 0 || x >= this.width || y >= this.height;
    }
    isOnBound(x, y) {
      return (
        x === 0 || y === 0 || x === this.width - 1 || y === this.height - 1
      );
    }
    dispose() {
      this.htmlContainer?.removeEventListener("click", this._click);
      for (const line of this._lines) line.remove();
      this._lines.length = 0;
    }
  }
  root.BufferJS.Buffer = Buffer;
  if (typeof window !== "undefined") window.Buffer = Buffer;
})(globalThis);
