(function (root) {
  const empty = (name, fallback) => root[name] ?? fallback;
  class Pixel {
    constructor(
      c = " ",
      color = Pixel.emptyColor(),
      backgroundColor = Pixel.emptyBackgroundColor(),
    ) {
      this._c = Pixel.character(c);
      this._color = color;
      this._backgroundColor = backgroundColor;
      this.onChange = null;
      this.clickable = false;
      this.clickCbs = [];
      this.forceDraw = false;
    }
    static character(value) {
      return [...String(value ?? " ")][0] || " ";
    }
    static emptyPixel() {
      return new Pixel(Pixel.emptyContent());
    }
    static setEmptyContent(c = " ") {
      return (root.PIXEL_EMPTY_CONTENT = Pixel.character(c));
    }
    static emptyContent() {
      return empty("PIXEL_EMPTY_CONTENT", " ");
    }
    static emptyColor() {
      return empty("PIXEL_EMPTY_COLOR", "white");
    }
    static emptyBackgroundColor() {
      return empty("PIXEL_EMPTY_BACKGROUND_COLOR", "black");
    }
    get c() {
      return this._c;
    }
    set c(value) {
      const c = Pixel.character(value);
      if (c !== this._c) {
        this._c = c;
        this.onChange?.();
      }
    }
    get color() {
      return this._color;
    }
    set color(value) {
      if (value !== this._color) {
        this._color = value;
        this.onChange?.();
      }
    }
    get backgroundColor() {
      return this._backgroundColor;
    }
    set backgroundColor(value) {
      if (value !== this._backgroundColor) {
        this._backgroundColor = value;
        this.onChange?.();
      }
    }
    set(
      c,
      color = Pixel.emptyColor(),
      backgroundColor = Pixel.emptyBackgroundColor(),
    ) {
      this.c = c;
      this.color = color;
      this.backgroundColor = backgroundColor;
      return this;
    }
    reset(
      c,
      color = Pixel.emptyColor(),
      backgroundColor = Pixel.emptyBackgroundColor(),
    ) {
      this.set(c, color, backgroundColor);
      this.forceDraw = false;
      this.clickable = false;
      this.clickCbs.length = 0;
    }
    get() {
      return {
        c: this.c,
        color: this.color,
        backgroundColor: this.backgroundColor,
      };
    }
    getContent() {
      return this.c;
    }
    getColor() {
      return this.color;
    }
    getBackgroundColor() {
      return this.backgroundColor;
    }
    setColor(value) {
      this.color = value;
    }
    setBackgroundColor(value) {
      this.backgroundColor = value;
    }
    setForceDraw(value) {
      this.forceDraw = value;
    }
  }
  (root.BufferJS ??= {}).Pixel = Pixel;
  if (typeof window !== "undefined") window.Pixel = Pixel;
})(globalThis);
