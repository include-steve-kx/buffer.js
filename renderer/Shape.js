(function (root) {
  const Pixel = root.BufferJS.Pixel;
  const vector = (x = 0, y = 0) =>
    typeof Vector2 !== "undefined" ? new Vector2(x, y) : { x, y };
  class Shape {
    constructor(
      str,
      color = Pixel.emptyColor(),
      backgroundColor = Pixel.emptyBackgroundColor(),
    ) {
      this.color = color;
      this.backgroundColor = backgroundColor;
      this.center = vector();
      this.update(str, color, backgroundColor);
    }
    parseShape(str, color, backgroundColor) {
      const lines = String(str)
        .replace(/\r\n?/g, "\n")
        .split("\n")
        .map((line) => [...line]);
      this.width = Math.max(0, ...lines.map((line) => line.length));
      this.height = lines.length;
      this.c = lines.map((line) =>
        Array.from(
          { length: this.width },
          (_, i) => new Pixel(line[i] ?? " ", color, backgroundColor),
        ),
      );
    }
    update(str, color = this.color, backgroundColor = this.backgroundColor) {
      this.color = color;
      this.backgroundColor = backgroundColor;
      this.parseShape(str, color, backgroundColor);
      this.computeCenter();
    }
    computeCenter() {
      this.center.x = Math.floor(this.width / 2);
      this.center.y = Math.floor(this.height / 2);
    }
    get(x, y) {
      return (
        this.c[y]?.[x]?.get() ?? {
          c: " ",
          color: this.color,
          backgroundColor: this.backgroundColor,
        }
      );
    }
    getContent(x, y) {
      return this.get(x, y).c;
    }
    getColor(x, y) {
      return this.get(x, y).color;
    }
    setColor(color) {
      this.color = color;
      for (const line of this.c) for (const p of line) p.color = color;
    }
    localToWorld(i, j, x, y) {
      return vector(i + x - this.center.x, j + y - this.center.y);
    }
    worldToLocal(x, y, px, py) {
      return vector(px - x + this.center.x, py - y + this.center.y);
    }
    setClick(cb) {
      for (const line of this.c)
        for (const p of line) {
          p.clickable = true;
          p.clickCbs.push(cb);
        }
    }
    clearClick() {
      for (const line of this.c)
        for (const p of line) {
          p.clickable = false;
          p.clickCbs.length = 0;
        }
    }
    printShape() {
      console.log(
        this.c.map((line) => line.map((p) => p.c).join("")).join("\n"),
      );
    }
  }
  root.BufferJS.Shape = Shape;
  if (typeof window !== "undefined") window.Shape = Shape;
})(globalThis);
