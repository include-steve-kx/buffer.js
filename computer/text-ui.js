import { TextUI } from "../playground/text-ui.js";
export class ComputerUI extends TextUI {
  button(...args) {
    const region = super.button(...args);
    if (region?.disabled) for (let y = region.y; y < region.y + region.height; y++) for (let x = region.x; x < region.x + region.width; x++) {
      const cell = this.buffer.get(x, y); if (cell) this.buffer.set(x, y, cell.c, this.theme.muted, cell.backgroundColor);
    }
    return region;
  }
}
